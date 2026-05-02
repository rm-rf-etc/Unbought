import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, tweetRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenA: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("timeline", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "timeline1" }),
        userRow({ id: 2, username: "timeline2" }),
        userRow({
          id: 3,
          username: "poweruser",
          follower_count: 6000,
          followers_visible: true,
        }),
      ],
    });
    await p.sql.put({
      table: "tweets",
      rows: [
        tweetRow({ id: 1, author_id: 2, text: "Followed tweet", inserted_at: "2025-02-01T00:00:00Z" }),
        tweetRow({ id: 2, author_id: 3, text: "Power user tweet", inserted_at: "2025-02-01T00:00:01Z" }),
        tweetRow({ id: 3, author_id: 1, text: "My own tweet", inserted_at: "2025-02-01T00:00:02Z" }),
      ],
    });
    tokenA = await getToken("timeline1");
  });

  it("returns empty home timeline when user has no follows or tweets", async () => {
    await p.sql.reset();
    await p.sql.put({
      table: "users",
      rows: [userRow({ id: 1, username: "lonelyuser" })],
    });
    const lonelyToken = await getToken("lonelyuser");
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/home",
      headers: authHeader(lonelyToken),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toEqual([]);
    expect(body.next_cursor).toBeNull();
  });

  it("returns home timeline with own tweets", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/home",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    const ownTweetIds = body.data.filter((t: any) => t.author?.username === "timeline1").map((t: any) => t.id);
    expect(ownTweetIds).toContain(3);
  });

  it("returns home timeline with correct data regardless of cache state", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/home",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    const hasFollowedTweet = body.data.some((t: any) => t.text === "Followed tweet");
    expect(hasFollowedTweet).toBe(true);
  });

  it("includes power-user tweets merged from DB at read time", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 1, followee_id: 3, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/home",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    const powerUserIds = body.data.filter((t: any) => t.author?.username === "poweruser").map((t: any) => t.id);
    expect(powerUserIds).toContain(2);
  });

  it("returns user timeline publicly", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/timeline2/tweets",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeGreaterThan(0);
  });

  it("returns empty user timeline for user with no tweets", async () => {
    await p.sql.reset();
    await p.sql.put({
      table: "users",
      rows: [userRow({ id: 1, username: "emptyuser" })],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/emptyuser/tweets",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toEqual([]);
  });

  it("returns explore feed with all non-deleted tweets", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/explore",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeGreaterThan(0);
  });

  it("excludes soft-deleted tweets from explore", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 4, author_id: 1, text: "Deleted from feed", deleted_at: "2025-02-01T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/explore",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    const ids = body.data.map((t: any) => t.id);
    expect(ids).not.toContain(4);
  });

  it("handles cursor pagination on timeline", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [
        tweetRow({ id: 10, author_id: 2, text: "T10", inserted_at: "2025-03-01T00:00:00Z" }),
        tweetRow({ id: 11, author_id: 2, text: "T11", inserted_at: "2025-03-01T00:00:01Z" }),
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/explore?limit=2",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data.length).toBeLessThanOrEqual(2);
    expect(body.next_cursor).toBeTruthy();
    const page2 = await p.http.send({
      method: "GET",
      path: `/api/v1/timelines/explore?limit=2&cursor=${body.next_cursor}`,
    });
    expect(page2.status).toBe(200);
    const body2 = page2.body as any;
    const allIds = [...body.data.map((t: any) => t.id), ...body2.data.map((t: any) => t.id)];
    const uniqueIds = new Set(allIds);
    expect(uniqueIds.size).toBe(allIds.length);
  });
});
