# OpsxRefine DAG Workflow Design

## Pipeline

```
load-artifacts (bash)
  → refine (prompt, AI, structured JSON)
    → classify (bash, splits into 3 files)
      → simple-fixes (bash, when: simple>0)
      → sophisticated-plan (prompt, AI, model=opus, when: sophisticated>0)
      → vague-research (prompt, AI, provider=codex+webSearch, when: vague>0)
        → assemble-summary (bash, merges all branches)
          → user-approval (approval gate, capture_response=true)
            → apply-fixes (prompt, AI)
```

## Node Types

| Node | Type | AI? | Purpose |
|------|------|-----|---------|
| load-artifacts | bash | no | Read all change files into single output |
| refine | prompt | yes | Review artifacts, output structured JSON issues |
| classify | bash | no | Parse JSON, split into simple/sophisticated/vague files |
| simple-fixes | bash | no | Format terse prescriptions (no AI cost) |
| sophisticated-plan | prompt | yes (opus) | Deep reasoning, prescribe solutions |
| vague-research | prompt | yes (codex) | Web search to clarify unclear problems |
| assemble-summary | bash | no | Merge all branch outputs into report |
| user-approval | approval | no | Human gate — approve/reject/feedback |
| apply-fixes | prompt | yes | Write approved changes to artifact files |

## Conditional Execution

- `simple-fixes`: only when `$classify.output.simple_count > '0'`
- `sophisticated-plan`: only when `$classify.output.sophisticated_count > '0'`
- `vague-research`: only when `$classify.output.vague_count > '0'`
- `assemble-summary`: `trigger_rule: none_failed_min_one_success` (waits for whichever branches ran)

## Category Definitions

- **Simple**: Obvious fix, one-liner prescription (missing field, typo, naming inconsistency)
- **Sophisticated**: Requires tradeoff analysis, architectural decision, multiple valid approaches
- **Vague**: Problem unclear, needs external research or domain knowledge not in the proposal

## Cost Profile

- Minimum cost (no issues found): 1 AI call (refine node)
- Typical cost: 2-3 AI calls (refine + 1-2 tier branches + apply)
- Maximum cost: 4 AI calls (refine + all 3 tiers + apply)
- Bash nodes are free (no AI inference)
