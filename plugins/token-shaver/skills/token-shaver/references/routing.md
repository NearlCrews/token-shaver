# Routing and Collaboration

Use delegation only when its isolation, parallelism, or independent review justifies the extra model work.

Use native Codex collaboration tools to spawn, message, interrupt, resume, and wait for agents. A custom agent is an agent type, not a codex exec configuration profile. The plugin's PreToolUse hook assigns an installed profile from the delegated task when the current surface hides agent_type. Never route work by launching nested Codex or by passing the custom agent name to --profile.

Use a descriptive task_name for ownership, not as a substitute for agent_type. Use fork_turns none or a small positive count with a custom profile. A full-history fork inherits the parent model, so Codex rejects role and model overrides for that fork.

## Routing Table

| Situation | Route |
| --- | --- |
| Simple answer, one command, one-file edit, or sequential debug | Main thread |
| Symbol lookup, caller inventory, test discovery, or log extraction | One scout |
| Two independent read-heavy questions | Up to two scouts |
| Cross-file implementation, migration, or conflicting evidence | Worker |
| Security, concurrency, compatibility, public API, or risky final review | Reviewer |

Escalate scout work when it reports conflicting evidence, unresolved ambiguity, security implications, or a scope larger than assigned. Do not build automatic scout-to-worker-to-reviewer chains.

## Task Envelope

Give every delegated task:

- One objective.
- Exact scope and allowed mutations.
- Relevant paths or evidence.
- A stopping condition.
- A compact return contract.

## Return Contracts

Scout:

    Findings:
    - path:line - symbol - decisive fact
    Unknowns:
    - unresolved item

Worker:

    Changed:
    - path - behavior
    Verified:
    - command - result
    Remaining:
    - unresolved item

Reviewer:

    Findings:
    - severity - path:line - problem - fix
    Verification:
    - missing or completed check

Return only findings needed by the main thread. Do not narrate searches or dump raw logs.

## Communication

The main thread owns the task ledger and final decisions. A child may send one direct message when a dependency or finding changes another child's scope. Avoid heartbeats, status chatter, consensus rounds, and all-to-all discussion.

Before reassignment, provide:

- status
- files and lines
- changes
- verification
- unresolved work

Interrupt only with a reason. Reassign only once. Never permit concurrent edits to overlapping files.
