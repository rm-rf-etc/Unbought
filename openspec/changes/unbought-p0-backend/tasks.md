## 1. Umbrella App Setup

- [ ] 1.1 Write plan file: `plans/01-umbrella-setup.md` (structure, deps, config, test setup)
- [ ] 1.2 Initialize Elixir umbrella with `mix new unbought --umbrella`
- [ ] 1.3 Create `apps/core` (Ecto schemas, repo, domain contexts)
- [ ] 1.4 Create `apps/api` (Phoenix, HTTP + Channels)
- [ ] 1.5 Create `apps/workers` (Oban job modules)
- [ ] 1.6 Add deps to root `mix.exs`: phoenix, ecto_sql, postgrex, oban, guardian, bcrypt_elixir, jose, redix, jason, mox, ex_machina
- [ ] 1.7 Configure Ecto repo in `apps/core`; wire into umbrella supervision tree
- [ ] 1.8 Configure Phoenix endpoint in `apps/api` (JSON only, no HTML)
- [ ] 1.9 Configure Oban in `apps/workers` supervision tree
- [ ] 1.10 Set up ExUnit with `Mox` and `ExMachina` in test support
- [ ] 1.11 Add `docker-compose.yml` for local PostgreSQL and Redis

## 2. Database Schema & Migrations

- [ ] 2.1 Write plan file: `plans/02-schema.md` (all tables, indexes, constraints)
- [ ] 2.2 Migration: `users` (id, username, email, password_hash, display_name, bio, location, website, plan varchar(10) default 'free', stripe_customer_id, stripe_subscription_id, follower_count default 0, following_count default 0, tweet_count default 0, unread_notification_count default 0, followers_visible boolean default false, inserted_at)
- [ ] 2.3 Migration: `refresh_tokens` (id, user_id, token_hash, expires_at, revoked_at, inserted_at)
- [ ] 2.4 Migration: `tweets` (id, author_id, text varchar(280), reply_to_id, retweet_of_id, like_count, retweet_count, reply_count, deleted_at, inserted_at)
- [ ] 2.5 Migration: `follows` (follower_id, followee_id, inserted_at) — unique(follower_id, followee_id)
- [ ] 2.6 Migration: `likes` (user_id, tweet_id, inserted_at) — unique(user_id, tweet_id)
- [ ] 2.7 Migration: `retweets` (user_id, original_tweet_id, inserted_at) — unique(user_id, original_tweet_id), FK to tweets(id). References the ORIGINAL tweet being retweeted.
- [ ] 2.8 Migration: `notifications` (id, recipient_id, actor_id, type, tweet_id, read_at, inserted_at)
- [ ] 2.9 Migration: `daily_action_counts` (user_id, action, date, count) — unique(user_id, action, date)
- [ ] 2.10 Migration: `rate_limit_config` (action, plan, daily_limit) — unique(action, plan)
- [ ] 2.11 Migration: `oban_jobs` (standard Oban migration)
- [ ] 2.12 Seed `rate_limit_config`: post/free=5, post/paid=50, reply/free=100, reply/paid=1000
- [ ] 2.13 Add indexes: users(username) unique, users(email) unique, follows(followee_id), likes(tweet_id), notifications(recipient_id, read_at), tweets(author_id, inserted_at), tweets(reply_to_id), unique(author_id, retweet_of_id) WHERE retweet_of_id IS NOT NULL

## 3. Core Schemas & Changesets

- [ ] 3.1 Write plan file: `plans/03-schemas.md`
- [ ] 3.2 `Core.Accounts.User` schema + changeset (registration, profile update, plan update)
- [ ] 3.3 `Core.Accounts.RefreshToken` schema + changeset
- [ ] 3.4 `Core.Tweets.Tweet` schema + changeset (compose, reply, soft-delete)
- [ ] 3.5 `Core.Tweets.Retweet` schema + changeset
- [ ] 3.6 `Core.Social.Follow` schema + changeset
- [ ] 3.7 `Core.Social.Like` schema + changeset
- [ ] 3.8 `Core.Notifications.Notification` schema + changeset
- [ ] 3.9 `Core.RateLimit.Config` schema (read-only, ETS-backed)
- [ ] 3.10 `Core.Billing.Event` — Stripe event idempotency record
- [ ] 3.11 ExMachina factories for all schemas

## 4. Authentication Context

- [ ] 4.1 Write plan file: `plans/04-auth.md`
- [ ] 4.2 `Core.Accounts.register/1` — validate, hash password, insert user, return tokens
- [ ] 4.3 `Core.Accounts.login/2` — verify email+password, issue tokens
- [ ] 4.4 `Core.Accounts.refresh_token/1` — validate hash, rotate, return new tokens
- [ ] 4.5 `Core.Accounts.logout/1` — revoke refresh token
- [ ] 4.6 `Core.Accounts.change_password/3` — verify current, update hash, revoke all tokens
- [ ] 4.7 Guardian token generation/verification helpers
- [ ] 4.8 Tests: all scenarios from user-auth spec, Mox for external calls (none needed here)

## 5. Auth API Endpoints

- [ ] 5.1 Write plan file: `plans/05-auth-api.md`
- [ ] 5.2 Router: `POST /api/v1/auth/register`, login, refresh, logout, password
- [ ] 5.3 `ApiWeb.AuthController` — delegates to `Core.Accounts`, formats responses
- [ ] 5.4 `ApiWeb.AuthPipeline` — Guardian plug for protected routes
- [ ] 5.5 Tests: controller tests with Mox for `Core.Accounts` (boundary mock)

## 6. User Profiles Context & API

- [ ] 6.1 Write plan file: `plans/06-profiles.md`
- [ ] 6.2 `Core.Accounts.get_user_by_username/2` — returns profile + relationship flags
- [ ] 6.3 `Core.Accounts.update_profile/2` — validate and update display_name, bio, location, website
- [ ] 6.4 Router: `GET /api/v1/users/:username`, `PATCH /api/v1/users/me`, `GET /api/v1/users/me`
- [ ] 6.5 `ApiWeb.UserController` — delegates to context, formats JSON
- [ ] 6.6 Tests: context unit tests + controller tests

## 7. Follow System Context & API

- [ ] 7.1 Write plan file: `plans/07-follows.md`
- [ ] 7.2 `Core.Social.follow/2` — `Ecto.Multi`: insert follow + increment both counts
- [ ] 7.3 `Core.Social.unfollow/2` — `Ecto.Multi`: delete follow + decrement counts
- [ ] 7.4 `Core.Social.list_followers/3` — cursor-paginated, with mutual-follow flags
- [ ] 7.5 `Core.Social.list_following/3` — cursor-paginated, with mutual-follow flags
- [ ] 7.6 Router: follow/unfollow POST, followers/following GET
- [ ] 7.7 `ApiWeb.FollowController`
- [ ] 7.8 Tests: all scenarios from follow-system spec

## 8. Rate Limiting Infrastructure

- [ ] 8.1 Write plan file: `plans/08-rate-limiting.md`
- [ ] 8.2 `Core.RateLimit.ConfigCache` — GenServer that loads `rate_limit_config` into ETS, refreshes every 5 min
- [ ] 8.3 `Core.RateLimit.Counter` — ETS-based counter with lazy DB hydration from `daily_action_counts`
- [ ] 8.4 `Core.RateLimit.check/3` — `{:ok, remaining}` or `{:error, :rate_limited}`
- [ ] 8.5 `Core.RateLimit.increment/3` — atomic ETS increment + async DB upsert
- [ ] 8.6 `ApiWeb.Plugs.RateLimit` — plug that calls `check/3` before action, returns 429 with upgrade_url on limit
- [ ] 8.7 Tests: ETS counter behavior, cold-start hydration, limit enforcement per plan, uncapped actions

## 9. Tweets Context & API

- [ ] 9.1 Write plan file: `plans/09-tweets.md`
- [ ] 9.2 `Core.Tweets.create_tweet/2` — validate, insert tweet, enqueue `TimelineFanoutWorker` in `Ecto.Multi`, parse @mentions for notification worker enqueue
- [ ] 9.3 `Core.Tweets.create_reply/3` — validate reply_to exists and not deleted, rate-limit check (reply action), insert, enqueue workers
- [ ] 9.4 `Core.Tweets.delete_tweet/2` — verify authorship, set deleted_at, enqueue timeline cleanup job to remove tweet ID from follower Redis sorted sets
- [ ] 9.5 `Core.Tweets.get_tweet/2` — fetch non-deleted tweet with counts + viewer like state
- [ ] 9.6 `Core.Tweets.retweet/2` — insert retweet record, increment count, enqueue notification
- [ ] 9.7 `Core.Tweets.undo_retweet/2` — delete retweet record, decrement count, enqueue timeline cleanup job to remove retweet tweet ID from follower Redis sorted sets
- [ ] 9.8 `Core.Tweets.extract_mentions/1` — parse @username references from tweet text, return list of matching user IDs
- [ ] 9.9 Integrate mention extraction into tweet compose flow — generate one mention notification per mentioned user (exclude author)
- [ ] 9.10 Router: tweets CRUD + retweet endpoints
- [ ] 9.11 `ApiWeb.TweetController`
- [ ] 9.12 Apply `RateLimit` plug (post action) to compose endpoint; (reply action) to reply endpoint
- [ ] 9.13 Tests: all scenarios from tweets spec, Mox for Redis client, Oban test mode

## 10. Likes Context & API

- [ ] 10.1 Write plan file: `plans/10-likes.md`
- [ ] 10.2 `Core.Social.like_tweet/2` — upsert like, atomic count increment, enqueue notification
- [ ] 10.3 `Core.Social.unlike_tweet/2` — delete like, atomic count decrement
- [ ] 10.4 `Core.Social.list_likers/3` — cursor-paginated liked-by list
- [ ] 10.5 `Core.Social.viewer_like_state/3` — boolean, used when building tweet responses
- [ ] 10.6 Router + `ApiWeb.LikeController`
- [ ] 10.7 Tests: idempotency, count accuracy, viewer state

## 11. Timeline Workers & Redis Client

- [ ] 11.1 Write plan file: `plans/11-timeline-workers.md`
- [ ] 11.2 Define `Unbought.Redis.Client` behaviour (get, zadd, zrevrange, del)
- [ ] 11.3 `Core.Redis.Client` — Redix-backed implementation
- [ ] 11.4 `Mox.defmock(MockRedis, for: Unbought.Redis.Client)` in test support
- [ ] 11.5 `Workers.TimelineFanoutWorker` — Oban job: fetch follower IDs, skip power users (>5000 followers), zadd to each follower's sorted set in Redis
- [ ] 11.6 `Core.Timeline.home_timeline/3` — read from Redis sorted set, fetch tweet records from DB, merge power-user tweets, cursor pagination
- [ ] 11.7 `Core.Timeline.user_timeline/3` — DB query, cursor pagination
- [ ] 11.8 `Core.Timeline.explore_feed/2` — DB query all non-deleted tweets, cursor pagination
- [ ] 11.9 Router + `ApiWeb.TimelineController`
- [ ] 11.10 Tests: fanout worker behavior (mock Redis), power-user skip, timeline reads, pagination

## 12. Notifications Context, Worker & Channels

- [ ] 12.1 Write plan file: `plans/12-notifications.md`
- [ ] 12.2 `Workers.NotificationDispatchWorker` — Oban job: insert notification row, increment `unread_notification_count` on user record, publish to `Phoenix.PubSub` topic `"user:{recipient_id}"`
- [ ] 12.3 `Core.Notifications.list_notifications/3` — cursor-paginated list for authenticated user
- [ ] 12.4 `Core.Notifications.mark_all_read/1` — bulk update read_at, return updated count
- [ ] 12.5 `Core.Notifications.unread_count/1` — read `unread_notification_count` column from user record
- [ ] 12.6 `ApiWeb.NotificationController` — list + mark-read endpoints
- [ ] 12.7 `ApiWeb.UserChannel` — authenticated channel `"user:{id}"`, pushes `notification` events from PubSub
- [ ] 12.8 Socket authentication — verify JWT from connect params
- [ ] 12.9 Tests: worker dispatch (Mox for PubSub or real PubSub in test), channel join auth, notification event push, mark-read

## 13. Billing Context & Stripe Integration

- [ ] 13.1 Write plan file: `plans/13-billing.md`
- [ ] 13.2 Define `Unbought.Stripe.Client` behaviour (create_checkout_session, construct_webhook_event)
- [ ] 13.3 `Core.Stripe.Client` — real Stripe API implementation (Req-based HTTP)
- [ ] 13.4 `Mox.defmock(MockStripe, for: Unbought.Stripe.Client)` in test support
- [ ] 13.5 `Core.Billing.create_checkout_session/1` — calls Stripe client, returns session URL
- [ ] 13.6 `Workers.StripeWebhookWorker` — Oban job keyed on Stripe event ID (idempotent); handles `checkout.session.completed`, `customer.subscription.updated` (record pending cancellation), `customer.subscription.deleted` (downgrade to free)
- [ ] 13.7 `Core.Billing.activate_plan/2` — update user plan to `paid`, store Stripe IDs
- [ ] 13.8 `Core.Billing.deactivate_plan/1` — update user plan to `free`
- [ ] 13.9 `ApiWeb.BillingController` — checkout POST, webhook POST (signature verify before enqueue)
- [ ] 13.10 Tests: all billing spec scenarios, Mox for Stripe client, idempotency via Oban

## 14. Integration & Coverage Sweep

- [ ] 14.1 Write plan file: `plans/14-integration.md`
- [ ] 14.2 Run full ExUnit suite; assert ≥90% line coverage via `mix test --cover`
- [ ] 14.3 Fix any coverage gaps identified
- [ ] 14.4 Add `@tag :integration` tests for Stripe webhook end-to-end (real Stripe test mode, local tunnel)
- [ ] 14.5 Add `@tag :integration` tests for Redis timeline operations (real Redis via docker-compose)
- [ ] 14.6 Verify all rate limit scenarios with real ETS + DB in integration suite
- [ ] 14.7 Document `plans/README.md` — list of all plan files and their implementation status

## 15. Health Endpoint

- [ ] 15.1 Write plan file: `plans/15-health.md`
- [ ] 15.2 `ApiWeb.HealthController` — `GET /api/v1/health`, returns `{"status": "ok"}` or 503 on DB failure
- [ ] 15.3 Tests: healthy response, DB-down 503 response

## 16. API Conventions & Middleware

- [ ] 16.1 Write plan file: `plans/16-api-conventions.md`
- [ ] 16.2 Error response formatter plug — wraps all error responses in standard `{"error": {"code", "message"}}` envelope
- [ ] 16.3 Pagination helpers — default limit 20, max limit 50, cursor encoding/decoding
- [ ] 16.4 XSS sanitization plug — strip HTML tags from all incoming text fields
- [ ] 16.5 Content-type validation plug — reject non-JSON request bodies with 415
- [ ] 16.6 Tests: error envelope format, pagination clamping, XSS stripping, content-type rejection
