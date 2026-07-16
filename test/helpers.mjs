import { spawnSync } from 'node:child_process';

export function runNode(script, args, options = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      ...options.env
    },
    input: options.input,
    maxBuffer: 10 * 1024 * 1024
  });
}
