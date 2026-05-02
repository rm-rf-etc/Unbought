import { probes } from "@codery/probes";
import type { ProbesInstance } from "@codery/probes";

let _p: ProbesInstance | null = null;

export async function getProbes(): Promise<ProbesInstance> {
  if (!_p) {
    _p = await probes({
      sql: { path: "./data/test.db", reset_on_start: true },
      http: { client: { base_url: "http://localhost:4000", timeout_ms: 5000 } },
      tcp: [
        { name: "redis", port: 16379, handshake: "redis", idle_timeout_ms: 10000 },
      ],
    });
  }
  return _p;
}

export function hashPassword(password: string): string {
  return Bun.password.hashSync(password, { algorithm: "bcrypt", cost: 12 });
}

export function authHeader(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export const PASSWORD = "password123";

export async function registerUser(
  username: string,
  email: string,
  password: string,
) {
  const p = await getProbes();
  return p.http.send({
    method: "POST",
    path: "/api/v1/auth/register",
    body: { username, email, password },
  });
}

export async function loginUser(email: string, password: string) {
  const p = await getProbes();
  return p.http.send({
    method: "POST",
    path: "/api/v1/auth/login",
    body: { email, password },
  });
}

export async function getToken(
  username: string,
  email = `${username}@test.com`,
  password = PASSWORD,
): Promise<string> {
  const res = await registerUser(username, email, password);
  if (res.status === 201) return (res.body as any).access_token;
  const loginRes = await loginUser(email, password);
  return (loginRes.body as any).access_token;
}

type UserRow = Record<string, unknown>;
type TweetRow = Record<string, unknown>;

export function userRow(u: {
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
    password_hash: hashPassword(u.password ?? PASSWORD),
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

export function tweetRow(t: {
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
