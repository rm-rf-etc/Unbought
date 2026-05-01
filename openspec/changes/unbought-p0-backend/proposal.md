## Why

Build the Unbought P0 backend: a cooperative microblogging API that proves the platform functions and validates the $1/month paid-tier hypothesis. Elixir/Phoenix chosen for first-class WebSocket support (Phoenix Channels), OTP fault tolerance, and Oban's transactional job queue — all critical for real-time notifications and timeline fanout without unnecessary infrastructure dependencies.

## What Changes

- New Elixir/Phoenix umbrella application: `apps/api` (HTTP + WebSocket), `apps/core` (schemas + domain contexts), and `apps/workers` (Oban jobs)
- PostgreSQL primary datastore via Ecto
- Redis for timeline sorted-set cache only (reserved for future use: trending/hashtag TTL cache)
- Oban (Postgres-backed) for background jobs — no BullMQ, no separate Redis job queue
- Phoenix Channels for authenticated WebSocket connections (real-time notifications)
- Configurable rate limiting via ETS + DB-backed control knobs (no Redis counters)
- Stripe webhook integration for plan activation (free → paid)
- No frontend — JSON API only, all endpoints under `/api/v1/`

## Capabilities

### New Capabilities

- `user-auth`: Register, login, logout, JWT access/refresh token pair, password change (username 1–15 alphanumeric+underscore, email max 254 chars per RFC 5321)
- `user-profiles`: View public profile, edit own profile (display name max 50, bio max 160, location max 30, website max 100), XSS sanitization, follower list privacy setting (default private)
- `follow-system`: Follow/unfollow, follower list, following list, mutual-follow flags (lists gated by privacy setting)
- `tweets`: Compose (text only), delete, view single tweet, reply (threaded), retweet, undo retweet (retweets rendered as `retweet_of_id` only)
- `likes`: Like/unlike, like count, liked-by list, viewer like state
- `timeline`: Home timeline (fan-out-on-write hybrid), user timeline, explore/global feed — all public, deleted tweets removed from Redis on delete
- `notifications`: Generate on like/reply/follow/mention (one per mentioned user), retrieve list, mark read, real-time WS push, unread count as stored column
- `rate-limiting`: Config-driven per-action daily limits (UTC calendar day) (posts: 5/50, replies: 100/1000 for free/paid); likes and reposts uncapped; upgrade prompt on limit hit
- `billing`: Stripe checkout session creation, webhook handler for plan activation and end-of-period cancellation, plan state on user record
- `health`: Unauthenticated health check endpoint for load balancer/monitoring
- `api-conventions`: Standard error envelope, standard pagination envelope (default 20, max 50), XSS sanitization, content-type validation

### Modified Capabilities

(none — greenfield)

## Impact

- New Elixir umbrella app at repo root
- PostgreSQL schema via Ecto migrations
- Redis required for timeline cache and trending cache only
- Stripe API keys required in config
- All tests use ExUnit; full mock coverage via Mox; no external service calls in test suite
- Each implementation unit gets a dedicated plan file under `plans/`
