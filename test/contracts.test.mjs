import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = path.join(
  ROOT,
  'plugins',
  'token-shaver',
  'skills',
  'token-shaver',
  'SKILL.md'
);
const ROUTING = path.join(path.dirname(SKILL), 'references', 'routing.md');

test('routing contract defaults simple work to the main thread', () => {
  const skill = fs.readFileSync(SKILL, 'utf8');
  const routing = fs.readFileSync(ROUTING, 'utf8');
  assert.match(skill, /Keep simple questions.*in the main thread/);
  assert.match(routing, /Simple answer.*Main thread/);
  assert.match(skill, /Start one scout/);
  assert.match(skill, /Do not allow overlapping writers/);
  assert.match(skill, /Never launch a nested Codex process/);
  assert.match(routing, /Do not build automatic scout-to-worker-to-reviewer chains/);
  assert.match(routing, /custom agent is an agent type/);
  assert.match(skill, /spawn-routing hook selects an installed custom profile/);
  assert.match(skill, /Full-history forks inherit the parent model/);
  assert.match(routing, /PreToolUse hook assigns an installed profile/);
});
