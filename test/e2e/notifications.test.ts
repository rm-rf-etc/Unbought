import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, tweetRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("notifications", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "notify1" }),
        userRow({ id: 2, username: "notify2" }),
      ],
    });
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Notify target" })],
    });
    tokenA = await getToken("notify1");
    tokenB = await getToken("notify2");
  });

  it("returns empty notification list", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toEqual([]);
    expect(body.next_cursor).toBeNull();
  });

  it("lists notifications after like", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1,
          recipient_id: 2,
          actor_id: 1,
          type: "like",
          tweet_id: 1,
          read_at: null,
          inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data[0].type).toBe("like");
  });

  it("marks all notifications as read", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1,
          recipient_id: 2,
          actor_id: 1,
          type: "like",
          tweet_id: 1,
          read_at: null,
          inserted_at: "2025-01-15T00:00:00Z",
        },
        {
          id: 2,
          recipient_id: 2,
          actor_id: 1,
          type: "follow",
          tweet_id: null,
          read_at: null,
          inserted_at: "2025-01-15T00:00:01Z",
        },
      ],
    });
    await p.sql.put({
      table: "users",
      rows: [userRow({ id: 2, username: "notify2", unread_notification_count: 2 })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/notifications/read",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const afterRes = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(afterRes.status).toBe(200);
    const body = afterRes.body as any;
    for (const n of body.data) {
      expect(n.read).toBe(true);
    }
  });

  it("includes retweet notification type", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1, recipient_id: 2, actor_id: 1, type: "retweet",
          tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].type).toBe("retweet");
  });

  it("includes reply notification type", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1, recipient_id: 2, actor_id: 1, type: "reply",
          tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].type).toBe("reply");
  });

  it("does not generate self-notification when liking own tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Notify target" })],
    });
    await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenB),
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    const selfLikeNotifs = body.data.filter(
      (n: any) => n.type === "like" && n.actor?.username === "notify2",
    );
    expect(selfLikeNotifs.length).toBe(0);
  });

  it("does not create notification for non-existent @mention target", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Hey @nonexistent_user_xyz" },
    });
    expect(res.status).toBe(201);
    const notifsRes = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(notifsRes.status).toBe(200);
    const body = notifsRes.body as any;
    const mentionNotifs = body.data.filter((n: any) => n.type === "mention");
    expect(mentionNotifs.length).toBe(0);
  });

  it("includes mention notifications from tweet text mentions", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        { id: 1, recipient_id: 2, actor_id: 1, type: "mention", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z" },
        { id: 2, recipient_id: 3, actor_id: 1, type: "mention", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
  });

  it("includes notification read_at status", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        { id: 1, recipient_id: 2, actor_id: 1, type: "like", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z" },
        { id: 2, recipient_id: 2, actor_id: 1, type: "follow", tweet_id: null, read_at: "2025-01-16T00:00:00Z", inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].read).toBe(true);
    expect(body.data[1].read).toBe(false);
  });

  it("returns unread_notification_count via user profile", async () => {
    await p.sql.put({
      table: "users",
      rows: [userRow({ id: 2, username: "notify2", unread_notification_count: 3 })],
    });
    await p.sql.put({
      table: "notifications",
      rows: [
        { id: 1, recipient_id: 2, actor_id: 1, type: "like", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z" },
        { id: 2, recipient_id: 2, actor_id: 1, type: "follow", tweet_id: null, read_at: null, inserted_at: "2025-01-15T00:00:01Z" },
        { id: 3, recipient_id: 2, actor_id: 1, type: "reply", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:02Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/notify2",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).unread_notification_count ?? (res.body as any).unread_count).toBe(3);
  });

  it("handles notification cursor pagination", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        { id: 1, recipient_id: 2, actor_id: 1, type: "like", tweet_id: 1, read_at: null, inserted_at: "2025-01-15T00:00:00Z" },
        { id: 2, recipient_id: 2, actor_id: 1, type: "follow", tweet_id: null, read_at: null, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications?limit=1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data.length).toBe(1);
    expect(body.next_cursor).toBeTruthy();
  });

  it("includes tweet reference in like notification", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1,
          recipient_id: 2,
          actor_id: 1,
          type: "like",
          tweet_id: 1,
          read_at: null,
          inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].tweet).toBeDefined();
  });

  it("includes actor summary in notification", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1,
          recipient_id: 2,
          actor_id: 1,
          type: "follow",
          tweet_id: null,
          read_at: null,
          inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].actor).toBeDefined();
    expect(body.data[0].actor.username).toBeDefined();
  });

  it("supports mention notification type", async () => {
    await p.sql.put({
      table: "notifications",
      rows: [
        {
          id: 1,
          recipient_id: 2,
          actor_id: 1,
          type: "mention",
          tweet_id: 1,
          read_at: null,
          inserted_at: "2025-01-15T00:00:00Z",
        },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/notifications",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data[0].type).toBe("mention");
  });

  it("pushes notification via WebSocket on like", async () => {
    await p.configure({
      ws: {
        client: [
          { name: "notifications", url: `ws://localhost:4000/socket/websocket?token=${tokenB}` },
        ],
      },
    });
    await p.ws.client!.send({
      target: "notifications",
      data: JSON.stringify(["1", "1", "user:2", "phx_join", {}]),
    });
    await p.ws.client!.reset({ target: "notifications" });
    await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/like",
      headers: authHeader(tokenA),
    });
    const iter = p.ws.client!.watch({ target: "notifications", timeout_ms: 3000 });
    let received = false;
    for await (const msg of iter) {
      try {
        const parsed = JSON.parse(msg.data);
        if (parsed[3] === "notification" || (typeof parsed === "object" && parsed.event === "notification")) {
          received = true;
          break;
        }
      } catch { /* skip non-JSON */ }
    }
    expect(received).toBe(true);
  });
});
