import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let tokenA: string;
let tokenB: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("follow system", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "follower1", followers_visible: true }),
        userRow({ id: 2, username: "follower2", followers_visible: false }),
        userRow({ id: 3, username: "follower3", followers_visible: true }),
      ],
    });
    tokenA = await getToken("follower1");
    tokenB = await getToken("follower2");
  });

  it("follows another user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/follower2/follow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("follow is idempotent", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/follower2/follow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("rejects self-follow", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/follower1/follow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("CANNOT_FOLLOW_SELF");
  });

  it("unfollows a user", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/follower2/unfollow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("unfollow is idempotent for non-followed user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/follower2/unfollow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("returns followers list for public profile", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 2, followee_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower1/followers",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeGreaterThan(0);
  });

  it("returns 403 for followers of private profile by stranger", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower2/followers",
    });
    expect(res.status).toBe(403);
    expect((res.body as any).error.code).toBe("FOLLOWERS_PRIVATE");
  });

  it("allows follower to view private profile followers", async () => {
    await p.sql.put({
      table: "follows",
      rows: [{ follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower2/followers",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
  });

  it("rejects follow of non-existent user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/users/nobody/follow",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("USER_NOT_FOUND");
  });

  it("returns 403 for following list of private profile by stranger", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower2/following",
    });
    expect(res.status).toBe(403);
    expect((res.body as any).error.code).toBe("FOLLOWERS_PRIVATE");
  });

  it("returns mutual-follow flags in follower list", async () => {
    await p.sql.put({
      table: "follows",
      rows: [
        { follower_id: 2, followee_id: 1, inserted_at: "2025-01-15T00:00:00Z" },
        { follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower1/followers",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    const follower = body.data.find((f: any) => f.username === "follower2");
    expect(follower).toBeDefined();
    expect(follower.mutual).toBe(true);
  });

  it("returns following list with cursor pagination", async () => {
    await p.sql.put({
      table: "follows",
      rows: [
        { follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" },
        { follower_id: 1, followee_id: 3, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/follower1/following?limit=1",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data.length).toBe(1);
    expect(body.next_cursor).toBeTruthy();
  });
});
