import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, tweetRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("tweets", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "tweeter1" }),
        userRow({ id: 2, username: "tweeter2" }),
      ],
    });
    tokenA = await getToken("tweeter1");
    tokenB = await getToken("tweeter2");
  });

  it("creates a tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Hello world" },
    });
    expect(res.status).toBe(201);
    const body = res.body as any;
    expect(body.author.username).toBe("tweeter1");
    expect(body.text).toBe("Hello world");
    expect(body.like_count).toBe(0);
  });

  it("rejects empty tweet text", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "" },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_EMPTY");
  });

  it("rejects whitespace-only tweet text", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "   " },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_EMPTY");
  });

  it("rejects tweet text over 280 chars", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "a".repeat(281) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_TOO_LONG");
  });

  it("creates a reply to existing tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Parent tweet" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply post", reply_to_id: 1 },
    });
    expect(res.status).toBe(201);
    const body = res.body as any;
    expect(body.reply_to_id).toBe(1);
  });

  it("rejects reply to nonexistent tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply to nothing", reply_to_id: 999 },
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("rejects reply to deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Deleted", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply to deleted", reply_to_id: 1 },
    });
    expect(res.status).toBe(404);
  });

  it("gets a tweet by id", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "View me" })],
    });
    const res = await p.http.send({ method: "GET", path: "/api/v1/tweets/1" });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.text).toBe("View me");
    expect(body.author.username).toBe("tweeter1");
  });

  it("returns liked_by_viewer correctly", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Like target" })],
    });
    await p.sql.put({
      table: "likes",
      rows: [{ user_id: 2, tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).liked_by_viewer).toBe(true);
  });

  it("returns liked_by_viewer false when not liked", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Not liked" })],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).liked_by_viewer).toBe(false);
  });

  it("returns 404 for deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Gone", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({ method: "GET", path: "/api/v1/tweets/1" });
    expect(res.status).toBe(404);
  });

  it("deletes own tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Delete me" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(204);
  });

  it("rejects delete by non-author", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Mine" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(403);
    expect((res.body as any).error.code).toBe("FORBIDDEN");
  });

  it("retweets another user's tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "RT me" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(201);
  });

  it("rejects retweet of own tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "My own" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("CANNOT_RETWEET_OWN");
  });

  it("rejects duplicate retweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "RT me again" })],
    });
    await p.sql.put({
      table: "retweets",
      rows: [{ user_id: 1, original_tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("ALREADY_RETWEETED");
  });

  it("rejects retweet of deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Deleted RT target", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("undoes a retweet and returns confirmation", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Undo RT" })],
    });
    await p.sql.put({
      table: "retweets",
      rows: [{ user_id: 1, original_tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).message).toBe("retweet_removed");
  });

  it("returns no_retweet_found when undoing non-existing retweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Never RT'd" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).message).toBe("no_retweet_found");
  });
});
