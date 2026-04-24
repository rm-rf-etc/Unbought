## ADDED Requirements

### Requirement: Home timeline
The system SHALL return an authenticated user's home timeline: reverse-chronological tweets and retweets from followed users (including the viewer's own). Timeline is served from Redis sorted sets populated by TimelineFanoutWorker. For followed users with >5000 followers (power users), tweets are merged from DB at read time. All timelines are cursor-paginated. If Redis is unavailable, the system SHALL fall back to a DB query to serve the timeline without error. Retweets in timelines SHALL include `retweet_of_id` referencing the original tweet ID; the client fetches the original tweet separately if needed. Deleted tweets SHALL be removed from Redis sorted sets on delete.

#### Scenario: Retrieve home timeline
- **WHEN** an authenticated user sends GET /api/v1/timelines/home with optional cursor and limit (max 50)
- **THEN** the system returns tweets ordered newest-first with a next_cursor

#### Scenario: Empty home timeline
- **WHEN** an authenticated user follows no one and has posted nothing
- **THEN** the system returns 200 with an empty list

#### Scenario: New tweet appears in timeline
- **WHEN** a followed user posts a tweet
- **THEN** the tweet appears in the viewer's home timeline within 5 seconds (fanout worker completes)

#### Scenario: Redis unavailable fallback
- **WHEN** Redis is down and an authenticated user requests their home timeline
- **THEN** the system queries the DB directly and returns results without error (degraded performance, correct data)

#### Scenario: Deleted tweet removed from timeline
- **WHEN** a tweet is soft-deleted
- **THEN** the TimelineFanoutWorker removes the tweet ID from all follower Redis sorted sets

### Requirement: User timeline
The system SHALL return a reverse-chronological feed of tweets and retweets by a specific user, accessible without authentication.

#### Scenario: Retrieve user timeline
- **WHEN** any client sends GET /api/v1/users/:username/tweets with optional cursor
- **THEN** the system returns that user's tweets and retweets ordered newest-first

#### Scenario: User with no tweets
- **WHEN** a client fetches the timeline of a user who has never posted
- **THEN** the system returns 200 with an empty list

### Requirement: Explore feed
The system SHALL return a public reverse-chronological feed of all non-deleted tweets, accessible without authentication, paginated via cursor.

#### Scenario: Retrieve explore feed
- **WHEN** any client sends GET /api/v1/timelines/explore with optional cursor
- **THEN** the system returns a paginated list of recent tweets ordered newest-first

### Requirement: Cursor pagination
All timeline endpoints SHALL use opaque cursor-based pagination. Each response includes `next_cursor` (null when exhausted). Passing `next_cursor` as `cursor` returns the next page without gaps or duplicates.

#### Scenario: Cursor paginates correctly
- **WHEN** a client passes the next_cursor from page N as cursor on the next request
- **THEN** the system returns the next page of results without overlap

### Requirement: Timeline fanout worker
The system SHALL process tweet creation via `TimelineFanoutWorker` (Oban job). For the tweet's author: push tweet ID to each follower's Redis sorted set (score = Unix timestamp). Skip fanout for followers-of-power-users (>5000 followers); those are handled at read time.

#### Scenario: Fanout writes to follower sorted sets
- **WHEN** TimelineFanoutWorker processes a tweet from a non-power user
- **THEN** the tweet ID is written to each follower's Redis sorted set with correct score

#### Scenario: Power-user tweet skips fan-out
- **WHEN** TimelineFanoutWorker processes a tweet from a user with >5000 followers
- **THEN** no Redis writes occur; tweet is retrieved from DB at read time
