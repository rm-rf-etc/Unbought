## ADDED Requirements

### Requirement: Notification generation
The system SHALL generate a notification for the recipient when: another user likes their tweet, retweets their tweet, follows them, or mentions them via @username in a tweet or reply. Self-interactions SHALL NOT generate notifications.

#### Scenario: Like notification
- **WHEN** user A likes user B's tweet (A ≠ B)
- **THEN** a like notification is created for user B with actor_id=A and tweet_id

#### Scenario: Retweet notification
- **WHEN** user A retweets user B's tweet (A ≠ B)
- **THEN** a retweet notification is created for user B

#### Scenario: Follow notification
- **WHEN** user A follows user B
- **THEN** a follow notification is created for user B with actor_id=A

#### Scenario: Reply notification
- **WHEN** user A replies to user B's tweet (A ≠ B)
- **THEN** a reply notification is created for user B with actor_id=A and tweet_id

#### Scenario: Mention notification
- **WHEN** a tweet or reply text contains @username of user B
- **THEN** a mention notification is created for user B

#### Scenario: Multiple mentions in one tweet
- **WHEN** a tweet contains @usernameA and @usernameB referencing two distinct real users
- **THEN** one notification is created for each mentioned user

#### Scenario: Mention of non-existent user
- **WHEN** a tweet contains @nonexistent
- **THEN** no notification is created (non-existent username is ignored)

#### Scenario: No self-notification
- **WHEN** a user likes their own tweet
- **THEN** no notification is created

### Requirement: Retrieve notifications
The system SHALL return a cursor-paginated reverse-chronological list of notifications for the authenticated user. Each notification SHALL include: type, actor summary, tweet reference (if applicable), timestamp, and read status.

#### Scenario: Retrieve notification list
- **WHEN** an authenticated user sends GET /api/v1/notifications with optional cursor
- **THEN** the system returns a page of notifications ordered newest-first

### Requirement: Mark notifications read
The system SHALL allow an authenticated user to mark all notifications as read, resetting the unread count to zero.

#### Scenario: Mark all read
- **WHEN** an authenticated user sends POST /api/v1/notifications/read
- **THEN** all their unread notifications are marked read and unread count returns 0

### Requirement: Unread notification count
The system SHALL maintain a per-user unread notification count as a stored column (`unread_notification_count`) on the user record, incremented atomically on new notification creation and reset to 0 on mark-read.

#### Scenario: Unread count increments
- **WHEN** a new notification is created for user B
- **THEN** user B's `unread_notification_count` column increments by 1

### Requirement: Real-time notification delivery
The system SHALL push new notifications to authenticated clients over Phoenix Channels immediately upon creation, without polling.

#### Scenario: Real-time push via WebSocket
- **WHEN** user B has an active Phoenix Channel connection and a new notification is created
- **THEN** the system emits a notification event on the channel within 1 second

### Requirement: Notification dispatch worker
Notification dispatch SHALL run via `NotificationDispatchWorker` (Oban job), decoupled from the write path. The worker inserts the notification row and publishes to Phoenix.PubSub.

#### Scenario: Worker decouples dispatch from write
- **WHEN** a like is recorded
- **THEN** notification insert and PubSub publish happen in the Oban worker, not the HTTP request cycle
