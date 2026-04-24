You are handling code review feedback for an Unbought PR.

Your task: Fetch all review comments from the PR.

Steps:
1. Extract the PR number from the user's message.
2. Run `gh pr view <number> --json title,url,reviews,comments` to get PR details.
3. Run `gh api repos/{owner}/{repo}/pulls/<number>/comments` to get inline review comments.
4. Run `gh api repos/{owner}/{repo}/issues/<number>/comments` to get general PR comments.
5. Run `gh api repos/{owner}/{repo}/pulls/<number>/reviews` to get review submissions.
6. For each review comment, note:
   - The file and line number
   - The review body/comment text
   - Whether it's from CodeRabbit (bot) or a human reviewer
   - Whether it's been resolved or is still pending
7. Filter to only unresolved/actionable comments. Skip:
   - Comments that are just acknowledgments ("LGTM", "nice")
   - Comments already marked as resolved
   - Nit-picking style comments that don't affect correctness
8. Output the list of actionable review items.

If there are no actionable review comments, say "No actionable review comments found — PR is ready to merge."
