# Security Policy

TokenShaver installs Codex hooks and custom agent profiles on the local machine. Treat plugin source, hook definitions, and marketplace configuration as executable development tooling.

## Supported Versions

Security updates are provided for the current minor release:

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| < 0.1   | No        |

## Reporting a Vulnerability

Do not report security vulnerabilities through public GitHub issues.

Use one of these private methods:

1. Open a [GitHub Security Advisory](https://github.com/NearlCrews/token-shaver/security/advisories/new), which is preferred.
2. Contact [@NearlCrews](https://github.com/NearlCrews) with `SECURITY` in the subject.

Include the vulnerability class, affected files and versions, reproduction steps, potential impact, and a suggested fix when available. Remove credentials, proprietary source, and personal information.

## Response Targets

- Initial response within 48 hours on a best-effort basis.
- Status update within 7 days.
- Critical fixes within 1 week when feasible.
- High-severity fixes within 2 weeks when feasible.
- Other fixes based on impact and complexity.

## Scope

In scope:

- Plugin hooks and their input handling.
- Profile installation, ownership tracking, backup, and removal.
- Settings, path, symlink, and file-boundary handling.
- Skills and routing instructions that could weaken security guarantees.
- Benchmark transcript parsing and result accounting.
- Dependencies declared in `package.json`.

Out of scope:

- Codex itself. Report Codex vulnerabilities through OpenAI's security process.
- Third-party models and providers.
- User-authored prompts, repositories, and custom agent profiles outside TokenShaver's namespace.

## Security Practices

1. Inspect plugin source before installation.
2. Review hook definitions through `/hooks` and trust only the expected hashes.
3. Keep Codex and Node.js updated.
4. Do not include secrets in delegated tasks, benchmark prompts, fixtures, or logs.
5. Use isolated `CODEX_HOME` directories for comparative benchmarks.
6. Review benchmark output before sharing it because transcripts can contain repository context.

## Data Handling

TokenShaver does not run a network service or transmit telemetry by itself. Live benchmark execution invokes the locally configured Codex CLI and writes results to the selected local output directory. Normal Codex model and provider data policies still apply to those invocations.

## Dependency Security

The project uses npm audit, Dependabot, CodeQL, pinned workflow actions where practical, and GitHub secret scanning with push protection.

## Disclosure

Disclosure timing will be coordinated with the reporter. Credit will be provided when requested.
