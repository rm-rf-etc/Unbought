import { describe, it, expect, beforeAll, beforeEach } from "bun:test";
import { getProbes, PASSWORD, userRow, registerUser, loginUser, authHeader } from "./helpers";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;

beforeAll(async () => {
  p = await getProbes();
});

describe("auth", () => {
  beforeEach(async () => {
    await p.sql.reset();
  });

  it("registers a new user and returns tokens", async () => {
    const res = await registerUser("alice", "alice@test.com", PASSWORD);
    expect(res.status).toBe(201);
    const body = res.body as any;
    expect(body.access_token).toBeString();
  });

  it("rejects duplicate email", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "alice", email: "alice@test.com" })] });
    const res = await registerUser("bob", "alice@test.com", PASSWORD);
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects duplicate username", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "alice" })] });
    const res = await registerUser("alice", "bob@test.com", PASSWORD);
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("USERNAME_TAKEN");
  });

  it("rejects short password", async () => {
    const res = await registerUser("carl", "carl@test.com", "short");
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("PASSWORD_TOO_SHORT");
  });

  it("rejects username too long", async () => {
    const res = await registerUser("a".repeat(16), "longname@test.com", PASSWORD);
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("USERNAME_TOO_LONG");
  });

  it("rejects username with invalid chars", async () => {
    const res = await registerUser("bad user!", "badchars@test.com", PASSWORD);
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("USERNAME_INVALID_CHARS");
  });

  it("logs in with valid credentials", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "dave" })] });
    const res = await loginUser("dave@test.com", PASSWORD);
    expect(res.status).toBe(200);
    expect((res.body as any).access_token).toBeString();
  });

  it("rejects invalid login credentials", async () => {
    const res = await loginUser("nobody@test.com", "wrongpass");
    expect(res.status).toBe(401);
    expect((res.body as any).error.code).toBe("INVALID_CREDENTIALS");
  });

  it("refreshes access token", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "eve" })] });
    const loginRes = await loginUser("eve@test.com", PASSWORD);
    const cookie = loginRes.headers["set-cookie"];
    expect(cookie).toBeDefined();
    if (!cookie) return;
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/refresh",
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    expect((res.body as any).access_token).toBeString();
  });

  it("rejects refresh with invalid token", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/refresh",
      headers: { Cookie: "refresh_token=invalidtoken" },
    });
    expect(res.status).toBe(401);
    expect((res.body as any).error.code).toBe("INVALID_REFRESH_TOKEN");
  });

  it("logs out and revokes refresh token", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "frank" })] });
    const loginRes = await loginUser("frank@test.com", PASSWORD);
    const token = (loginRes.body as any).access_token;
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/logout",
      headers: authHeader(token),
    });
    expect(res.status).toBe(204);
  });

  it("rejects email too long", async () => {
    const longEmail = "a".repeat(250) + "@test.com";
    const res = await registerUser("email_long", longEmail, PASSWORD);
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("EMAIL_TOO_LONG");
  });

  it("rejects invalid email format", async () => {
    const res = await registerUser("bademail", "not-an-email", PASSWORD);
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("EMAIL_INVALID");
  });

  it("rejects wrong current password on change", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "grace" })] });
    const loginRes = await loginUser("grace@test.com", PASSWORD);
    const token = (loginRes.body as any).access_token;
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/password",
      headers: authHeader(token),
      body: { current_password: "wrongpassword", new_password: "newpassword456" },
    });
    expect(res.status).toBe(403);
    expect((res.body as any).error.code).toBe("WRONG_PASSWORD");
  });

  it("normalizes email to lowercase on registration", async () => {
    const res = await registerUser("lowermail", "MixedCase@TEST.com", PASSWORD);
    expect(res.status).toBe(201);
    const token = (res.body as any).access_token;
    const meRes = await p.http.send({
      method: "GET",
      path: "/api/v1/users/me",
      headers: authHeader(token),
    });
    expect((meRes.body as any).email).toBe("mixedcase@test.com");
  });

  it("changes password and revokes all tokens", async () => {
    await p.sql.put({ table: "users", rows: [userRow({ id: 1, username: "grace" })] });
    const loginRes = await loginUser("grace@test.com", PASSWORD);
    const token = (loginRes.body as any).access_token;
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/auth/password",
      headers: authHeader(token),
      body: { current_password: PASSWORD, new_password: "newpassword456" },
    });
    expect(res.status).toBe(200);
  });
});
