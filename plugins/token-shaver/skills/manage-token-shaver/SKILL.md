---
name: manage-token-shaver
description: Install, inspect, update, enable, disable, or uninstall the TokenShaver custom Codex agent profiles. Use when the user asks to set up token-shaver routing, change its fast or deep models, run its doctor, view its status, turn its always-on policy on or off, or remove its managed profiles.
---

# Manage TokenShaver

Run the deterministic scripts at the plugin root. Resolve the plugin root by moving two directories up from this SKILL.md.

## Profiles

Default to user scope unless the user explicitly requests project scope.

    node ../../scripts/manage-profiles.mjs install
    node ../../scripts/manage-profiles.mjs doctor
    node ../../scripts/manage-profiles.mjs uninstall

Project scope requires an explicit project path:

    node ../../scripts/manage-profiles.mjs install --scope project --project /absolute/project

Accept --fast-model and --deep-model overrides. Use --dry-run for inspection. Use --force only after the user explicitly authorizes replacing a collision or modified managed file.

## Mode

    node ../../scripts/mode.mjs on
    node ../../scripts/mode.mjs off
    node ../../scripts/mode.mjs status

Mode changes affect future session-start or compaction events. Tell the user to start a new thread after setup or mode changes.

## Safety

- Do not edit config.toml.
- Do not manually edit profile ownership state.
- Explain that plugin removal and profile removal are separate.
- Ask the user to review and trust the installed hook through /hooks when Codex has not trusted it.
- If hooks are disabled, the skills still work when invoked explicitly.
