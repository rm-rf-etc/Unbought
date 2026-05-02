import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, tweetRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("likes", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "liker1" }),
        userRow({ id: 2, username: "liker2" }),
      ],
    });
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Like me" })],
    });
    tokenA = await getToken("liker1");
    tokenB = await getToken("liker2");
  });

  it("likes a tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("like is idempotent", async () => {
    await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("unlikes a previously liked tweet", async () => {
    await p.sql.put({
      table: "likes",
      rows: [{ user_id: 1, tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("unlike is idempotent on non-liked tweet", async () => {
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("lists users who liked a tweet", async () => {
    await p.sql.put({
      table: "likes",
      rows: [{ user_id: 1, tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1/likes",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeGreaterThan(0);
  });

  it("handles cursor pagination on likers", async () => {
    await p.sql.put({
      table: "likes",
      rows: [
        { user_id: 1, tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" },
        { user_id: 2, tweet_id: 1, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1/likes?limit=1",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data.length).toBe(1);
    expect(body.next_cursor).toBeTruthy();
  });

  it("returns 404 for like on deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 2, author_id: 1, text: "Dead", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/2/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("returns 404 for like on non-existent tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/999/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("returns 404 for unlike on deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 2, author_id: 1, text: "Dead", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/2/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("returns 404 for unlike on non-existent tweet", async () => {
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/999/like",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });
});
