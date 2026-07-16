const PROFILE_PREFIX = 'token-shaver-';

export const ROUTES = Object.freeze({
  reviewer: PROFILE_PREFIX + 'reviewer',
  scout: PROFILE_PREFIX + 'scout',
  worker: PROFILE_PREFIX + 'worker'
});

const MUTATING_TASK = /\b(add|build|change|code|create|debug|edit|fix|implement|integrate|migrate|modify|patch|refactor|remove|rename|replace|resolve|update|write)\b/i;
const REVIEW_TASK = /\b(audit|review|reviewer|security|vulnerabilit(?:y|ies)|authentication|authorization|permission|race condition|concurren(?:cy|t)|thread[- ]safe|compatib(?:ility|le)|public api|api contract|breaking change|cryptograph(?:y|ic)|injection|xss|csrf|threat)\b/i;
const SCOUT_TASK = /\b(find|inspect|investigate|list|locate|lookup|map|read|research|scan|search|trace|triage|discover|extract|summarize|callers?|usages?|references?|logs?|tests?)\b/i;

export function classifySpawnTask(toolInput) {
  const taskName = typeof toolInput?.task_name === 'string' ? toolInput.task_name : '';
  const message = typeof toolInput?.message === 'string' ? toolInput.message : '';
  const taskLabel = taskName.replace(/[_-]+/g, ' ');
  const text = taskLabel + '\n' + message;

  if (/\breviewer\b/i.test(taskLabel)) {
    return ROUTES.reviewer;
  }
  if (/\bscout\b/i.test(taskLabel)) {
    return ROUTES.scout;
  }
  if (/\bworker\b/i.test(taskLabel)) {
    return ROUTES.worker;
  }
  if (MUTATING_TASK.test(text)) {
    return ROUTES.worker;
  }
  if (REVIEW_TASK.test(text)) {
    return ROUTES.reviewer;
  }
  if (SCOUT_TASK.test(text)) {
    return ROUTES.scout;
  }
  return ROUTES.worker;
}

function partialFork(forkTurns) {
  return typeof forkTurns === 'string' && /^[1-9]\d*$/.test(forkTurns.trim());
}

export function routeSpawnInput(toolInput, profileAvailable) {
  if (!toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)) {
    return null;
  }
  if (typeof toolInput.model === 'string' || typeof toolInput.reasoning_effort === 'string') {
    return null;
  }

  const explicitType = typeof toolInput.agent_type === 'string'
    ? toolInput.agent_type.trim()
    : '';
  if (explicitType && !Object.values(ROUTES).includes(explicitType)) {
    return null;
  }

  const agentType = explicitType || classifySpawnTask(toolInput);
  if (!profileAvailable(agentType)) {
    return null;
  }

  const updatedInput = {
    ...toolInput,
    agent_type: agentType
  };
  if (typeof toolInput.task_name === 'string') {
    updatedInput.fork_turns = partialFork(toolInput.fork_turns)
      ? toolInput.fork_turns.trim()
      : 'none';
    delete updatedInput.fork_context;
  } else {
    updatedInput.fork_context = false;
    delete updatedInput.fork_turns;
  }
  return updatedInput;
}
