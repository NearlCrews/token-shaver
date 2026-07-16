# Honest Token Measurements

Shorter output is not the same as a cheaper task. Subagents perform their own model and tool work, so selective delegation can reduce main-thread context while increasing total tokens.

Report these separately:

- Uncached input tokens.
- Cached input tokens.
- Output tokens.
- Reasoning output tokens.
- Parent and child model calls.
- Coordination messages, retries, and compactions.
- Elapsed time.
- Estimated cost by model.
- Deterministic task success.
- Review defect recall.
- Clarification and retry rate.

## Benchmark Arms

Compare three isolated configurations:

1. Stock Codex.
2. Brevity hook without routed profiles.
3. Brevity hook with routed profiles.

Use identical task prompts, repository snapshots, Codex versions, permissions, and unrelated-plugin-free CODEX_HOME directories. Randomize paired run order.

Use at least three trials while developing and five trials before publishing comparative claims. Report paired distributions and confidence intervals, not only averages.

## Correctness Gate

Do not advertise a saving unless deterministic checks remain non-inferior and the routed arm reduces median whole-task usage on routing-eligible tasks. Include tasks where routing loses. Exclude grader usage from task totals and disclose any incomplete child-agent accounting.

Transcript formats may change. Version and fixture-test any parser, and fail closed when usage coverage cannot be established.
