import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runNode } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODE = path.join(ROOT, 'plugins', 'token-shaver', 'scripts', 'mode.mjs');

test('mode persists on and off without losing model settings', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-mode-'));
  try {
    const off = runNode(MODE, ['off'], { env: { CODEX_HOME: home } });
    assert.equal(off.status, 0, off.stderr);
    assert.match(off.stdout, /TokenShaver: off/);

    const settingsPath = path.join(home, 'token-shaver', 'settings.json');
    const disabled = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.fastModel, 'gpt-5.6-terra');
    assert.equal(disabled.deepModel, 'gpt-5.6-sol');

    const on = runNode(MODE, ['on'], { env: { CODEX_HOME: home } });
    assert.equal(on.status, 0, on.stderr);
    assert.equal(JSON.parse(fs.readFileSync(settingsPath, 'utf8')).enabled, true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('mode refuses a symlinked settings file', { skip: process.platform === 'win32' }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-mode-link-'));
  try {
    const dataDirectory = path.join(home, 'token-shaver');
    fs.mkdirSync(dataDirectory, { recursive: true });
    const outside = path.join(home, 'outside.json');
    fs.writeFileSync(outside, '{"enabled":false}');
    fs.symlinkSync(outside, path.join(dataDirectory, 'settings.json'));
    const result = runNode(MODE, ['on'], { env: { CODEX_HOME: home } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing symlink target/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
