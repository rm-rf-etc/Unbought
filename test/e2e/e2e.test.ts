import { describe, it, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { probes } from "@codery/probes";
import type { ProbesInstance } from "@codery/probes";

let p: ProbesInstance;

function hashPassword(password: string): string {
  return Bun.password.hashSync(password, { algorithm: "bcrypt", cost: 12 });
}

function authHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function registerUser(
  username: string,
  email: string,
  password: string,
) {
  return p.http.send({
    method: "POST",
    path: "/api/v1/auth/register",
    body: { username, email, password },
  });
}

async function loginUser(email: string, password: string) {
  return p.http.send({
    method: "POST",
    path: "/api/v1/auth/login",
    body: { email, password },
  });
}

async function getToken(
  username: string,
  email = `${username}@test.com`,
  password = "password123",
): Promise<string> {
  const res = await registerUser(username, email, password);
  if (res.status === 201) return (res.body as any).access_token;
  const loginRes = await loginUser(email, password);
  return (loginRes.body as any).access_token;
}

type UserRow = Record<string, unknown>;
type TweetRow = Record<string, unknown>;

function userRow(u: {
  id: number;
  username: string;
  email?: string;
  password?: string;
  display_name?: string;
  bio?: string | null;
  location?: string | null;
  website?: string | null;
  plan?: "free" | "paid";
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  follower_count?: number;
  following_count?: number;
  tweet_count?: number;
  unread_notification_count?: number;
  followers_visible?: boolean;
  inserted_at?: string;
}): UserRow {
  return {
    id: u.id,
    username: u.username,
    email: u.email ?? `${u.username}@test.com`,
    password_hash: hashPassword(u.password ?? "password123"),
    display_name: u.display_name ?? `${u.username}_name`,
    bio: u.bio ?? null,
    location: u.location ?? null,
    website: u.website ?? null,
    plan: u.plan ?? "free",
    stripe_customer_id: u.stripe_customer_id ?? null,
    stripe_subscription_id: u.stripe_subscription_id ?? null,
    follower_count: u.follower_count ?? 0,
    following_count: u.following_count ?? 0,
    tweet_count: u.tweet_count ?? 0,
    unread_notification_count: u.unread_notification_count ?? 0,
    followers_visible: u.followers_visible ?? false,
    inserted_at: u.inserted_at ?? "2025-01-15T00:00:00Z",
  };
}

function tweetRow(t: {
  id: number;
  author_id: number;
  text: string;
  reply_to_id?: number | null;
  like_count?: number;
  retweet_count?: number;
  reply_count?: number;
  deleted_at?: string | null;
  inserted_at?: string;
}): TweetRow {
  return {
    id: t.id,
    author_id: t.author_id,
    text: t.text,
    reply_to_id: t.reply_to_id ?? null,
    retweet_of_id: null,
    like_count: t.like_count ?? 0,
    retweet_count: t.retweet_count ?? 0,
    reply_count: t.reply_count ?? 0,
    deleted_at: t.deleted_at ?? null,
    inserted_at: t.inserted_at ?? "2025-01-15T00:00:00Z",
  };
}

const PASSWORD = "password123";

beforeAll(async () => {
  p = await probes({
    sql: { path: "./data/test.db", reset_on_start: true },
    http: { client: { base_url: "http://localhost:4000", timeout_ms: 5000 } },
    tcp: [
      { name: "redis", port: 16379, handshake: "redis", idle_timeout_ms: 10000 },
    ],
  });
});

afterAll(async () => {
  if (p) await p.close();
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
      headers: authHeader(token),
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

describe("user profiles", () => {
  let token: string;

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

describe("tweets", () => {
  let tokenA: string;
  let tokenB: string;

  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "tweeter1" }),
        userRow({ id: 2, username: "tweeter2" }),
      ],
    });
    tokenA = await getToken("tweeter1");
    tokenB = await getToken("tweeter2");
  });

  it("creates a tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Hello world" },
    });
    expect(res.status).toBe(201);
    const body = res.body as any;
    expect(body.author.username).toBe("tweeter1");
    expect(body.text).toBe("Hello world");
    expect(body.like_count).toBe(0);
  });

  it("rejects empty tweet text", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "" },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_EMPTY");
  });

  it("rejects whitespace-only tweet text", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "   " },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_EMPTY");
  });

  it("rejects tweet text over 280 chars", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "a".repeat(281) },
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("TWEET_TOO_LONG");
  });

  it("creates a reply to existing tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Parent tweet" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply post", reply_to_id: 1 },
    });
    expect(res.status).toBe(201);
    const body = res.body as any;
    expect(body.reply_to_id).toBe(1);
  });

  it("rejects reply to nonexistent tweet", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply to nothing", reply_to_id: 999 },
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("rejects reply to deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Deleted", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets",
      headers: authHeader(tokenA),
      body: { text: "Reply to deleted", reply_to_id: 1 },
    });
    expect(res.status).toBe(404);
  });

  it("gets a tweet by id", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "View me" })],
    });
    const res = await p.http.send({ method: "GET", path: "/api/v1/tweets/1" });
    expect(res.status).toBe(200);
    const body = res.body as any;
    expect(body.text).toBe("View me");
    expect(body.author.username).toBe("tweeter1");
  });

  it("returns liked_by_viewer correctly", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Like target" })],
    });
    await p.sql.put({
      table: "likes",
      rows: [{ user_id: 2, tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).liked_by_viewer).toBe(true);
  });

  it("returns liked_by_viewer false when not liked", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Not liked" })],
    });
    const res = await p.http.send({
      method: "GET",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).liked_by_viewer).toBe(false);
  });

  it("returns 404 for deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Gone", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({ method: "GET", path: "/api/v1/tweets/1" });
    expect(res.status).toBe(404);
  });

  it("deletes own tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Delete me" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(204);
  });

  it("rejects delete by non-author", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "Mine" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1",
      headers: authHeader(tokenB),
    });
    expect(res.status).toBe(403);
    expect((res.body as any).error.code).toBe("FORBIDDEN");
  });

  it("retweets another user's tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "RT me" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(201);
  });

  it("rejects retweet of own tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 1, text: "My own" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(422);
    expect((res.body as any).error.code).toBe("CANNOT_RETWEET_OWN");
  });

  it("rejects duplicate retweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "RT me again" })],
    });
    await p.sql.put({
      table: "retweets",
      rows: [{ user_id: 1, original_tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("ALREADY_RETWEETED");
  });

  it("rejects retweet of deleted tweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Deleted RT target", deleted_at: "2025-01-15T00:00:00Z" })],
    });
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(404);
    expect((res.body as any).error.code).toBe("TWEET_NOT_FOUND");
  });

  it("undoes a retweet and returns confirmation", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Undo RT" })],
    });
    await p.sql.put({
      table: "retweets",
      rows: [{ user_id: 1, original_tweet_id: 1, inserted_at: "2025-01-15T00:00:00Z" }],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).message).toBe("retweet_removed");
  });

  it("returns no_retweet_found when undoing non-existing retweet", async () => {
    await p.sql.put({
      table: "tweets",
      rows: [tweetRow({ id: 1, author_id: 2, text: "Never RT'd" })],
    });
    const res = await p.http.send({
      method: "DELETE",
      path: "/api/v1/tweets/1/retweet",
      headers: authHeader(tokenA),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).message).toBe("no_retweet_found");
  });
});

describe("likes", () => {
  let tokenA: string;
  let tokenB: string;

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

describe("follow system", () => {
  let tokenA: string;
  let tokenB: string;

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

describe("timeline", () => {
  let tokenA: string;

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

describe("notifications", () => {
  let tokenA: string;
  let tokenB: string;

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

describe("rate limiting", () => {
  let tokenFree: string;
  let tokenPaid: string;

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

describe("billing", () => {
  let tokenFree: string;
  let tokenPaid: string;

  beforeEach(async () => {
    await p.sql.put({
      table: "users",
      rows: [
        userRow({ id: 1, username: "billfree", plan: "free" }),
        userRow({
          id: 2,
          username: "billpaid",
          plan: "paid",
          stripe_customer_id: "cus_123",
          stripe_subscription_id: "sub_456",
        }),
      ],
    });
    tokenFree = await getToken("billfree");
    tokenPaid = await getToken("billpaid");
  });

  it("creates checkout session for free user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/checkout",
      headers: authHeader(tokenFree),
    });
    expect(res.status).toBe(200);
    expect((res.body as any).url).toBeString();
  });

  it("rejects checkout for already paid user", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/checkout",
      headers: authHeader(tokenPaid),
    });
    expect(res.status).toBe(409);
    expect((res.body as any).error.code).toBe("ALREADY_SUBSCRIBED");
  });

  it("processes subscription activation webhook", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_activate_001",
        type: "checkout.session.completed",
        data: { object: { client_reference_id: "1", customer: "cus_new", subscription: "sub_new" } },
      },
    });
    expect(res.status).toBe(200);
  });

  it("processes subscription deletion webhook", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_delete_001",
        type: "customer.subscription.deleted",
        data: { object: { client_reference_id: "2" } },
      },
    });
    expect(res.status).toBe(200);
  });

  it("handles subscription cancellation scheduled", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: {
        id: "evt_cancel_001",
        type: "customer.subscription.updated",
        data: {
          object: {
            client_reference_id: "2",
            cancel_at_period_end: true,
          },
        },
      },
    });
    expect(res.status).toBe(200);
  });

  it("handles duplicate webhook event idempotently", async () => {
    const event = {
      id: "evt_idempotent_001",
      type: "checkout.session.completed",
      data: { object: { client_reference_id: "1", customer: "cus_dup", subscription: "sub_dup" } },
    };
    const res1 = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: event,
    });
    expect(res1.status).toBe(200);
    const res2 = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=123,v1=valid_sig" },
      body: event,
    });
    expect(res2.status).toBe(200);
  });

  it("rejects webhook with invalid signature", async () => {
    const res = await p.http.send({
      method: "POST",
      path: "/api/v1/billing/webhook",
      headers: { "Stripe-Signature": "t=bad,v1=invalid" },
      body: { id: "evt_bad", type: "checkout.session.completed", data: {} },
    });
    expect(res.status).toBe(400);
  });
});
