You are working on the Unbought P0 backend — an Elixir/Phoenix umbrella app.

Context: A plan file has been created in the previous step. The spec and plan are in the conversation history.

Your task: Write FAILING TESTS based on the spec scenarios. This is the TDD "Red" phase.

Rules:
1. Read the plan file to find the test cases enumerated there.
2. Write test files in the appropriate `apps/*/test/` directories following ExUnit conventions.
3. Every test must fail at this stage — they test behavior that doesn't exist yet.
4. Use Mox for all external boundaries (Stripe, Redis). Define behaviours and mocks as needed.
5. Use ExMachina factories where applicable (they may not exist yet — define minimal ones if needed).
6. Test structure:
   - Context unit tests go in `apps/core/test/`
   - Controller tests go in `apps/api/test/`
   - Worker tests go in `apps/workers/test/`
7. Each test should map to a specific WHEN/THEN scenario from the spec.
8. If the umbrella app doesn't exist yet (phase 1), create the minimal test support files first (test_helper.exs, test_support/data_case.ex, etc.)

Do NOT write any implementation code. Only test files. Every test should compile but fail.
