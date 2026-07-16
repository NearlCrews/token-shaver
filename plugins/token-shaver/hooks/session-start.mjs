#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const POLICY = [
  'TOKENSHAVER ACTIVE.',
  'Use concise, professional full sentences. Lead with outcomes. Avoid filler, repeated facts, routine narration, and long raw logs.',
  'Preserve exact code, errors, safety warnings, ambiguity resolution, and requested depth.',
  'Keep simple work in the main thread. Apply the token-shaver skill before delegation.',
  'Delegate only independent read-heavy work, large noisy analysis, or material-risk review. Keep coordination central and never overlap writers.'
].join(' ');

function getCodexHome() {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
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

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  input += chunk;
});
process.stdin.on('end', () => {
  try {
    if (input.trim()) {
      JSON.parse(input);
    }
  } catch {
    process.exitCode = 0;
  }
  if (isEnabled()) {
    process.stdout.write(POLICY);
  }
});
