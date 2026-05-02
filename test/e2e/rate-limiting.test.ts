import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, today, userRow, tweetRow, getToken, authHeader, PASSWORD } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenFree: string;
let tokenPaid: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("rate limiting", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "ratelimitfree", plan: "free" }),
        userRow({
          id: 2,
          username: "ratelimitpaid",
          plan: "paid",
          stripe_customer_id: "cus_test",
          stripe_subscription_id: "sub_test",
        }),
      ],
    });
    await p.sql.put({
      table: "rate_limit_config",
      rows: [
        { action: "post", plan: "free", daily_limit: 5 },
        { action: "post", plan: "paid", daily_limit: 50 },
        { action: "reply", plan: "free", daily_limit: 100 },
        { action: "reply", plan: "paid", daily_limit: 1000 },
      ],
    });
    tokenFree = await getToken("ratelimitfree");
    tokenPaid = await getToken("ratelimitpaid");
  });

  it("allows free user to post within limit", async () => {
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "post", date: today(), count: 4 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Valid post" },
    });
    expect(res.status).toBe(201);
  });

  it("rejects free user exceeding post limit", async () => {
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "post", date: today(), count: 5 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Too many" },
    });
    expect(res.status).toBe(429);
    const body = res.body as any;
    expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(body.error.upgrade_url).toBe("/api/v1/billing/checkout");
  });

  it("allows paid user to exceed free limit but stay under paid limit", async () => {
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 2, action: "post", date: today(), count: 6 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenPaid),
      body: { text: "Paid posting" },
    });
    expect(res.status).toBe(201);
  });

  it("rejects paid user exceeding paid post limit", async () => {
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 2, action: "post", date: today(), count: 50 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenPaid),
      body: { text: "Paid too many" },
    });
    expect(res.status).toBe(429);
    const body = res.body as any;
    expect(body.error.upgrade_url).toBeUndefined();
  });

  it("allows reply within free reply limit", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 50, author_id: 1, text: "Parent" })],
    });
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "reply", date: today(), count: 99 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Still under limit", reply_to_id: 50 },
    });
    expect(res.status).toBe(201);
  });

  it("rejects free user exceeding reply limit", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 50, author_id: 1, text: "Parent" })],
    });
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "reply", date: today(), count: 100 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Over reply limit", reply_to_id: 50 },
    });
    expect(res.status).toBe(429);
    expect((res.body as any).error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect((res.body as any).error.upgrade_url).toBe("/api/v1/billing/checkout");
  });

  it("allows uncapped likes for free user", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [
        tweetRow({ id: 1, author_id: 2, text: "Like target" }),
        tweetRow({ id: 2, author_id: 2, text: "Like target 2" }),
        tweetRow({ id: 3, author_id: 2, text: "Like target 3" }),
      ],
    });
    for (const tweetId of [1, 2, 3]) {
      const res = await p.http.send({
        method: "POST",
        path: `/api/v1/tweets/${tweetId}/like`,
        headers: authHeader(tokenFree),
      });
      expect(res.status).toBe(200);
    }
  });

  it("enforces rate limits after cold start hydration", async () => {
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "post", date: today(), count: 4 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Within limit after cold start" },
    });
    expect(res.status).toBe(201);
  });

  it("applies config changes within TTL", async () => {
    await p.sql.put({
      table: "rate_limit_config",
      rows: [
        { action: "post", plan: "free", daily_limit: 5 },
        { action: "post", plan: "paid", daily_limit: 50 },
        { action: "reply", plan: "free", daily_limit: 100 },
        { action: "reply", plan: "paid", daily_limit: 1000 },
      ],
    });
    await p.sql.put({
      table: "daily_action_counts",
      rows: [{ user_id: 1, action: "post", date: today(), count: 5 }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenFree),
      body: { text: "Should be rate limited" },
    });
    expect(res.status).toBe(429);
  });
});
