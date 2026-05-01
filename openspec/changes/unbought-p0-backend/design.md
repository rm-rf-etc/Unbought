## Context

Greenfield Elixir/Phoenix backend for Unbought — a cooperative microblogging platform. P0 scope: prove platform functions and validate $1/month paid-tier conversion. No frontend; JSON API only. TDD with full Mox coverage, smallest incremental units, dedicated plan file per unit.

## Goals / Non-Goals

**Goals:**
- Correct, fully-tested Elixir/Phoenix JSON API for all P0 capabilities
- Config-driven rate limiting (ETS counters, control knobs in DB/env)
- Transactional job enqueue via Oban (tweet insert + fanout job = one DB transaction)
- Real-time notification push via Phoenix Channels
- Stripe plan activation via webhook
- Zero external service calls in test suite (Mox for all boundaries)
- Each implementation unit has a dedicated plan file under `plans/`

**Non-Goals:**
- Frontend / LiveView
- Media uploads (text-only P0)
- Quote tweets, hashtags, search, trending, creator analytics, scheduling
- Ads infrastructure
- Governance UI
- Horizontal scaling / clustering (single-node P0; OTP makes this addable later)

## Decisions

### 1. Elixir umbrella app: `apps/api` + `apps/core` + `apps/workers`

`apps/api` — Phoenix (HTTP + Channels). `apps/workers` — Oban job definitions and handlers. `apps/core` — schemas, Ecto repos, domain logic. Clean boundary: HTTP layer calls context functions and enqueues jobs; workers are ignorant of HTTP. Dependencies: `apps/api` → `apps/core` (contexts), `apps/api` → `apps/workers` (job enqueue), `apps/workers` → `apps/core` (schemas). No circular dependency.

*Alternative*: Single Phoenix app — simpler initially but harder to extract workers later; umbrella makes the boundary explicit from day one.

### 2. Ecto + PostgreSQL, no query builder abstraction

Ecto changesets for validation, Ecto.Multi for atomic operations (follow + count update, tweet insert + Oban job). Raw SQL via `Ecto.Adapters.SQL.query/3` only when Ecto's query DSL is insufficient (e.g., complex FTS).

*Alternative*: Ash Framework — powerful but steep learning curve, over-engineered for P0.

### 3. Oban for all background jobs (no Redis job queue)

Jobs: `TimelineFanoutWorker`, `NotificationDispatchWorker`. Oban inserts job rows in same Postgres transaction as the triggering write — no dual-write problem. Job retries, dead-letter queue, and web dashboard included.

*Alternative*: BullMQ (Redis) — requires Redis as a second job store; dual-write risk on crash between Postgres commit and Redis enqueue.

### 4. JWT via `jose` + `guardian`

Guardian for Phoenix integration. Access token: 15-minute TTL, signed HS256. Refresh token: 30-day TTL, stored as hashed value in `refresh_tokens` table, httpOnly cookie. Rotation on use; all tokens invalidated on password change.

*Alternative*: Pow — full auth library, opinionated session model conflicts with API-first JWT design.

### 5. Rate limiting via ETS + DB control knobs

Per-user, per-action, per-day counters stored in ETS (in-process, microsecond reads). Counter key: `{user_id, action, date}`. On server restart, ETS is cold — counters rebuild from DB on first hit (lazy hydration from `daily_action_counts` table). Control knobs (limits per plan per action) stored in DB table `rate_limit_config`, cached in ETS with 5-min TTL.

*Alternative*: Redis counters — adds Redis dependency for rate limiting; ETS is sufficient at single-node P0 scale and eliminates a network round-trip per request.

### 6. Timeline: hybrid fan-out-on-write

On tweet creation: `TimelineFanoutWorker` writes tweet ID to each follower's Redis sorted set (score = Unix timestamp). Threshold: users with >5000 followers skip fan-out (power-user path — merge at read time). Home timeline read: fetch from Redis sorted set + merge power-user tweets from DB.

*Alternative*: Pure fan-out-on-read — simpler but timeline reads hit DB for every followed user at scale.

### 7. Phoenix Channels for WebSocket notifications

One authenticated channel per user: `"user:{user_id}"`. `NotificationDispatchWorker` publishes to `Phoenix.PubSub` after inserting notification row; Channel subscriber receives and pushes to client. No Redis pub/sub needed for WS — `Phoenix.PubSub` with `pg` adapter handles single-node (and is cluster-ready).

*Alternative*: Server-Sent Events — unidirectional, no existing Phoenix primitive, adds complexity.

### 8. Mox for all external boundaries

Define behaviours for: `Unbought.Stripe.Client`, `Unbought.Redis.Client`, `Unbought.Mailer` (future). All tests use `Mox.defmock/2`. No HTTP calls, no Redis calls, no Stripe calls in test suite. Integration tests (tagged `@tag :integration`) run separately against real services.

### 9. Plan files under `plans/`

Each implementation unit (e.g., `user-auth`, `tweet-compose`, `timeline-fanout`) gets `plans/<unit>.md` before implementation begins. Plan file: context, acceptance criteria, test cases to write first, implementation steps, rollback notes. The agent reads the plan file before generating code.

### 10. Input validation limits

Username: 1–15 chars, alphanumeric + underscore (matches microblogging convention). Email: max 254 chars per RFC 5321. Display name: max 50 chars. Bio: max 160 chars. Location: max 30 chars. Website: max 100 chars, must start with `http://` or `https://`. All text inputs sanitized at the API layer to strip HTML tags and escape special characters (XSS prevention).

### 11. Follower list privacy

Users have a `followers_visible` boolean (default `false`). When `false`, only the user and their followers can view follower/following lists. When `true`, any client can view them. This opt-in public model errs on the side of privacy.

### 12. Retweet rendering

Retweets in tweet and timeline responses include `retweet_of_id` only — no embedded original tweet. Clients fetch the original tweet separately if needed. This keeps responses small and avoids nested data.

### 13. Unread notification count as stored column

`unread_notification_count` column on `users` table, incremented atomically by `NotificationDispatchWorker`, reset to 0 on mark-read. Faster than computed query; drift risk mitigated by Oban job atomicity.

### 14. Stripe end-of-period cancellation

On `customer.subscription.updated` with `cancel_at_period_end=true`, record pending cancellation but keep plan as `paid`. On `customer.subscription.deleted`, downgrade to `free`. Users retain paid benefits through the billing period they paid for.

### 15. Health check endpoint

`GET /api/v1/health` returns `{"status": "ok"}` (200) or `{"status": "unhealthy", "error": "database_unavailable"}` (503). No auth required. Used by load balancers and monitoring.

## Risks / Trade-offs

- **ETS cold-start on restart** → Lazy hydration from DB on first counter miss; brief window of under-counting acceptable at P0 scale
- **Redis sorted sets as SPOF for home timeline** → Graceful fallback to DB query if Redis unavailable; acceptable degradation
- **Single-node OTP** → No distributed concerns at P0; Phoenix.PubSub `pg` adapter is cluster-ready when needed
- **Stripe webhook replay** → Oban job idempotency key = Stripe event ID; duplicate events are no-ops
- **Guardian token revocation gap** → 15-min access token window; refresh token revocation on logout/password-change covers the main attack surface

## Migration Plan

Greenfield. Deployment sequence:
1. Provision PostgreSQL, Redis
2. Set env vars (DB URL, Redis URL, Stripe keys, Guardian secret)
3. Run `mix ecto.migrate`
4. Start umbrella app (`mix phx.server` or release)

Rollback: redeploy previous release; Ecto migration `down` functions included for every migration.

## Open Questions

- Stripe plan: monthly subscription only, or also annual? (default: monthly for P0)
- Password reset flow (email): in scope for P0 or post-launch? (recommend: post-launch; P0 = change password only when authenticated)
- `plans/` directory: part of this repo or separate workspace? (default: same repo, `plans/` at root)
