# Contributing

Thanks for your interest in contributing to TokenShaver.

## Code of Conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

## Reporting Bugs

Check existing issues first, then open a [bug report](https://github.com/NearlCrews/token-shaver/issues/new?template=bug_report.yml) with:

- A clear description and minimal reproduction.
- Expected and actual behavior.
- TokenShaver, Codex, Node.js, and operating system versions.
- Relevant logs with credentials, private source, and personal information removed.

## Suggesting Enhancements

Open a [feature request](https://github.com/NearlCrews/token-shaver/issues/new?template=feature_request.yml) that describes the problem, proposed behavior, and expected token or workflow impact.

## Development Setup

Requirements:

- Node.js 20 or newer.
- A current Codex CLI with plugin and hook support.

Install dependencies and run the complete local gate:

```bash
npm ci
npm run verify
```

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Keep changes narrowly scoped and avoid unrelated formatting churn.
3. Add or update tests for behavior changes.
4. Update `README.md`, `CHANGELOG.md`, and security documentation when applicable.
5. Run `npm run verify` before pushing.
6. Open a pull request against `main` and complete the pull request template.

## Code and Documentation Style

- Use ESM and support Node.js 20 or newer.
- Use concise, complete sentences and American English.
- Do not use em dashes in committed text.
- Preserve exact code, identifiers, errors, and public interfaces.
- Prefer deterministic scripts for profile, benchmark, and validation behavior.
- Keep skills concise and move detailed material into directly linked references.
- Keep hook commands bounded, fail open when routing is unavailable, and never expose settings contents.

## Commit Messages

Use Conventional Commit prefixes that match the change:

- `feat`: new behavior
- `fix`: bug fix
- `refactor`: internal cleanup
- `perf`: measurable efficiency improvement
- `docs`: documentation
- `test`: tests
- `chore`: maintenance
- `ci`: automation

## License

By contributing, you agree that your contributions are licensed under the [Apache-2.0 License](../LICENSE).
