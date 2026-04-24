---
name: opsx-refine
description: >
  Automated proposal refinement via Archon DAG workflow. Reviews an OpenSpec change's artifacts
  (proposal, design, tasks, specs) for consistency, completeness, and oversights. Classifies
  issues as simple/sophisticated/vague. Handles each tier with appropriate AI effort. Presents
  summary for user approval before applying fixes. Requires Archon CLI installed separately.
---

# OpenSpec Proposal Refinement

Automated review and refinement of an OpenSpec change proposal.

**Requires**: Archon CLI (`archon` or `bun` + Archon source) installed and available on PATH.

**Input**: Optionally specify a change name. If omitted, auto-detected from `openspec list --json`.

---

## What This Does

1. Loads all change artifacts (proposal, design, tasks, specs)
2. AI reviews for cross-artifact consistency, completeness, oversights
3. Classifies each issue as **simple**, **sophisticated**, or **vague**
4. Handles each tier in parallel:
   - **Simple**: Bash node prescribes terse fixes (no AI cost)
   - **Sophisticated**: GLM-5.1 (Z.ai Coding Plan) deep reasoning prescribes solutions
   - **Vague**: GLM-5.1 (Z.ai Coding Plan) analyzes and clarifies unclear problems
5. Assembles human-readable summary
6. User approval gate — review and approve/reject
7. Applies approved fixes to artifact files

---

## Steps

1. **Detect the change name**

   If argument provided, use it. Otherwise:
   - Run `openspec list --json`
   - Auto-select if only one active change
   - Ask user if ambiguous

2. **Invoke the Archon workflow**

   ```bash
   archon workflow run opsx-refine "<change-name>"
   ```

   If `archon` binary is not available but `bun` is:
   ```bash
   bun run --cwd <archon-source-path> cli workflow run opsx-refine "<change-name>"
   ```

3. **The workflow runs the full pipeline autonomously**

   The DAG workflow handles:
   - Loading artifacts (bash, deterministic)
   - AI review with structured JSON output
   - Classification into 3 tiers (bash, deterministic)
   - Parallel tier-specific handling (AI nodes)
   - Summary assembly (bash, deterministic)
   - **Approval gate**: pauses for your input
   - Applying approved fixes (AI node)

4. **At the approval gate**, review the summary:

   - Simple fixes: tersely prescribed, no user input needed
   - Sophisticated fixes: full reasoning and prescription provided
   - Vague items: research results and clarified questions — you decide direction

   Approve to apply all fixes, or provide feedback to modify the plan.

5. **After workflow completes**, report what changed.

---

## Provider/Model Configuration

Each AI node uses a different provider/model. Configure in `.archon/config.yaml`:

```yaml
assistants:
  opencode:
    model: zai-coding-plan/glm-5.1
    hostname: 127.0.0.1
    port: 3000
    autoStartServer: false
  pi:
    model: openrouter/moonshotai/kimi-k2.6
```

Per-node overrides in `~/.archon/workflows/opsx-refine.yaml`:
- `refine` node: `provider: pi`, `model: openrouter/moonshotai/kimi-k2.6` (Kimi K2.6 via OpenRouter)
- `sophisticated-plan` node: `provider: opencode`, `model: zai-coding-plan/glm-5.1` (GLM-5.1 via Z.ai Coding Plan)
- `vague-research` node: `provider: opencode`, `model: zai-coding-plan/glm-5.1` (GLM-5.1 via Z.ai Coding Plan)
- `apply-fixes` node: `provider: pi`, `model: openrouter/deepseek/deepseek-v4-flash` (DeepSeek V4 Flash via OpenRouter)

Requires `OPENROUTER_API_KEY` in `~/.archon/.env` for Pi/OpenRouter models.

---

## Guardrails

- Only modifies artifact files in the change directory (never source code)
- Nothing is written until you approve at the gate
- Rejection triggers up to 3 revision rounds with your feedback
- Each fix is scoped to a single artifact section
- If the workflow fails, re-run with `archon workflow run opsx-refine "<change-name>"` — completed nodes are skipped on resume

---

## Troubleshooting

- **"archon not found"**: Install Archon CLI or ensure `bun` is on PATH
- **"No workflow found"**: Run `opsx-archon-refine install --target-repo .` to copy the workflow to `~/.archon/workflows/`
- **"No change found"**: Run `/opsx-propose` first to create a change with artifacts
