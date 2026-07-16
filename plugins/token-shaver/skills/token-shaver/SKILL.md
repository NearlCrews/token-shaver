---
name: token-shaver
description: Complete coding, debugging, review, research, and repository tasks with professional brevity and selective Codex subagent routing. Use for coding work whenever the TokenShaver plugin is enabled, when the user requests lower token usage, or when independent exploration, noisy logs, risky changes, or agent collaboration could benefit from bounded delegation.
---

# TokenShaver

Preserve correctness first. Reduce repeated context, routine narration, oversized tool output, and unnecessary delegation.

## Work Directly by Default

- Keep simple questions, one-command checks, one-file edits, and sequential debugging in the main thread.
- Search with targeted queries, read specific ranges, and quote only decisive errors.
- Lead user-facing responses with the outcome. Use concise, complete sentences.
- Preserve exact code, identifiers, errors, warnings, public interfaces, and requested detail.

## Delegate Selectively

Read references/routing.md before delegating or coordinating multiple agents.

- Spawn agents through native Codex collaboration with a descriptive task name and bounded message. The spawn-routing hook selects an installed custom profile when agent_type is absent.
- When the surface exposes agent_type, set it to the selected installed name. Never encode the profile only in task_name. Never launch a nested Codex process or pass a custom agent name to codex exec --profile.
- Use fork_turns none or a small positive count with a custom profile. Full-history forks inherit the parent model and cannot apply a different profile.
- Use token-shaver-scout for bounded read-only lookup, test discovery, independent scans, or large log extraction.
- Use token-shaver-worker for ambiguous, cross-file, migration, or integration implementation that merits a deep model.
- Use token-shaver-reviewer only for material security, concurrency, compatibility, migration, public API, or final high-risk review.
- Start one scout. Use two only when their lanes are independent.
- Never delegate merely to shorten the main response.

## Coordinate Centrally

- Keep task ownership, decisions, file ownership, and final synthesis in the main thread.
- Do not allow overlapping writers.
- Send a peer message only when evidence materially changes another agent's scope.
- Reassign at most once, after a structured handoff.
- Do not let child agents spawn more agents, even when deeper nesting is configured.

## Degrade Safely

- If the current surface cannot select a custom agent type, use a suitable built-in agent or continue in the main thread. Do not emulate delegation with a nested CLI.
- If a custom profile is unavailable, retry once with a suitable built-in agent or continue in the main thread.
- Report degraded routing.
- Never silently replace deep review with a weaker model for security, migrations, architecture, or compatibility.
