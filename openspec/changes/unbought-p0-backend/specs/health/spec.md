## ADDED Requirements

### Requirement: Health check endpoint
The system SHALL provide a health check endpoint that returns the service status. This endpoint SHALL be accessible without authentication and used by load balancers and monitoring systems.

#### Scenario: Service healthy
- **WHEN** any client sends GET /api/v1/health
- **THEN** the system returns 200 with `{"status": "ok"}`

#### Scenario: Database unreachable
- **WHEN** the database connection is unavailable and a client sends GET /api/v1/health
- **THEN** the system returns 503 with `{"status": "unhealthy", "error": "database_unavailable"}`
