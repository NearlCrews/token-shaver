#!/usr/bin/env node

import {
  getSettingsPath,
  readSettings,
  writeSettings
} from './lib/storage.mjs';

const action = process.argv[2] || 'status';

function usage() {
  process.stdout.write([
    'Usage: mode.mjs on|off|status',
    '',
    'Changes apply on the next session start or compaction event.'
  ].join('\n') + '\n');
}

try {
  if (['help', '--help', '-h'].includes(action)) {
    usage();
    process.exit(0);
  }
  if (!['on', 'off', 'status'].includes(action)) {
    usage();
    process.exitCode = 2;
  } else {
    const settings = readSettings();
    if (action === 'on' || action === 'off') {
      settings.enabled = action === 'on';
      writeSettings(settings);
    }
    process.stdout.write('TokenShaver: ' + (settings.enabled ? 'on' : 'off') + '\n');
    process.stdout.write('Settings: ' + getSettingsPath() + '\n');
  }
} catch (error) {
  process.stderr.write('mode: ' + error.message + '\n');
  process.exitCode = 1;
}
