import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_ID = 'token-shaver';
export const DEFAULT_FAST_MODEL = 'gpt-5.6-terra';
export const DEFAULT_DEEP_MODEL = 'gpt-5.6-sol';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(SCRIPT_DIR, '..', '..');

export function getCodexHome() {
  return path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'));
}

export function getDataDir() {
  return path.join(getCodexHome(), PLUGIN_ID);
}

export function getSettingsPath() {
  return path.join(getDataDir(), 'settings.json');
}

export function getStatePath() {
  return path.join(getDataDir(), 'profiles-state.json');
}

export function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function assertSafeExistingPath(target, expectedType) {
  if (!fs.existsSync(target)) {
    return null;
  }
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) {
    throw new Error('Refusing symlink target: ' + target);
  }
  if (expectedType === 'file' && !stat.isFile()) {
    throw new Error('Expected file: ' + target);
  }
  if (expectedType === 'directory' && !stat.isDirectory()) {
    throw new Error('Expected directory: ' + target);
  }
  return stat;
}

export function ensureDirectory(directory, dryRun = false) {
  const existing = assertSafeExistingPath(directory, 'directory');
  if (!existing && !dryRun) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  }
}

export function readTextFile(target, maxBytes = 1024 * 1024) {
  const stat = assertSafeExistingPath(target, 'file');
  if (!stat) {
    return null;
  }
  if (stat.size > maxBytes) {
    throw new Error('File exceeds size limit: ' + target);
  }
  return fs.readFileSync(target, 'utf8');
}

export function readJsonFile(target, fallback) {
  const content = readTextFile(target, 1024 * 1024);
  if (content === null) {
    return fallback;
  }
  return JSON.parse(content);
}

export function atomicWriteFile(target, content, options = {}) {
  const dryRun = options.dryRun === true;
  const mode = options.mode ?? 0o600;
  ensureDirectory(path.dirname(target), dryRun);
  assertSafeExistingPath(target, 'file');
  if (dryRun) {
    return;
  }

  const temporary = path.join(
    path.dirname(target),
    '.' + path.basename(target) + '.tmp-' + process.pid + '-' + crypto.randomBytes(6).toString('hex')
  );
  let handle;
  try {
    handle = fs.openSync(temporary, 'wx', mode);
    fs.writeFileSync(handle, content, 'utf8');
    fs.fsyncSync(handle);
    fs.closeSync(handle);
    handle = undefined;
    try {
      fs.renameSync(temporary, target);
    } catch (error) {
      if (process.platform !== 'win32' || !['EEXIST', 'EPERM'].includes(error.code)) {
        throw error;
      }
      assertSafeExistingPath(target, 'file');
      fs.unlinkSync(target);
      fs.renameSync(temporary, target);
    }
    fs.chmodSync(target, mode);
  } finally {
    if (handle !== undefined) {
      fs.closeSync(handle);
    }
    try {
      fs.unlinkSync(temporary);
    } catch {
      // The atomic rename normally removes the temporary path.
    }
  }
}

export function atomicWriteJson(target, value, options = {}) {
  atomicWriteFile(target, JSON.stringify(value, null, 2) + '\n', options);
}

export function readSettings() {
  const defaults = {
    schemaVersion: 1,
    enabled: true,
    fastModel: DEFAULT_FAST_MODEL,
    deepModel: DEFAULT_DEEP_MODEL
  };
  const loaded = readJsonFile(getSettingsPath(), defaults);
  return {
    ...defaults,
    ...loaded,
    schemaVersion: 1,
    enabled: loaded.enabled !== false
  };
}

export function writeSettings(settings, options = {}) {
  atomicWriteJson(getSettingsPath(), {
    schemaVersion: 1,
    enabled: settings.enabled !== false,
    fastModel: settings.fastModel || DEFAULT_FAST_MODEL,
    deepModel: settings.deepModel || DEFAULT_DEEP_MODEL
  }, options);
}

export function readProfileState() {
  const state = readJsonFile(getStatePath(), {
    schemaVersion: 1,
    installations: {}
  });
  if (state.schemaVersion !== 1 || typeof state.installations !== 'object' || state.installations === null) {
    throw new Error('Unsupported profile state schema.');
  }
  return state;
}

export function writeProfileState(state, options = {}) {
  atomicWriteJson(getStatePath(), state, options);
}

export function getPluginVersion() {
  const manifestPath = path.join(PLUGIN_ROOT, '.codex-plugin', 'plugin.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8')).version;
}
