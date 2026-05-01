## ADDED Requirements

### Requirement: User registration
The system SHALL allow a new user to register with a unique username, unique email, and password. Username: 1–15 characters, alphanumeric and underscores only. Email: max 254 characters, must match standard email format (per RFC 5321). Email SHALL be normalized to lowercase before validation and storage. Password: 8–128 characters. Password SHALL be hashed with Bcrypt (cost ≥12). On success the system SHALL return a JWT access token and set an httpOnly refresh token cookie.

#### Scenario: Successful registration
- **WHEN** a client sends POST /api/v1/auth/register with valid username, email, and password
- **THEN** the system creates the user, returns 201 with access token, and sets refresh cookie

#### Scenario: Duplicate email
- **WHEN** a client registers with an email already in use
- **THEN** the system returns 409 with error code `EMAIL_TAKEN`

#### Scenario: Duplicate username
- **WHEN** a client registers with a username already in use
- **THEN** the system returns 409 with error code `USERNAME_TAKEN`

#### Scenario: Password too short
- **WHEN** a client registers with a password shorter than 8 characters
- **THEN** the system returns 422 with error code `PASSWORD_TOO_SHORT`

#### Scenario: Username too long
- **WHEN** a client registers with a username longer than 15 characters
- **THEN** the system returns 422 with error code `USERNAME_TOO_LONG`

#### Scenario: Username invalid characters
- **WHEN** a client registers with a username containing characters other than alphanumeric and underscores
- **THEN** the system returns 422 with error code `USERNAME_INVALID_CHARS`

#### Scenario: Email too long
- **WHEN** a client registers with an email longer than 254 characters
- **THEN** the system returns 422 with error code `EMAIL_TOO_LONG`

#### Scenario: Email malformed
- **WHEN** a client registers with an email that does not match standard format
- **THEN** the system returns 422 with error code `EMAIL_INVALID`

### Requirement: User login
The system SHALL authenticate users via email and password, issuing a new access token (15-minute TTL) and rotating the httpOnly refresh token cookie (30-day TTL) on success.

#### Scenario: Successful login
- **WHEN** a client sends POST /api/v1/auth/login with correct email and password
- **THEN** the system returns 200 with a new access token and sets a new refresh cookie

#### Scenario: Wrong credentials
- **WHEN** a client sends incorrect email or password
- **THEN** the system returns 401 with error code `INVALID_CREDENTIALS` (no email enumeration)

### Requirement: Token refresh
The system SHALL issue a new access token and rotate the refresh token when a valid refresh cookie is presented. The previous refresh token SHALL be invalidated.

#### Scenario: Valid refresh token
- **WHEN** a client sends POST /api/v1/auth/refresh with a valid refresh cookie
- **THEN** the system returns 200 with a new access token and a rotated refresh cookie

#### Scenario: Invalid or expired refresh token
- **WHEN** a client presents an expired or tampered refresh token
- **THEN** the system returns 401 with error code `INVALID_REFRESH_TOKEN`

### Requirement: Logout
The system SHALL revoke the refresh token and clear the httpOnly cookie on logout.

#### Scenario: Successful logout
- **WHEN** an authenticated client sends POST /api/v1/auth/logout
- **THEN** the system revokes the refresh token, clears the cookie, and returns 204

### Requirement: Password change
The system SHALL allow an authenticated user to change their password by providing their current password and a valid new password. All existing refresh tokens for the user SHALL be revoked.

#### Scenario: Successful password change
- **WHEN** an authenticated user sends POST /api/v1/auth/password with correct current password and valid new password
- **THEN** the system updates the password hash, revokes all refresh tokens, and returns 200

#### Scenario: Wrong current password
- **WHEN** an authenticated user sends incorrect current password
- **THEN** the system returns 403 with error code `WRONG_PASSWORD`
