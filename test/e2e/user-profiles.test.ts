import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, userRow, getToken, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;
let token: string;

beforeAll(async () => {
  p = await getProbes();
});

describe("user profiles", () => {
  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "heidi", followers_visible: true }),
        userRow({ id: 2, username: "ivan", followers_visible: false }),
      ],
    });
    token = await getToken("heidi");
  });

  it("returns own profile for authenticated user", async () => {
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/me",
      headers: authHeader(token),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.username).toBe("heidi");
    expect(body.plan).toBe("free");
    expect(body.email).toBe("heidi@test.com");
    expect(body.follower_count).toBe(0);
  });

  it("patches own profile fields", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: {
        display_name: "Heidi New",
        bio: "A new bio",
        location: "NYC",
        website: "https://example.com",
        followers_visible: true,
      },
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.display_name).toBe("Heidi New");
    expect(body.bio).toBe("A new bio");
    expect(body.location).toBe("NYC");
    expect(body.website).toBe("https://example.com");
  });

  it("rejects website without http prefix", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: { website: "example.com" },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("WEBSITE_INVALID");
  });

  it("rejects bio too long", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: { bio: "a".repeat(161) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("BIO_TOO_LONG");
  });

  it("returns public profile for any user", async () => {
    const res = await p.http.send({ method: "GET", path: "/api/v1/users/heidi" });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.username).toBe("heidi");
    expect(body.follower_count).toBe(0);
  });

  it("returns public profile with relationship flags when authenticated", async () => {
    await p.sql.put({
      table: "follows",
      rows: [
        { follower_id: 1, followee_id: 2, inserted_at: "2025-01-15T00:00:00Z" },
        { follower_id: 2, followee_id: 1, inserted_at: "2025-01-15T00:00:01Z" },
      ],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/ivan",
      headers: authHeader(token),
    });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.is_following).toBe(true);
    expect(body.follows_you).toBe(true);
  });

  it("allows user to view own private follower list", async () => {
    const ivanToken = await getToken("ivan");
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/users/ivan/followers",
      headers: authHeader(ivanToken),
    });
    expect(res.status).toBe(200);
  });

  it("rejects display name too long", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: { display_name: "a".repeat(51) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("DISPLAY_NAME_TOO_LONG");
  });

  it("rejects location too long", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: { location: "a".repeat(31) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("LOCATION_TOO_LONG");
  });

  it("rejects website too long", async () => {
    const res = await p.http.send({
      method: "PATCH",
      path: "/api/v1/users/me",
      headers: authHeader(token),
      body: { website: "https://" + "a".repeat(101) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("WEBSITE_TOO_LONG");
  });

  it("returns 404 for nonexistent user", async () => {
    const res = await p.http.send({ method: "GET", path: "/api/v1/users/nobody" });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("USER_NOT_FOUND");
  });
});
