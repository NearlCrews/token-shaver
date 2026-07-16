import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runNode } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(ROOT, 'plugins', 'token-shaver', 'hooks', 'route-spawn.mjs');
const PROFILE_PREFIX = 'token-shaver-';

function temporaryHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-route-'));
  const agents = path.join(home, 'agents');
  fs.mkdirSync(agents, { recursive: true });
  for (const role of ['scout', 'worker', 'reviewer']) {
    fs.writeFileSync(path.join(agents, PROFILE_PREFIX + role + '.toml'), 'name = "' + PROFILE_PREFIX + role + '"\n');
  }
  return home;
}

function runHook(home, toolInput, overrides = {}) {
  return runNode(HOOK, [], {
    env: { CODEX_HOME: home },
    input: JSON.stringify({
      session_id: 'test-session',
      turn_id: 'test-turn',
      cwd: ROOT,
      hook_event_name: 'PreToolUse',
      model: 'parent-model',
      permission_mode: 'default',
      tool_name: 'spawn_agent',
      tool_use_id: 'test-call',
      transcript_path: null,
      tool_input: toolInput,
      ...overrides
    })
  });
}

function updatedInput(result) {
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout).hookSpecificOutput.updatedInput;
}

test('routes read-only lookup to the fast scout', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      task_name: 'find_callers',
      fork_turns: 'all',
      message: 'Locate callers and return path and line evidence.'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'scout');
    assert.equal(routed.fork_turns, 'none');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('accepts the current namespaced collaboration hook name', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      task_name: 'find_definition',
      message: 'Locate the definition.'
    }, {
      tool_name: 'collaborationspawn_agent'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'scout');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('classifies normalized task names when the message is opaque', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      task_name: 'find_first_repository_path',
      message: 'gAAAAABopaque'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'scout');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('routes mutating work to the deep worker', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      task_name: 'security_fix',
      fork_turns: '2',
      message: 'Fix the security issue and add a regression test.'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'worker');
    assert.equal(routed.fork_turns, '2');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('routes non-mutating risk review to the deep reviewer', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      task_name: 'security_review',
      message: 'Review authentication, permissions, and concurrency risks.'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'reviewer');
    assert.equal(routed.fork_turns, 'none');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('supports the legacy spawn shape without full context', () => {
  const home = temporaryHome();
  try {
    const routed = updatedInput(runHook(home, {
      fork_context: true,
      message: 'Search for the parser definition.'
    }));
    assert.equal(routed.agent_type, PROFILE_PREFIX + 'scout');
    assert.equal(routed.fork_context, false);
    assert.equal('fork_turns' in routed, false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('preserves explicit external roles and model overrides', () => {
  const home = temporaryHome();
  try {
    assert.equal(runHook(home, {
      task_name: 'lookup',
      message: 'Find one symbol.',
      agent_type: 'explorer'
    }).stdout, '');
    assert.equal(runHook(home, {
      task_name: 'lookup',
      message: 'Find one symbol.',
      model: 'explicit-model'
    }).stdout, '');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('fails open when disabled or profiles are unavailable', () => {
  const home = temporaryHome();
  try {
    const data = path.join(home, 'token-shaver');
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(path.join(data, 'settings.json'), '{"enabled":false}');
    assert.equal(runHook(home, {
      task_name: 'lookup',
      message: 'Find one symbol.'
    }).stdout, '');

    fs.writeFileSync(path.join(data, 'settings.json'), '{"enabled":true}');
    fs.rmSync(path.join(home, 'agents'), { recursive: true, force: true });
    assert.equal(runHook(home, {
      task_name: 'lookup',
      message: 'Find one symbol.'
    }).stdout, '');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
