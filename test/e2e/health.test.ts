import { describe, it, expect, beforeAll } from "bun:test";
import { getProbes } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;

beforeAll(async () => {
  p = await getProbes();
});

describe("health", () => {
  it("returns ok when db is available", async () => {
    const res = await p.http.send({ method: "GET", path: "/api/v1/health" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("returns 503 when db is unavailable", async () => {
    await p.sql.reset();
    const res = await p.http.send({ method: "GET", path: "/api/v1/health" });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: "unhealthy", error: "database_unavailable" });
  });
});
