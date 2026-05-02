import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { probes } from "@codery/probes";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;

describe("user profile", () => {
  beforeAll(async () => {
    p = await probes({
      sql: { path: "./data/test.db", reset_on_start: true },
      http: { client: { base_url: "http://localhost:3001" } },
    });
    await p.sql.put({
      table: "users",
      rows: [
        { id: 1, handle: "alice", profile_name: "Alice Chen", join_date: "2025-01-15" },
      ],
    });
  });

  afterAll(async () => {
    await p.close();
  });

  it("returns 200 with user data for existing user", async () => {
    const res = await p.http.send({ method: "GET", path: "/user/profile/1" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 1,
      handle: "alice",
      profile_name: "Alice Chen",
      join_date: "2025-01-15",
    });
  });

  it("returns 404 for nonexistent user", async () => {
    const res = await p.http.send({ method: "GET", path: "/user/profile/999" });
    expect(res.status).toBe(404);
  });
});
