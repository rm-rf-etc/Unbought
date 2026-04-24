## ADDED Requirements

### Requirement: Like a tweet
The system SHALL allow any authenticated user (free or paid) to like any non-deleted tweet. Likes are uncapped. Duplicate likes SHALL be idempotent.

#### Scenario: Successful like
- **WHEN** an authenticated user sends POST /api/v1/tweets/:id/like
- **THEN** the system records the like, increments like count atomically, enqueues notification job, and returns 200

#### Scenario: Duplicate like
- **WHEN** a user likes a tweet they already liked
- **THEN** the system returns 200 with no change to count (idempotent)

#### Scenario: Like a deleted or non-existent tweet
- **WHEN** a user attempts to like a tweet that is deleted or does not exist
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

### Requirement: Unlike a tweet
The system SHALL allow an authenticated user to remove their like. Unliking a non-liked tweet SHALL be idempotent.

#### Scenario: Successful unlike
- **WHEN** an authenticated user sends DELETE /api/v1/tweets/:id/like
- **THEN** the system removes the like, decrements count atomically, and returns 200

#### Scenario: Unlike non-liked tweet
- **WHEN** a user unlikes a tweet they haven't liked
- **THEN** the system returns 200 (idempotent)

#### Scenario: Unlike a deleted or non-existent tweet
- **WHEN** a user attempts to unlike a tweet that is deleted or does not exist
- **THEN** the system returns 404 with error code `TWEET_NOT_FOUND`

### Requirement: Viewer like state
The system SHALL include `liked_by_viewer` boolean on tweet objects returned to authenticated clients.

#### Scenario: Liked tweet shows true
- **WHEN** an authenticated user fetches a tweet they have liked
- **THEN** the response includes `liked_by_viewer: true`

#### Scenario: Unliked tweet shows false
- **WHEN** an authenticated user fetches a tweet they have not liked
- **THEN** the response includes `liked_by_viewer: false`

### Requirement: Liked-by list
The system SHALL return a cursor-paginated list of users who liked a tweet, ordered by most recent like first. Accessible without authentication.

#### Scenario: Retrieve likers
- **WHEN** any client sends GET /api/v1/tweets/:id/likes with optional cursor and limit
- **THEN** the system returns a page of user summaries and a next_cursor
