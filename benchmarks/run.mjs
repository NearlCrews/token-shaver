#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = path.join(ROOT, 'benchmarks', 'fixtures', 'sample-project');
const TASKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'benchmarks', 'tasks.json'), 'utf8'));

function usage() {
  process.stdout.write([
    'Usage: run.mjs --config ARMS_JSON [options]',
    '',
    'Options:',
    '  --arm baseline|brevity|router|all   Default: all',
    '  --trials NUMBER                     Default: 3',
    '  --seed NUMBER                       Default: 20260715',
    '  --output DIRECTORY                  Default: benchmark-results/TIMESTAMP',
    '  --execute                           Run Codex. Without this flag, print the run plan.',
    '',
    'Live runs consume model usage. Each arm needs an isolated CODEX_HOME.'
  ].join('\n') + '\n');
}

function parseArguments(argv) {
  const options = {
    config: null,
    arm: 'all',
    trials: 3,
    seed: 20260715,
    output: null,
    execute: false
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--execute') {
      options.execute = true;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (['--config', '--arm', '--trials', '--seed', '--output'].includes(argument)) {
      const value = argv[index + 1];
      if (!value) {
        throw new Error('Missing value for ' + argument);
      }
      index += 1;
      if (argument === '--config') {
        options.config = path.resolve(value);
      } else if (argument === '--arm') {
        options.arm = value;
      } else if (argument === '--trials') {
        options.trials = Number(value);
      } else if (argument === '--seed') {
        options.seed = Number(value);
      } else {
        options.output = path.resolve(value);
      }
    } else {
      throw new Error('Unknown option: ' + argument);
    }
  }
  if (!['baseline', 'brevity', 'router', 'all'].includes(options.arm)) {
    throw new Error('Invalid arm: ' + options.arm);
  }
  if (!Number.isInteger(options.trials) || options.trials < 1 || options.trials > 20) {
    throw new Error('Trials must be an integer from 1 to 20.');
  }
  if (!Number.isInteger(options.seed)) {
    throw new Error('Seed must be an integer.');
  }
  return options;
}

function randomGenerator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function shuffled(items, seed) {
  const result = [...items];
  const random = randomGenerator(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const selected = Math.floor(random() * (index + 1));
    [result[index], result[selected]] = [result[selected], result[index]];
  }
  return result;
}

function makeRuns(arms, trials, seed) {
  const runs = [];
  for (let trial = 1; trial <= trials; trial += 1) {
    for (const task of TASKS) {
      for (const arm of arms) {
        runs.push({ arm, task, trial });
      }
    }
  }
  return shuffled(runs, seed);
}

function validateArm(name, config) {
  if (!config || typeof config !== 'object') {
    throw new Error('Missing arm configuration: ' + name);
  }
  if (!path.isAbsolute(config.codexHome || '') || config.codexHome.includes('/absolute/path/')) {
    throw new Error('Arm ' + name + ' needs an absolute codexHome.');
  }
  if (!fs.existsSync(config.codexHome)) {
    throw new Error('Arm CODEX_HOME does not exist: ' + config.codexHome);
  }
}

function runAcceptance(command, workspace) {
  if (!command) {
    return null;
  }
  const [program, ...args] = command.split(/\s+/);
  const result = spawnSync(program, args, {
    cwd: workspace,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024
  });
  return {
    command,
    status: result.status,
    signal: result.signal,
    stdout: result.stdout,
    stderr: result.stderr,
    error: result.error?.message || null
  };
}

function executeRun(run, armConfig, outputDirectory) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'token-shaver-benchmark-'));
  fs.cpSync(FIXTURE, workspace, { recursive: true });
  const runId = [
    String(run.trial).padStart(2, '0'),
    run.task.id,
    run.arm
  ].join('-');
  const outputPath = path.join(outputDirectory, runId + '.jsonl');
  const metadataPath = path.join(outputDirectory, runId + '.metadata.json');
  const prompt = [
    armConfig.promptPrefix || '',
    'Work only in the supplied benchmark fixture.',
    run.task.prompt
  ].filter(Boolean).join('\n\n');
  const args = [
    'exec',
    '--json',
    '--ephemeral',
    '--skip-git-repo-check',
    '-C',
    workspace
  ];
  if (armConfig.bypassHookTrust === true) {
    args.push('--dangerously-bypass-hook-trust');
  }
  args.push(prompt);

  const startedAt = new Date().toISOString();
  const start = process.hrtime.bigint();
  const result = spawnSync('codex', args, {
    encoding: 'utf8',
    env: {
      ...process.env,
      CODEX_HOME: armConfig.codexHome
    },
    maxBuffer: 100 * 1024 * 1024
  });
  const elapsedMilliseconds = Number(process.hrtime.bigint() - start) / 1e6;
  fs.writeFileSync(outputPath, result.stdout || '', 'utf8');
  const acceptance = runAcceptance(run.task.acceptance, workspace);
  fs.writeFileSync(metadataPath, JSON.stringify({
    schemaVersion: 1,
    runId,
    arm: run.arm,
    trial: run.trial,
    taskId: run.task.id,
    expectedRoute: run.task.expectedRoute,
    startedAt,
    elapsedMilliseconds,
    codexStatus: result.status,
    codexSignal: result.signal,
    codexError: result.error?.message || null,
    stderr: result.stderr || '',
    acceptance,
    pricesPerMillion: armConfig.pricesPerMillion || null
  }, null, 2) + '\n');
  fs.rmSync(workspace, { recursive: true, force: true });
  process.stdout.write(runId + ': codex=' + result.status + ', acceptance=' + (acceptance?.status ?? 'n/a') + '\n');
}

try {
  const options = parseArguments(process.argv.slice(2));
  if (options.help || !options.config) {
    usage();
    process.exit(options.help ? 0 : 2);
  }
  const configuration = JSON.parse(fs.readFileSync(options.config, 'utf8'));
  const arms = options.arm === 'all' ? ['baseline', 'brevity', 'router'] : [options.arm];
  const runs = makeRuns(arms, options.trials, options.seed);
  process.stdout.write('Planned runs: ' + runs.length + '\n');
  for (const run of runs) {
    process.stdout.write(run.trial + ' ' + run.task.id + ' ' + run.arm + ' expected=' + run.task.expectedRoute + '\n');
  }
  if (!options.execute) {
    process.stdout.write('Plan only. Add --execute to consume model usage.\n');
  } else {
    for (const arm of arms) {
      validateArm(arm, configuration[arm]);
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputDirectory = options.output || path.join(ROOT, 'benchmark-results', timestamp);
    fs.mkdirSync(outputDirectory, { recursive: true });
    fs.writeFileSync(path.join(outputDirectory, 'run-config.json'), JSON.stringify({
      schemaVersion: 1,
      codexVersion: spawnSync('codex', ['--version'], { encoding: 'utf8' }).stdout.trim(),
      seed: options.seed,
      trials: options.trials,
      arms,
      taskIds: TASKS.map((task) => task.id)
    }, null, 2) + '\n');
    for (const run of runs) {
      executeRun(run, configuration[run.arm], outputDirectory);
    }
    process.stdout.write('Results: ' + outputDirectory + '\n');
  }
} catch (error) {
  process.stderr.write('benchmark: ' + error.message + '\n');
  process.exitCode = 1;
}
