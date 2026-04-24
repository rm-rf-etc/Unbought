You are working on the Unbought P0 backend — an Elixir/Phoenix umbrella app.

Context: Failing tests have been committed. The spec, plan, and test code are in the conversation history.

Your task: Write the implementation code to make all failing tests pass. This is the TDD "Green" phase.

Rules:
1. Read the failing tests to understand exactly what they expect.
2. Implement the minimum code needed to pass each test:
   - Ecto schemas and changesets in `apps/core/lib/core/`
   - Context modules (domain logic) in `apps/core/lib/core/`
   - Phoenix controllers in `apps/api/lib/api_web/`
   - Oban workers in `apps/workers/lib/workers/`
   - Routes in the appropriate router file
   - Migrations in `apps/core/priv/repo/migrations/`
3. Follow the design decisions from `openspec/changes/unbought-p0-backend/design.md`:
   - Ecto.Multi for atomic operations
   - Guardian for JWT
   - ETS for rate limiting
   - Oban for background jobs
   - Mox behaviours for all external boundaries
4. Do NOT modify test files — fix only implementation code.
5. If the umbrella app structure doesn't exist yet (phase 1), create it:
   - `mix new unbought --umbrella`
   - Set up `apps/core`, `apps/api`, `apps/workers`
   - Add all deps to mix.exs
   - Configure Ecto, Phoenix endpoint, Oban
   - Add docker-compose.yml for PostgreSQL and Redis

After writing implementation code, run `mix test` to verify tests are passing. Fix any compilation or runtime errors.
