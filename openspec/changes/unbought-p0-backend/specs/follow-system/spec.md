## ADDED Requirements

### Requirement: Follow a user
The system SHALL allow an authenticated user to follow another user. Following oneself SHALL be rejected. Following a non-existent user SHALL return 404. Duplicate follows SHALL be idempotent. Follower and following counts SHALL update atomically with the follow record in a single database transaction.

#### Scenario: Successful follow
- **WHEN** an authenticated user sends POST /api/v1/users/:username/follow
- **THEN** the system creates the follow, increments both users' counts atomically, and returns 200

#### Scenario: Follow self
- **WHEN** a user attempts to follow their own username
- **THEN** the system returns 422 with error code `CANNOT_FOLLOW_SELF`

#### Scenario: Follow non-existent user
- **WHEN** a user attempts to follow a username that does not exist
- **THEN** the system returns 404 with error code `USER_NOT_FOUND`

#### Scenario: Duplicate follow
- **WHEN** a user follows someone they already follow
- **THEN** the system returns 200 with no change to counts (idempotent)

### Requirement: Unfollow a user
The system SHALL allow an authenticated user to unfollow a user. Unfollowing someone not followed SHALL be idempotent. Counts SHALL update atomically.

#### Scenario: Successful unfollow
- **WHEN** an authenticated user sends POST /api/v1/users/:username/unfollow
- **THEN** the system removes the follow, decrements counts atomically, and returns 200

#### Scenario: Unfollow non-followed user
- **WHEN** a user unfollows someone they don't follow
- **THEN** the system returns 200 (idempotent)

### Requirement: Follower list
The system SHALL return a cursor-paginated list of users who follow a given user, ordered by most recent follow first. Each user summary SHALL include mutual-follow flags for authenticated viewers. Access is governed by the `followers_visible` privacy setting per the user-profiles spec.

#### Scenario: Retrieve followers (authorized)
- **WHEN** a client sends GET /api/v1/users/:username/followers with optional cursor and limit, and the viewer is authorized (user has `followers_visible=true`, or viewer is the user, or viewer follows the user)
- **THEN** the system returns a page of follower summaries and a next_cursor

#### Scenario: Retrieve followers (unauthorized)
- **WHEN** a client requests the follower list of a user with `followers_visible=false` and the viewer is not the user or a follower
- **THEN** the system returns 403 with error code `FOLLOWERS_PRIVATE`

### Requirement: Following list
The system SHALL return a cursor-paginated list of users a given user follows, ordered by most recent follow first. Access is governed by the same `followers_visible` privacy setting.

#### Scenario: Retrieve following (authorized)
- **WHEN** a client sends GET /api/v1/users/:username/following with optional cursor and limit, and the viewer is authorized
- **THEN** the system returns a page of following user summaries and a next_cursor

#### Scenario: Retrieve following (unauthorized)
- **WHEN** a client requests the following list of a user with `followers_visible=false` and the viewer is not authorized
- **THEN** the system returns 403 with error code `FOLLOWERS_PRIVATE`
