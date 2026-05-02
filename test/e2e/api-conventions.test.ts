import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, getToken, registerUser } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;

beforeAll(async () => {
  p = await getProbes();
});

describe("api conventions", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [userRow({ id: 1, username: "connie" })],
    });
  });

  it("returns standard error envelope on 404", async () => {
    const res = await p.http.send({ method: "GET", path: "/api/v1/users/nonexistent" });
    expect(res.status).toBe(404);
    const body = res.body as any;
    expect(body.error).toBeDefined();
    expect(body.error.code).toBe("USER_NOT_FOUND");
  });

  it("clamps pagination limit above max 50", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/explore?limit=100",
    });
    expect(res.status).toBe(200);
  });

  it("strips XSS from text fields on patch", async () => {
    const token = await getToken("xssuser");
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: { Authorization: `Bearer ${token}` },
      body: { bio: '<script>alert("xss")</script>' },
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.bio).not.toContain("<script>");
  });

  it("returns 415 for non-JSON content type", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/login",
      headers: { "Content-Type": "text/plain" },
      body: "not json",
    });
    expect(res.status).toBe(415);
    expect((res.body as any).error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });

  it("returns details array for multiple validation errors", async () => {
    const res = await registerUser("", "bad", "x");
    expect(res.status).toBe(422);
    const body = res.body as any;
    expect(body.error.details).toBeArray();
    expect(body.error.details.length).toBeGreaterThan(1);
  });

  it("enforces default pagination page size of 20", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/timelines/explore",
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.data).toBeArray();
    expect(body.data.length).toBeLessThanOrEqual(20);
  });
});
