## ADDED Requirements

### Requirement: View public profile
The system SHALL return a user's public profile — username, display name, bio, location, website, join date, tweet count, follower count, following count — to any client without authentication.

#### Scenario: View existing profile
- **WHEN** any client sends GET /api/v1/users/:username
- **THEN** the system returns 200 with the user's public profile fields

#### Scenario: View non-existent user
- **WHEN** any client requests a username that does not exist
- **THEN** the system returns 404 with error code `USER_NOT_FOUND`

### Requirement: Edit own profile
The system SHALL allow an authenticated user to update display name (max 50 chars), bio (max 160 chars), location (max 30 chars), and website URL (max 100 chars, must start with `http://` or `https://`). Omitted fields SHALL remain unchanged. All text fields SHALL be sanitized at the API level to prevent XSS (strip HTML tags, escape special characters).

#### Scenario: Successful profile update
- **WHEN** an authenticated user sends PATCH /api/v1/users/me with one or more valid fields
- **THEN** the system updates only the provided fields and returns 200 with the updated profile

#### Scenario: Bio too long
- **WHEN** a user submits a bio exceeding 160 characters
- **THEN** the system returns 422 with error code `BIO_TOO_LONG`

#### Scenario: Display name too long
- **WHEN** a user submits a display name exceeding 50 characters
- **THEN** the system returns 422 with error code `DISPLAY_NAME_TOO_LONG`

#### Scenario: Location too long
- **WHEN** a user submits a location exceeding 30 characters
- **THEN** the system returns 422 with error code `LOCATION_TOO_LONG`

#### Scenario: Website URL invalid
- **WHEN** a user submits a website URL that does not start with `http://` or `https://`
- **THEN** the system returns 422 with error code `WEBSITE_INVALID`

#### Scenario: Website URL too long
- **WHEN** a user submits a website URL exceeding 100 characters
- **THEN** the system returns 422 with error code `WEBSITE_TOO_LONG`

#### Scenario: XSS in bio is sanitized
- **WHEN** a user submits a bio containing HTML tags like `<script>alert(1)</script>`
- **THEN** the system strips the tags, stores sanitized text, and returns 200

### Requirement: View own profile
The system SHALL allow an authenticated user to retrieve their own full profile, including the `plan` field and email address, via GET /api/v1/users/me.

#### Scenario: Authenticated own profile
- **WHEN** an authenticated user sends GET /api/v1/users/me
- **THEN** the system returns 200 with the user's full profile including email and plan

### Requirement: Authenticated viewer context
When an authenticated user views any profile, the system SHALL include relationship context: whether the viewer follows the profile user and whether the profile user follows the viewer.

#### Scenario: Authenticated view includes relationship flags
- **WHEN** an authenticated user sends GET /api/v1/users/:username
- **THEN** the response includes `is_following` (viewer→user) and `follows_you` (user→viewer) booleans

### Requirement: Follower list privacy
Each user SHALL have a `followers_visible` setting (boolean, default `false`). When `false`, only the user themselves and their followers can view their follower and following lists. When `true`, any client (including unauthenticated) can view the lists.

#### Scenario: Public follower list
- **WHEN** a user has `followers_visible` set to `true` and any client requests GET /api/v1/users/:username/followers
- **THEN** the system returns the follower list

#### Scenario: Private follower list — unauthorized viewer
- **WHEN** a user has `followers_visible` set to `false` and an unauthenticated or non-follower client requests their follower list
- **THEN** the system returns 403 with error code `FOLLOWERS_PRIVATE`

#### Scenario: Private follower list — self
- **WHEN** a user views their own follower or following list
- **THEN** the system returns the list regardless of `followers_visible` setting

#### Scenario: Update privacy setting
- **WHEN** an authenticated user sends PATCH /api/v1/users/me with `followers_visible` field
- **THEN** the system updates the setting and returns 200
