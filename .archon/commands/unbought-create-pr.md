You are working on the Unbought P0 backend — an Elixir/Phoenix umbrella app.

Context: Implementation is committed. Tests pass.

Your task: Push the branch and create a pull request.

Steps:
1. Push the current branch: `github-push` (use the github-push wrapper, never git push directly).
2. Create a PR using `gh pr create`:
   - Title: `feat: <capability> — implement <capability>`
   - Body should include:
     - Summary of what was implemented
     - Link to the spec file at `openspec/changes/unbought-p0-backend/specs/<capability>/spec.md`
     - Test coverage summary (from `mix test --cover` output)
     - Checklist of scenarios from the spec
   - Base branch: `main`
3. Output the PR URL.

The PR will be reviewed by CodeRabbit and any configured GitHub review agents. Do NOT merge the PR.
