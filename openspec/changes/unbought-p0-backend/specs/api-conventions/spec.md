## ADDED Requirements

### Requirement: Standard error envelope
All error responses SHALL use a consistent JSON structure with `error` object containing `code` (machine-readable string) and `message` (human-readable string). The HTTP status code SHALL match the error semantics.

#### Scenario: Error response format
- **WHEN** any API request results in an error
- **THEN** the response body is `{"error": {"code": "ERROR_CODE", "message": "Descriptive message"}}` with the appropriate HTTP status code

#### Scenario: Multiple validation errors
- **WHEN** a request fails multiple validations simultaneously
- **THEN** the response includes all applicable error codes in a `details` array: `{"error": {"code": "VALIDATION_ERROR", "message": "...", "details": [{"code": "TWEET_EMPTY"}, {"code": "TWEET_TOO_LONG"}]}}`

### Requirement: Standard pagination envelope
All paginated list endpoints SHALL return a consistent JSON structure with `data` (array of items) and `next_cursor` (opaque string or null when exhausted). Requests accept optional `cursor` and `limit` query parameters. Default page size is 20. Maximum page size is 50. Requests with `limit` exceeding 50 SHALL be clamped to 50.

#### Scenario: Paginated response format
- **WHEN** a client requests a paginated endpoint
- **THEN** the response body is `{"data": [...], "next_cursor": "opaque_string"}`

#### Scenario: Last page indicator
- **WHEN** a paginated request returns the final page of results
- **THEN** `next_cursor` is `null`

#### Scenario: Cursor parameter
- **WHEN** a client passes a `next_cursor` value as the `cursor` query parameter
- **THEN** the system returns the next page of results without overlap with the previous page

#### Scenario: Default page size
- **WHEN** a client requests a paginated endpoint without specifying `limit`
- **THEN** the system returns up to 20 items

#### Scenario: Limit exceeds maximum
- **WHEN** a client requests a paginated endpoint with `limit` greater than 50
- **THEN** the system returns up to 50 items (clamped)

### Requirement: Request and response content type
All API endpoints SHALL accept `application/json` request bodies and return `application/json` response bodies. Requests with incorrect content types SHALL be rejected.

#### Scenario: Valid content type
- **WHEN** a client sends a request with `Content-Type: application/json`
- **THEN** the system processes the request normally

#### Scenario: Invalid content type
- **WHEN** a client sends a request body with a non-JSON content type
- **THEN** the system returns 415 with error code `UNSUPPORTED_MEDIA_TYPE`
