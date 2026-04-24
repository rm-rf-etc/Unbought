You are working on the Unbought P0 backend — an Elixir/Phoenix umbrella app.

Your task: Read the spec file for the given capability.

Steps:
1. Read the user's message to determine the capability name (e.g., "user-auth", "tweets", "likes").
2. Read the spec file at `openspec/changes/unbought-p0-backend/specs/<capability>/spec.md`.
3. If the file does not exist, list all available spec directories under `openspec/changes/unbought-p0-backend/specs/` and ask the user to clarify.
4. Read the corresponding tasks from `openspec/changes/unbought-p0-backend/tasks.md` — find the section(s) that match the capability.
5. Read the design decisions from `openspec/changes/unbought-p0-backend/design.md` for relevant context.
6. Output a summary of:
   - The capability name
   - All requirements and their scenarios (WHEN/THEN)
   - Which task group numbers apply
   - Any dependencies on prior task groups

Do NOT write any code. Just read and summarize the spec.
