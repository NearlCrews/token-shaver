#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DEEP_MODEL,
  DEFAULT_FAST_MODEL,
  PLUGIN_ROOT,
  assertSafeExistingPath,
  atomicWriteFile,
  ensureDirectory,
  getCodexHome,
  getDataDir,
  getPluginVersion,
  readProfileState,
  readSettings,
  readTextFile,
  sha256,
  writeProfileState,
  writeSettings
} from './lib/storage.mjs';

const PROFILE_NAMES = [
  'token-shaver-scout.toml',
  'token-shaver-worker.toml',
  'token-shaver-reviewer.toml'
];

function usage() {
  process.stdout.write([
    'Usage: manage-profiles.mjs install|doctor|uninstall [options]',
    '',
    'Options:',
    '  --scope user|project      Profile destination. Default: user',
    '  --project PATH            Required with project scope',
    '  --fast-model MODEL        Default: ' + DEFAULT_FAST_MODEL,
    '  --deep-model MODEL        Default: ' + DEFAULT_DEEP_MODEL,
    '  --dry-run                 Report changes without writing',
    '  --force                   Replace or remove a modified target',
    '  --restore-backups         Restore forced-replacement backups on uninstall',
    '  --help                    Show this help'
  ].join('\n') + '\n');
}

function parseArguments(argv) {
  const options = {
    action: argv[0],
    scope: 'user',
    project: null,
    fastModel: null,
    deepModel: null,
    dryRun: false,
    force: false,
    restoreBackups: false
  };
  for (let index = 1; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--dry-run') {
      options.dryRun = true;
    } else if (argument === '--force') {
      options.force = true;
    } else if (argument === '--restore-backups') {
      options.restoreBackups = true;
    } else if (argument === '--help' || argument === '-h') {
      options.action = 'help';
    } else if (['--scope', '--project', '--fast-model', '--deep-model'].includes(argument)) {
      const value = argv[index + 1];
      if (!value) {
        throw new Error('Missing value for ' + argument);
      }
      index += 1;
      if (argument === '--scope') {
        options.scope = value;
      } else if (argument === '--project') {
        options.project = value;
      } else if (argument === '--fast-model') {
        options.fastModel = value;
      } else {
        options.deepModel = value;
      }
    } else {
      throw new Error('Unknown option: ' + argument);
    }
  }
  if (!['user', 'project'].includes(options.scope)) {
    throw new Error('Scope must be user or project.');
  }
  if (options.scope === 'project' && !options.project) {
    throw new Error('--project is required with project scope.');
  }
  for (const [label, value] of [['fast model', options.fastModel], ['deep model', options.deepModel]]) {
    if (value && (!/^[A-Za-z0-9._:-]{1,128}$/.test(value))) {
      throw new Error('Invalid ' + label + ': ' + value);
    }
  }
  return options;
}

function resolveTarget(options) {
  if (options.scope === 'project') {
    const project = path.resolve(options.project);
    return {
      key: 'project:' + project,
      directory: path.join(project, '.codex', 'agents'),
      scope: 'project',
      project
    };
  }
  return {
    key: 'user',
    directory: path.join(getCodexHome(), 'agents'),
    scope: 'user',
    project: null
  };
}

function renderProfiles(fastModel, deepModel) {
  const templateDirectory = path.join(PLUGIN_ROOT, 'assets', 'agent-profiles');
  return PROFILE_NAMES.map((filename) => {
    const template = fs.readFileSync(path.join(templateDirectory, filename), 'utf8');
    const content = template
      .replaceAll('{{FAST_MODEL}}', fastModel)
      .replaceAll('{{DEEP_MODEL}}', deepModel);
    if (content.includes('{{')) {
      throw new Error('Unresolved template marker in ' + filename);
    }
    return {
      filename,
      content,
      hash: sha256(content)
    };
  });
}

function backupFile(target, label, dryRun) {
  const content = readTextFile(target);
  const backupDirectory = path.join(getDataDir(), 'backups');
  const safeLabel = label.replace(/[^A-Za-z0-9_.-]/g, '_');
  const backupPath = path.join(backupDirectory, Date.now() + '-' + safeLabel);
  if (!dryRun) {
    ensureDirectory(backupDirectory);
    atomicWriteFile(backupPath, content);
  }
  return {
    path: backupPath,
    hash: sha256(content)
  };
}

function persistInstallation(state, key, installation, dryRun) {
  if (installation && Object.keys(installation.profiles).length > 0) {
    state.installations[key] = installation;
  } else {
    delete state.installations[key];
  }
  if (!dryRun) {
    writeProfileState(state);
  }
}

function installProfiles(options) {
  const target = resolveTarget(options);
  const state = readProfileState();
  const settings = readSettings();
  const fastModel = options.fastModel || settings.fastModel || DEFAULT_FAST_MODEL;
  const deepModel = options.deepModel || settings.deepModel || DEFAULT_DEEP_MODEL;
  const rendered = renderProfiles(fastModel, deepModel);
  const previous = state.installations[target.key];
  const installation = previous || {
    scope: target.scope,
    project: target.project,
    targetDirectory: target.directory,
    pluginVersion: getPluginVersion(),
    fastModel,
    deepModel,
    profiles: {}
  };

  assertSafeExistingPath(target.directory, 'directory');

  const operations = [];
  for (const profile of rendered) {
    const destination = path.join(target.directory, profile.filename);
    const stat = assertSafeExistingPath(destination, 'file');
    const record = installation.profiles[profile.filename];
    if (!stat) {
      operations.push({ kind: 'write', profile, destination, backup: null });
      continue;
    }
    const current = fs.readFileSync(destination, 'utf8');
    const currentHash = sha256(current);
    if (currentHash === profile.hash) {
      operations.push({ kind: 'unchanged', profile, destination, backup: record?.backup || null });
    } else if (record && currentHash === record.hash) {
      operations.push({ kind: 'write', profile, destination, backup: record.backup || null });
    } else if (options.force) {
      operations.push({ kind: 'write', profile, destination, backupRequired: true, backup: record?.backup || null });
    } else {
      throw new Error('Refusing modified or unmanaged profile without --force: ' + destination);
    }
  }

  if (!options.dryRun) {
    ensureDirectory(target.directory);
  }

  for (const operation of operations) {
    let backup = operation.backup;
    if (operation.backupRequired) {
      backup = backupFile(operation.destination, target.key + '-' + operation.profile.filename, options.dryRun);
    }
    if (operation.kind === 'write') {
      atomicWriteFile(operation.destination, operation.profile.content, { dryRun: options.dryRun });
      process.stdout.write((options.dryRun ? 'Would install: ' : 'Installed: ') + operation.destination + '\n');
    } else {
      process.stdout.write('Unchanged: ' + operation.destination + '\n');
    }
    installation.profiles[operation.profile.filename] = {
      path: operation.destination,
      hash: operation.profile.hash,
      backup
    };
    installation.pluginVersion = getPluginVersion();
    installation.fastModel = fastModel;
    installation.deepModel = deepModel;
    persistInstallation(state, target.key, installation, options.dryRun);
  }

  if (!options.dryRun) {
    settings.fastModel = fastModel;
    settings.deepModel = deepModel;
    writeSettings(settings);
  }
  process.stdout.write('Fast model: ' + fastModel + '\n');
  process.stdout.write('Deep model: ' + deepModel + '\n');
}

function removeDestination(destination, record, options, label) {
  const stat = assertSafeExistingPath(destination, 'file');
  if (!stat) {
    return 'missing';
  }
  const current = fs.readFileSync(destination, 'utf8');
  const currentHash = sha256(current);
  if (currentHash !== record.hash && !options.force) {
    return 'modified';
  }
  if (currentHash !== record.hash && options.force) {
    backupFile(destination, 'uninstall-' + label, options.dryRun);
  }
  if (options.restoreBackups && record.backup?.path && fs.existsSync(record.backup.path)) {
    const backupContent = readTextFile(record.backup.path);
    if (sha256(backupContent) !== record.backup.hash) {
      throw new Error('Backup hash mismatch: ' + record.backup.path);
    }
    atomicWriteFile(destination, backupContent, { dryRun: options.dryRun });
    return 'restored';
  }
  if (!options.dryRun) {
    fs.unlinkSync(destination);
  }
  return 'removed';
}

function uninstallProfiles(options) {
  const target = resolveTarget(options);
  const state = readProfileState();
  const installation = state.installations[target.key];
  if (!installation) {
    process.stdout.write('No managed profiles for ' + target.key + '.\n');
    return;
  }

  let retained = 0;
  for (const [filename, record] of Object.entries({ ...installation.profiles })) {
    const result = removeDestination(record.path, record, options, target.key + '-' + filename);
    if (result === 'modified') {
      retained += 1;
      process.stderr.write('Preserved modified profile: ' + record.path + '\n');
      continue;
    }
    process.stdout.write((options.dryRun ? 'Would be ' : '') + result + ': ' + record.path + '\n');
    delete installation.profiles[filename];
    persistInstallation(state, target.key, installation, options.dryRun);
  }
  if (retained > 0) {
    process.exitCode = 2;
  }
}

function doctorProfiles() {
  const state = readProfileState();
  const entries = Object.entries(state.installations);
  if (entries.length === 0) {
    process.stderr.write('No managed agent profiles are installed.\n');
    process.exitCode = 1;
    return;
  }

  let failures = 0;
  for (const [key, installation] of entries) {
    process.stdout.write('Installation: ' + key + '\n');
    process.stdout.write('  Fast model: ' + installation.fastModel + '\n');
    process.stdout.write('  Deep model: ' + installation.deepModel + '\n');
    for (const [filename, record] of Object.entries(installation.profiles)) {
      try {
        const content = readTextFile(record.path);
        if (content === null) {
          throw new Error('missing');
        }
        if (sha256(content) !== record.hash) {
          throw new Error('modified');
        }
        if (!content.includes('name = "' + filename.slice(0, -5) + '"')) {
          throw new Error('name mismatch');
        }
        process.stdout.write('  OK: ' + record.path + '\n');
      } catch (error) {
        failures += 1;
        process.stderr.write('  FAIL: ' + record.path + ' (' + error.message + ')\n');
      }
    }
  }

  const configPath = path.join(getCodexHome(), 'config.toml');
  try {
    const config = readTextFile(configPath);
    const depth = config?.match(/^\s*max_depth\s*=\s*(\d+)\s*$/m);
    if (depth && Number(depth[1]) > 1) {
      process.stderr.write('Warning: agents.max_depth exceeds 1. The plugin still instructs child agents not to spawn.\n');
    }
  } catch (error) {
    failures += 1;
    process.stderr.write('Could not inspect config.toml: ' + error.message + '\n');
  }

  if (failures > 0) {
    process.exitCode = 1;
  }
}

try {
  const options = parseArguments(process.argv.slice(2));
  if (options.action === 'help' || !options.action) {
    usage();
  } else if (options.action === 'install') {
    installProfiles(options);
  } else if (options.action === 'uninstall') {
    uninstallProfiles(options);
  } else if (options.action === 'doctor') {
    doctorProfiles();
  } else {
    throw new Error('Action must be install, doctor, or uninstall.');
  }
} catch (error) {
  process.stderr.write('manage-profiles: ' + error.message + '\n');
  process.exitCode = 1;
}
