import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runNode } from './helpers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANAGER = path.join(ROOT, 'plugins', 'token-shaver', 'scripts', 'manage-profiles.mjs');
const PROFILE_NAMES = [
  'token-shaver-scout.toml',
  'token-shaver-worker.toml',
  'token-shaver-reviewer.toml'
];

function makeHome(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-' + label + '-'));
}

function runManager(home, args) {
  return runNode(MANAGER, args, { env: { CODEX_HOME: home } });
}

test('installs, updates, diagnoses, and removes user profiles', () => {
  const home = makeHome('lifecycle');
  try {
    const install = runManager(home, ['install']);
    assert.equal(install.status, 0, install.stderr);
    for (const filename of PROFILE_NAMES) {
      const content = fs.readFileSync(path.join(home, 'agents', filename), 'utf8');
      assert.match(content, /Managed by token-shaver/);
      assert.doesNotMatch(content, /\{\{/);
    }

    const second = runManager(home, ['install']);
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /Unchanged:/);

    const update = runManager(home, [
      'install',
      '--fast-model',
      'fast-test-model',
      '--deep-model',
      'deep-test-model'
    ]);
    assert.equal(update.status, 0, update.stderr);
    assert.match(fs.readFileSync(path.join(home, 'agents', PROFILE_NAMES[0]), 'utf8'), /fast-test-model/);
    assert.match(fs.readFileSync(path.join(home, 'agents', PROFILE_NAMES[1]), 'utf8'), /deep-test-model/);

    const doctor = runManager(home, ['doctor']);
    assert.equal(doctor.status, 0, doctor.stderr);
    assert.match(doctor.stdout, /OK:/);

    const uninstall = runManager(home, ['uninstall']);
    assert.equal(uninstall.status, 0, uninstall.stderr);
    for (const filename of PROFILE_NAMES) {
      assert.equal(fs.existsSync(path.join(home, 'agents', filename)), false);
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('dry run does not create files', () => {
  const home = makeHome('dry-run');
  try {
    const result = runManager(home, ['install', '--dry-run']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Would install:/);
    assert.equal(fs.existsSync(path.join(home, 'agents')), false);
    assert.equal(fs.existsSync(path.join(home, 'token-shaver')), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('refuses unmanaged collisions before writing any profile', () => {
  const home = makeHome('collision');
  try {
    const agents = path.join(home, 'agents');
    fs.mkdirSync(agents, { recursive: true });
    const collision = path.join(agents, PROFILE_NAMES[0]);
    fs.writeFileSync(collision, 'user profile\n');
    const result = runManager(home, ['install']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /without --force/);
    assert.equal(fs.readFileSync(collision, 'utf8'), 'user profile\n');
    assert.equal(fs.existsSync(path.join(agents, PROFILE_NAMES[1])), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('force backs up a collision and restore-backups restores it', () => {
  const home = makeHome('force');
  try {
    const agents = path.join(home, 'agents');
    fs.mkdirSync(agents, { recursive: true });
    const collision = path.join(agents, PROFILE_NAMES[0]);
    fs.writeFileSync(collision, 'user profile\n');

    const install = runManager(home, ['install', '--force']);
    assert.equal(install.status, 0, install.stderr);
    assert.doesNotMatch(fs.readFileSync(collision, 'utf8'), /user profile/);

    const uninstall = runManager(home, ['uninstall', '--restore-backups']);
    assert.equal(uninstall.status, 0, uninstall.stderr);
    assert.equal(fs.readFileSync(collision, 'utf8'), 'user profile\n');
    assert.equal(fs.existsSync(path.join(agents, PROFILE_NAMES[1])), false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('uninstall preserves a modified managed profile', () => {
  const home = makeHome('modified');
  try {
    assert.equal(runManager(home, ['install']).status, 0);
    const modified = path.join(home, 'agents', PROFILE_NAMES[0]);
    fs.appendFileSync(modified, '# user change\n');
    const result = runManager(home, ['uninstall']);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Preserved modified profile/);
    assert.equal(fs.existsSync(modified), true);
    assert.equal(fs.existsSync(path.join(home, 'agents', PROFILE_NAMES[1])), false);
    assert.equal(runManager(home, ['doctor']).status, 1);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('supports project-scoped profiles', () => {
  const home = makeHome('project-home');
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-project-'));
  try {
    const install = runManager(home, ['install', '--scope', 'project', '--project', project]);
    assert.equal(install.status, 0, install.stderr);
    for (const filename of PROFILE_NAMES) {
      assert.equal(fs.existsSync(path.join(project, '.codex', 'agents', filename)), true);
    }
    const uninstall = runManager(home, ['uninstall', '--scope', 'project', '--project', project]);
    assert.equal(uninstall.status, 0, uninstall.stderr);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});

test('refuses symlinked profile targets', { skip: process.platform === 'win32' }, () => {
  const home = makeHome('symlink');
  try {
    const agents = path.join(home, 'agents');
    fs.mkdirSync(agents, { recursive: true });
    const outside = path.join(home, 'outside.toml');
    fs.writeFileSync(outside, 'outside\n');
    fs.symlinkSync(outside, path.join(agents, PROFILE_NAMES[0]));
    const result = runManager(home, ['install', '--force']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing symlink target/);
    assert.equal(fs.readFileSync(outside, 'utf8'), 'outside\n');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('doctor warns without rewriting a raised max depth', () => {
  const home = makeHome('depth');
  try {
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(home, 'config.toml'), '[agents]\nmax_depth = 2\n');
    assert.equal(runManager(home, ['install']).status, 0);
    const before = fs.readFileSync(path.join(home, 'config.toml'), 'utf8');
    const doctor = runManager(home, ['doctor']);
    assert.equal(doctor.status, 0, doctor.stderr);
    assert.match(doctor.stderr, /max_depth exceeds 1/);
    assert.equal(fs.readFileSync(path.join(home, 'config.toml'), 'utf8'), before);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
