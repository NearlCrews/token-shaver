#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_NAME = 'token-shaver';
const PLUGIN = path.join(ROOT, 'plugins', PLUGIN_NAME);
const PLACEHOLDER_MARKER = '[TO' + 'DO:';
const errors = [];

function fail(message) {
  errors.push(message);
}

function readJson(target) {
  try {
    return JSON.parse(fs.readFileSync(target, 'utf8'));
  } catch (error) {
    fail('Invalid JSON at ' + path.relative(ROOT, target) + ': ' + error.message);
    return {};
  }
}

function requireValue(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function walk(directory) {
  const output = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'benchmark-results'].includes(entry.name)) {
      continue;
    }
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      output.push(...walk(absolute));
    } else if (entry.isFile()) {
      output.push(absolute);
    }
  }
  return output;
}

const manifest = readJson(path.join(PLUGIN, '.codex-plugin', 'plugin.json'));
requireValue(manifest.name === PLUGIN_NAME, 'Plugin name must match its directory.');
requireValue(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(manifest.version || ''), 'Plugin version must be strict semver.');
requireValue(manifest.author?.name === 'Nearl Crews', 'Plugin author must be Nearl Crews.');
requireValue(manifest.license === 'Apache-2.0', 'Plugin license must be Apache-2.0.');
requireValue(manifest.skills === './skills/', 'Plugin skills path must be ./skills/.');
requireValue(!Object.hasOwn(manifest, 'hooks'), 'Plugin manifest must rely on default hook discovery.');
requireValue(!Object.hasOwn(manifest, 'apps'), 'Plugin manifest must not declare an absent app.');
requireValue(!Object.hasOwn(manifest, 'mcpServers'), 'Plugin manifest must not declare an absent MCP server.');
requireValue(Array.isArray(manifest.interface?.defaultPrompt), 'Plugin defaultPrompt must be an array.');
requireValue((manifest.interface?.defaultPrompt || []).length <= 3, 'Plugin defaultPrompt supports at most three entries.');

const marketplace = readJson(path.join(ROOT, '.agents', 'plugins', 'marketplace.json'));
const entry = marketplace.plugins?.find((candidate) => candidate.name === PLUGIN_NAME);
requireValue(Boolean(entry), 'Marketplace entry is missing.');
requireValue(entry?.source?.source === 'local', 'Marketplace source must be local.');
requireValue(entry?.source?.path === './plugins/' + PLUGIN_NAME, 'Marketplace source path is incorrect.');
requireValue(entry?.policy?.installation === 'AVAILABLE', 'Marketplace installation policy is incorrect.');
requireValue(entry?.policy?.authentication === 'ON_INSTALL', 'Marketplace authentication policy is incorrect.');
requireValue(entry?.category === 'Productivity', 'Marketplace category is incorrect.');

const skillRoot = path.join(PLUGIN, 'skills');
for (const skillName of fs.readdirSync(skillRoot)) {
  const skillDirectory = path.join(skillRoot, skillName);
  if (!fs.statSync(skillDirectory).isDirectory()) {
    continue;
  }
  const skillPath = path.join(skillDirectory, 'SKILL.md');
  const skill = fs.readFileSync(skillPath, 'utf8');
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/);
  requireValue(Boolean(frontmatter), 'Missing skill frontmatter: ' + skillName);
  requireValue(frontmatter?.[1].includes('name: ' + skillName), 'Skill name does not match directory: ' + skillName);
  const description = frontmatter?.[1].match(/^description:\s*(.+)$/m)?.[1] || '';
  requireValue(description.length >= 80, 'Skill description is too weak: ' + skillName);
  requireValue(!skill.includes(PLACEHOLDER_MARKER), 'Skill contains a placeholder: ' + skillName);

  const metadataPath = path.join(skillDirectory, 'agents', 'openai.yaml');
  const metadata = fs.readFileSync(metadataPath, 'utf8');
  requireValue(metadata.includes('default_prompt:'), 'Skill metadata lacks a default prompt: ' + skillName);
  requireValue(metadata.includes('$' + skillName), 'Skill default prompt must mention its skill: ' + skillName);
  requireValue(metadata.includes('allow_implicit_invocation: true'), 'Skill must allow implicit invocation: ' + skillName);
}

const hooks = readJson(path.join(PLUGIN, 'hooks', 'hooks.json'));
requireValue(Boolean(hooks.hooks?.SessionStart), 'SessionStart hook is missing.');
requireValue(!hooks.hooks?.UserPromptSubmit, 'UserPromptSubmit reinforcement is prohibited.');
requireValue(!hooks.hooks?.PostCompact, 'PostCompact would duplicate SessionStart compact handling.');
requireValue(hooks.hooks?.SessionStart?.[0]?.matcher === 'startup|resume|clear|compact', 'SessionStart matcher is incomplete.');

for (const filename of [
  'token-shaver-scout.toml',
  'token-shaver-worker.toml',
  'token-shaver-reviewer.toml'
]) {
  const content = fs.readFileSync(path.join(PLUGIN, 'assets', 'agent-profiles', filename), 'utf8');
  requireValue(content.startsWith('# Managed by token-shaver.'), 'Profile lacks ownership marker: ' + filename);
  requireValue(content.includes('name = "' + filename.slice(0, -5) + '"'), 'Profile name mismatch: ' + filename);
  requireValue(/spawn agents/i.test(content), 'Profile must prohibit recursive spawning: ' + filename);
}

const textExtensions = new Set(['.md', '.json', '.mjs', '.toml', '.yaml', '.yml', '.txt']);
for (const target of walk(ROOT)) {
  if (!textExtensions.has(path.extname(target)) && path.basename(target) !== 'LICENSE') {
    continue;
  }
  const content = fs.readFileSync(target, 'utf8');
  const relative = path.relative(ROOT, target);
  if (content.includes('\u2014')) {
    fail('Em dash found in ' + relative);
  }
  if (content.includes(PLACEHOLDER_MARKER)) {
    fail('Placeholder found in ' + relative);
  }
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)) {
    fail('Private key material found in ' + relative);
  }
}

if (errors.length > 0) {
  for (const error of errors) {
    process.stderr.write('FAIL: ' + error + '\n');
  }
  process.exit(1);
}

process.stdout.write('Repository validation passed.\n');
