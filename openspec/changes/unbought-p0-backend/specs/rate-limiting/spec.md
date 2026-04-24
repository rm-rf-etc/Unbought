## ADDED Requirements

### Requirement: Per-action daily rate limits
The system SHALL enforce per-user, per-action, per-calendar-day (UTC) limits based on the user's plan. Limits SHALL be read from a config table (`rate_limit_config`) cached in ETS. ETS counters are the hot path; the DB table `daily_action_counts` is the source of truth for persistence across restarts. A "calendar day" is defined as UTC midnight to UTC midnight.

#### Scenario: Free user hits post limit
- **WHEN** a free-tier user has posted 5 times today and attempts a 6th post
- **THEN** the system returns 429 with error code `RATE_LIMIT_EXCEEDED` and the upgrade prompt URL

#### Scenario: Paid user within post limit
- **WHEN** a paid-tier user has posted 49 times today and attempts a 50th post
- **THEN** the system allows the post

#### Scenario: Paid user hits post limit
- **WHEN** a paid-tier user has posted 50 times today and attempts a 51st post
- **THEN** the system returns 429 with error code `RATE_LIMIT_EXCEEDED`

### Requirement: Reply limits separate from post limits
The system SHALL track replies independently from posts. Reply limits are 20× the post limit for the user's plan (free: 100/day, paid: 1000/day).

#### Scenario: Free user within reply limit
- **WHEN** a free user has replied 99 times today and attempts a 100th reply
- **THEN** the system allows the reply

#### Scenario: Free user hits reply limit
- **WHEN** a free user has replied 100 times today and attempts a 101st reply
- **THEN** the system returns 429 with error code `RATE_LIMIT_EXCEEDED`

### Requirement: Likes and reposts are uncapped
The system SHALL NOT apply rate limits to like or repost actions for any plan.

#### Scenario: Uncapped likes
- **WHEN** an authenticated user (any plan) likes more than 1000 tweets in a day
- **THEN** the system allows each like without rate limit errors

### Requirement: Control knob configurability
Rate limits SHALL be stored in a `rate_limit_config` DB table with columns: action, plan, daily_limit. The system SHALL reload config into ETS with a TTL of 5 minutes, requiring no deploy to change limits.

#### Scenario: Limit change takes effect within TTL
- **WHEN** the `rate_limit_config` table is updated with a new limit
- **THEN** the new limit is enforced within 5 minutes on all instances

### Requirement: ETS cold-start hydration
On application start or ETS miss, the system SHALL hydrate today's counter for a user+action from `daily_action_counts` before enforcing the limit.

#### Scenario: Counter hydrated after restart
- **WHEN** a user posts after a server restart with no ETS state
- **THEN** the system reads today's count from DB, hydrates ETS, and enforces the correct limit

### Requirement: Upgrade prompt on limit hit
When a free-tier user hits a rate limit, the 429 response SHALL include a machine-readable `upgrade_url` pointing to the Stripe checkout endpoint.

#### Scenario: 429 includes upgrade URL
- **WHEN** a free user hits the post limit
- **THEN** the 429 response body includes `upgrade_url: "/api/v1/billing/checkout"`
