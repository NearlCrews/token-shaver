#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { routeSpawnInput } from './lib/spawn-routing.mjs';

const MAX_INPUT_BYTES = 1024 * 1024;
const SPAWN_TOOL_NAMES = new Set(['spawn_agent', 'collaborationspawn_agent']);

function getCodexHome() {
  return path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'));
}

function isEnabled() {
  const settingsPath = path.join(getCodexHome(), 'token-shaver', 'settings.json');
  try {
    const stat = fs.lstatSync(settingsPath);
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 8192) {
      return true;
    }
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return settings.enabled !== false;
  } catch {
    return true;
  }
}

function regularFile(target) {
  try {
    const stat = fs.lstatSync(target);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function repositoryMarker(directory) {
  try {
    const stat = fs.lstatSync(path.join(directory, '.git'));
    return !stat.isSymbolicLink() && (stat.isDirectory() || stat.isFile());
  } catch {
    return false;
  }
}

function profileAvailable(agentType, cwd) {
  const filename = agentType + '.toml';
  if (regularFile(path.join(getCodexHome(), 'agents', filename))) {
    return true;
  }

  let directory = path.resolve(cwd);
  const home = path.resolve(os.homedir());
  while (true) {
    if (regularFile(path.join(directory, '.codex', 'agents', filename))) {
      return true;
    }
    if (repositoryMarker(directory) || directory === home) {
      return false;
    }
    const parent = path.dirname(directory);
    if (parent === directory) {
      return false;
    }
    directory = parent;
  }
}

let input = '';
let oversized = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  if (oversized) {
    return;
  }
  input += chunk;
  if (Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) {
    oversized = true;
    input = '';
  }
});
process.stdin.on('end', () => {
  if (oversized || !isEnabled()) {
    return;
  }
  try {
    const request = JSON.parse(input);
    if (request.hook_event_name !== 'PreToolUse' || !SPAWN_TOOL_NAMES.has(request.tool_name)) {
      return;
    }
    const updatedInput = routeSpawnInput(
      request.tool_input,
      (agentType) => profileAvailable(agentType, request.cwd)
    );
    if (!updatedInput) {
      return;
    }
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
        updatedInput
      }
    }));
  } catch {
    // Fail open so delegation still works without model routing.
  }
});
