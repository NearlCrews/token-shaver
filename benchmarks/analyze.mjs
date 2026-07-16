#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

function usage() {
  process.stdout.write('Usage: analyze.mjs RESULTS_DIRECTORY\n');
}

function percentile(values, fraction) {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.floor(fraction * sorted.length));
  return sorted[index];
}

function median(values) {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function bootstrapMedianInterval(values, samples = 2000) {
  if (values.length < 2) {
    const value = values[0] || 0;
    return [value, value];
  }
  let state = 0x5eed1234;
  const random = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const medians = [];
  for (let sample = 0; sample < samples; sample += 1) {
    const selected = [];
    for (let index = 0; index < values.length; index += 1) {
      selected.push(values[Math.floor(random() * values.length)]);
    }
    medians.push(median(selected));
  }
  return [percentile(medians, 0.025), percentile(medians, 0.975)];
}

function parseEvents(target) {
  const events = [];
  const content = fs.readFileSync(target, 'utf8');
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    if (!line.trim()) {
      continue;
    }
    try {
      events.push(JSON.parse(line));
    } catch (error) {
      throw new Error(path.basename(target) + ':' + (index + 1) + ': ' + error.message);
    }
  }
  return events;
}

function analyzeUsage(events) {
  const usage = {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    usageEvents: 0,
    agentIds: new Set()
  };
  for (const event of events) {
    const agentId = event.agent_id || event.agentId || event.task_path;
    if (agentId) {
      usage.agentIds.add(String(agentId));
    }
    if (event.type !== 'turn.completed' || !event.usage) {
      continue;
    }
    usage.usageEvents += 1;
    usage.inputTokens += Number(event.usage.input_tokens || 0);
    usage.cachedInputTokens += Number(event.usage.cached_input_tokens || 0);
    usage.outputTokens += Number(event.usage.output_tokens || 0);
    usage.reasoningOutputTokens += Number(event.usage.reasoning_output_tokens || 0);
  }
  return usage;
}

function estimateCost(usage, prices) {
  if (!prices) {
    return null;
  }
  const uncached = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
  const total = (
    uncached * Number(prices.input || 0) +
    usage.cachedInputTokens * Number(prices.cachedInput || 0) +
    usage.outputTokens * Number(prices.output || 0) +
    usage.reasoningOutputTokens * Number(prices.reasoningOutput ?? prices.output ?? 0)
  ) / 1_000_000;
  return total;
}

try {
  const directory = process.argv[2] ? path.resolve(process.argv[2]) : null;
  if (!directory || !fs.existsSync(directory)) {
    usage();
    process.exit(2);
  }
  const metadataFiles = fs.readdirSync(directory)
    .filter((filename) => filename.endsWith('.metadata.json'))
    .sort();
  if (metadataFiles.length === 0) {
    throw new Error('No metadata files found.');
  }

  const runs = [];
  for (const metadataFile of metadataFiles) {
    const metadataPath = path.join(directory, metadataFile);
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    const eventsPath = path.join(directory, metadataFile.replace('.metadata.json', '.jsonl'));
    const usageData = analyzeUsage(parseEvents(eventsPath));
    const totalTokens = usageData.inputTokens + usageData.outputTokens + usageData.reasoningOutputTokens;
    const success = metadata.codexStatus === 0 && (!metadata.acceptance || metadata.acceptance.status === 0);
    const delegationCoverage = metadata.arm !== 'router' || metadata.expectedRoute === 'direct'
      ? 'not-required'
      : usageData.agentIds.size > 1 ? 'observed' : 'unknown';
    runs.push({
      ...metadata,
      ...usageData,
      totalTokens,
      success,
      delegationCoverage,
      estimatedCost: estimateCost(usageData, metadata.pricesPerMillion)
    });
  }

  process.stdout.write('run\tarm\ttask\ttotal\tinput\tcached\toutput\treasoning\tsuccess\tdelegation-coverage\n');
  for (const run of runs) {
    process.stdout.write([
      run.runId,
      run.arm,
      run.taskId,
      run.totalTokens,
      run.inputTokens,
      run.cachedInputTokens,
      run.outputTokens,
      run.reasoningOutputTokens,
      run.success,
      run.delegationCoverage
    ].join('\t') + '\n');
    if (run.usageEvents === 0) {
      process.stderr.write('Incomplete usage: ' + run.runId + '\n');
    }
    if (run.delegationCoverage === 'unknown') {
      process.stderr.write('Child usage coverage is unverified: ' + run.runId + '\n');
    }
  }

  process.stdout.write('\narm\truns\tsuccess\tmedian-total\tmedian-95%-ci\tmedian-ms\n');
  for (const arm of [...new Set(runs.map((run) => run.arm))].sort()) {
    const selected = runs.filter((run) => run.arm === arm);
    const totals = selected.map((run) => run.totalTokens);
    const interval = bootstrapMedianInterval(totals);
    process.stdout.write([
      arm,
      selected.length,
      selected.filter((run) => run.success).length,
      median(totals).toFixed(0),
      interval.map((value) => value.toFixed(0)).join('..'),
      median(selected.map((run) => run.elapsedMilliseconds)).toFixed(0)
    ].join('\t') + '\n');
  }
} catch (error) {
  process.stderr.write('analyze: ' + error.message + '\n');
  process.exitCode = 1;
}
