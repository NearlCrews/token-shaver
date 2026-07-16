import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runNode } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(ROOT, 'plugins', 'token-shaver', 'hooks', 'session-start.mjs');

function temporaryHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-hook-'));
}

function runHook(home, source = 'startup') {
  return runNode(HOOK, [], {
    env: { CODEX_HOME: home },
    input: JSON.stringify({
      session_id: 'test-session',
      cwd: ROOT,
      hook_event_name: 'SessionStart',
      source
    })
  });
}

test('emits one bounded professional policy by default', () => {
  const home = temporaryHome();
  try {
    const result = runHook(home);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /TOKENSHAVER ACTIVE/);
    assert.match(result.stdout, /professional full sentences/);
    assert.ok(result.stdout.trim().split(/\s+/).length <= 100);
    assert.equal(result.stderr, '');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('emits the same policy after compaction', () => {
  const home = temporaryHome();
  try {
    assert.equal(runHook(home, 'startup').stdout, runHook(home, 'compact').stdout);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('emits nothing when disabled', () => {
  const home = temporaryHome();
  try {
    const dataDirectory = path.join(home, 'token-shaver');
    fs.mkdirSync(dataDirectory, { recursive: true });
    fs.writeFileSync(path.join(dataDirectory, 'settings.json'), JSON.stringify({
      schemaVersion: 1,
      enabled: false
    }));
    assert.equal(runHook(home).stdout, '');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('never injects settings file content', () => {
  const home = temporaryHome();
  try {
    const dataDirectory = path.join(home, 'token-shaver');
    fs.mkdirSync(dataDirectory, { recursive: true });
    fs.writeFileSync(path.join(dataDirectory, 'settings.json'), '{"enabled":');
    const result = runHook(home);
    assert.match(result.stdout, /TOKENSHAVER ACTIVE/);
    assert.doesNotMatch(result.stdout, /enabled/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
