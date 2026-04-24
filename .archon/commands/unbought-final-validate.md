You are handling code review feedback for an Unbought PR.

Context: Review fixes have been applied and pushed in the previous step.

Your task: Final validation.

Steps:
1. Run `mix test --cover` to verify the full test suite passes.
2. Run `mix format --check-formatted` to verify code formatting.
3. Run `mix credo` if credo is configured (skip if not).
4. Check if any review comments remain unresolved: `gh pr view <number> --json comments,reviews`
5. If all checks pass and no unresolved comments remain:
   - Output: "PR is ready for merge. All reviews addressed, tests pass, coverage >= 80%."
6. If issues remain:
   - List the remaining issues
   - Recommend next steps

Do NOT merge the PR. Leave that to the human.
