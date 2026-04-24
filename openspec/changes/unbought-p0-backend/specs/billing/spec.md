## ADDED Requirements

### Requirement: Stripe checkout session creation
The system SHALL allow an authenticated user to initiate a Stripe checkout session for the $1/month paid plan. The session SHALL be pre-filled with the user's email and include a success/cancel redirect URL.

#### Scenario: Create checkout session
- **WHEN** an authenticated user sends POST /api/v1/billing/checkout
- **THEN** the system creates a Stripe checkout session and returns 200 with the session URL

#### Scenario: Already on paid plan
- **WHEN** a user on the paid plan attempts to create a checkout session
- **THEN** the system returns 409 with error code `ALREADY_SUBSCRIBED`

### Requirement: Stripe webhook handler
The system SHALL handle Stripe webhook events to activate and deactivate paid plans. Webhook signature SHALL be verified using the Stripe webhook secret. Duplicate event delivery SHALL be idempotent (Oban job key = Stripe event ID).

#### Scenario: Subscription activated
- **WHEN** Stripe sends a `customer.subscription.created` or `checkout.session.completed` event for a user
- **THEN** the system updates the user's plan to `paid` and records the Stripe customer/subscription IDs

#### Scenario: Subscription cancellation scheduled
- **WHEN** Stripe sends a `customer.subscription.updated` event with `cancel_at_period_end=true`
- **THEN** the system records the pending cancellation but keeps the user's plan as `paid` until the billing period ends

#### Scenario: Subscription expired (end of period)
- **WHEN** Stripe sends a `customer.subscription.deleted` event (end of billing period reached)
- **THEN** the system updates the user's plan to `free`

#### Scenario: Invalid webhook signature
- **WHEN** a POST arrives at /api/v1/billing/webhook with an invalid Stripe signature
- **THEN** the system returns 400 and logs the rejection (no processing)

#### Scenario: Duplicate event is idempotent
- **WHEN** the same Stripe event ID is received twice
- **THEN** the system processes it once; the second delivery is a no-op

### Requirement: Plan state on user record
The system SHALL store plan state (`free` | `paid`) on the user record. Plan transitions SHALL be atomic — no partial states.

#### Scenario: Plan field present on user
- **WHEN** any endpoint returns a user's own profile (GET /api/v1/users/me)
- **THEN** the response includes the current `plan` field

#### Scenario: Plan defaults to free on registration
- **WHEN** a new user registers
- **THEN** their plan is `free`
