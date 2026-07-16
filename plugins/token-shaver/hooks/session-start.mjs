#!/usr/bin/env node

import os from 'node:os';
import path from 'node:path';
import { settingsEnabled } from './lib/settings.mjs';

const POLICY = [
  'TOKENSHAVER ACTIVE.',
  'Use concise, professional full sentences. Lead with outcomes. Avoid filler, repeated facts, routine narration, and long raw logs.',
  'Preserve exact code, errors, safety warnings, ambiguity resolution, and requested depth.',
  'Keep simple work in the main thread. Apply the token-shaver skill before delegation.',
  'Delegate only independent read-heavy work, large noisy analysis, or material-risk review. Keep coordination central and never overlap writers.'
].join(' ');

function getCodexHome() {
  return path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'));
}

function isEnabled() {
  return settingsEnabled(getCodexHome());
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
