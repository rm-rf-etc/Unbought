## ADDED Requirements

### Requirement: Compose a tweet
The system SHALL allow an authenticated user to post a tweet with text (1–280 characters). No media in P0. The system SHALL parse @mentions and #hashtags from text for downstream notification and indexing use (hashtag indexing deferred to post-P0; mention parsing required for notification dispatch). Compose is subject to the post rate limit per the rate-limiting spec.

#### Scenario: Successful tweet
- **WHEN** an authenticated user sends POST /api/v1/tweets with valid text
- **THEN** the system creates the tweet, enqueues TimelineFanoutWorker in the same transaction, and returns 201 with the tweet object

#### Scenario: Text too long
- **WHEN** a user submits text longer than 280 characters
- **THEN** the system returns 422 with error code `TWEET_TOO_LONG`

#### Scenario: Empty text
- **WHEN** a user submits empty or whitespace-only text
- **THEN** the system returns 422 with error code `TWEET_EMPTY`

#### Scenario: Rate limit exceeded
- **WHEN** a user has exceeded their daily post limit per the rate-limiting spec
- **THEN** the system returns 429 with error code `RATE_LIMIT_EXCEEDED`

### Requirement: Reply to a tweet
The system SHALL allow an authenticated user to reply to any tweet. A reply is a tweet with `reply_to_id` set. Replies count against the reply rate limit (not the post limit). The system SHALL reject replies to deleted or non-existent tweets.

#### Scenario: Successful reply
- **WHEN** an authenticated user sends POST /api/v1/tweets with valid text and a valid reply_to_id
- **THEN** the system creates the reply linked to the parent, enqueues fanout and mention notification jobs, and returns 201

#### Scenario: Reply rate limit exceeded
- **WHEN** a user has exceeded their daily reply limit per the rate-limiting spec
- **THEN** the system returns 429 with error code `RATE_LIMIT_EXCEEDED`

#### Scenario: Reply to deleted tweet
- **WHEN** a user attempts to reply to a tweet with deleted_at set
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

#### Scenario: Reply to non-existent tweet
- **WHEN** a user attempts to reply with a reply_to_id that does not exist
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

### Requirement: Delete own tweet
The system SHALL allow a tweet's author to soft-delete their tweet (sets deleted_at). Other users SHALL be rejected. Deleted tweets SHALL return 404 on direct fetch.

#### Scenario: Successful deletion
- **WHEN** the tweet's author sends DELETE /api/v1/tweets/:id
- **THEN** the system sets deleted_at, returns 204

#### Scenario: Delete another user's tweet
- **WHEN** a non-author sends DELETE /api/v1/tweets/:id
- **THEN** the system returns 403 with error code `FORBIDDEN`

### Requirement: View a tweet
The system SHALL return a single non-deleted tweet by ID. Response SHALL include author summary, text, timestamps, like count, retweet count, reply count, reply_to_id, and liked_by_viewer for authenticated clients. Retweet records in tweet responses SHALL include `retweet_of_id` referencing the original tweet ID; the client fetches the original tweet separately if needed.

#### Scenario: View existing tweet
- **WHEN** any client sends GET /api/v1/tweets/:id
- **THEN** the system returns 200 with the full tweet object

#### Scenario: View deleted tweet
- **WHEN** any client requests a tweet with deleted_at set
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

### Requirement: Retweet
The system SHALL allow an authenticated user to retweet another user's tweet. Retweeting own tweet SHALL be rejected. Duplicate retweets SHALL be rejected.

#### Scenario: Successful retweet
- **WHEN** an authenticated user sends POST /api/v1/tweets/:id/retweet
- **THEN** the system creates the retweet record, increments retweet count, enqueues notification job, and returns 201

#### Scenario: Retweet own tweet
- **WHEN** a user attempts to retweet their own tweet
- **THEN** the system returns 422 with error code `CANNOT_RETWEET_OWN`

#### Scenario: Duplicate retweet
- **WHEN** a user retweets a tweet they already retweeted
- **THEN** the system returns 409 with error code `ALREADY_RETWEETED`

#### Scenario: Retweet a deleted tweet
- **WHEN** a user attempts to retweet a tweet with deleted_at set
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

### Requirement: Undo retweet
The system SHALL allow an authenticated user to remove their retweet, decrementing the count. If no retweet exists, the system SHALL return 200 with a message indicating no retweet was found.

#### Scenario: Successful undo retweet
- **WHEN** an authenticated user sends DELETE /api/v1/tweets/:id/retweet and a retweet exists
- **THEN** the system removes the retweet record, decrements count, and returns 200 with message `"retweet_removed"`

#### Scenario: Undo retweet with no existing retweet
- **WHEN** an authenticated user sends DELETE /api/v1/tweets/:id/retweet and no retweet exists
- **THEN** the system returns 200 with message `"no_retweet_found"`
