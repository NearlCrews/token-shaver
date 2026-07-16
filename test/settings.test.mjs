import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { settingsEnabled } from '../plugins/token-shaver/hooks/lib/settings.mjs';

function temporaryHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-settings-'));
}

function writeSettings(home, content) {
  const directory = path.join(home, 'token-shaver');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'settings.json'), content);
}

test('defaults to enabled when settings are absent', () => {
  const home = temporaryHome();
  try {
    assert.equal(settingsEnabled(home), true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('reads the enabled setting from one verified file handle', () => {
  const home = temporaryHome();
  try {
    writeSettings(home, '{"enabled":false}');
    assert.equal(settingsEnabled(home), false);
    writeSettings(home, '{"enabled":true}');
    assert.equal(settingsEnabled(home), true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('fails open for malformed settings', () => {
  const home = temporaryHome();
  try {
    writeSettings(home, '{"enabled":');
    assert.equal(settingsEnabled(home), true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('fails open for oversized settings', () => {
  const home = temporaryHome();
  try {
    writeSettings(home, ' '.repeat(8193));
    assert.equal(settingsEnabled(home), true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('does not follow a symlinked settings file', { skip: process.platform === 'win32' }, () => {
  const home = temporaryHome();
  try {
    const outside = path.join(home, 'outside.json');
    fs.writeFileSync(outside, '{"enabled":false}');
    const directory = path.join(home, 'token-shaver');
    fs.mkdirSync(directory);
    fs.symlinkSync(outside, path.join(directory, 'settings.json'));
    assert.equal(settingsEnabled(home), true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
