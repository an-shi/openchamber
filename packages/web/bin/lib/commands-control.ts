import { ACTION_PARAMETER_NAMES } from '../../server/lib/agent-tool/action-parameters.js';
import {
  OPENCHAMBER_CONTROL_ACTION_DEFINITIONS,
  OPENCHAMBER_KNOWLEDGE_ACTION_DEFINITIONS,
  OPENCHAMBER_NOTIFY_ACTION_DEFINITIONS,
  OPENCHAMBER_USAGE_ACTION_DEFINITIONS,
} from '../../server/lib/openchamber-control/actions.js';
import type { ControlInput } from '../../server/lib/openchamber-control/contracts.js';
import { asNonEmptyString, isBoolean, isPlainObject, isSafeInteger, isString } from '../../server/lib/shared/object-guards.js';
import { isJsonMode, isQuietMode, printJson } from '../cli-output.js';
import { resolveTargetPort } from './cli-api-target.js';
import type { CliOptions } from './cli-args.js';
import { postControlAction } from './cli-control.js';
import { EXIT_CODE, TunnelCliError } from './cli-errors.js';
import { reportWaitingForUser, validateModel } from './commands-session.js';

const dispatch = ['session.create', 'session.send', 'session.fork'];
const cliActions = new Set([
  'projects.list', 'models.list', 'models.search', 'usage.read',
  ...dispatch, 'session.list', 'session.status', 'session.messages',
  'session.markDone', 'session.track', 'session.moveToWorktree', 'session.link', 'session.unlink',
  'work.name', 'folder.list', 'folder.create', 'folder.move', 'file.open', 'notify.send',
  'knowledge.list', 'knowledge.save', 'knowledge.delete', 'knowledge.show',
  'schedule.status', 'schedule.list', 'schedule.create', 'schedule.update',
  'schedule.run', 'schedule.delete', 'schedule.toggle',
]);
const excludedFields = new Set([
  'target', 'mine', 'peers', 'ownWork', 'returnResult', 'directionId', 'permissionAutoAccept', 'check', 'checkOnChange',
]);
const actions = [
  ...OPENCHAMBER_CONTROL_ACTION_DEFINITIONS,
  ...OPENCHAMBER_KNOWLEDGE_ACTION_DEFINITIONS,
  ...OPENCHAMBER_NOTIFY_ACTION_DEFINITIONS,
  ...OPENCHAMBER_USAGE_ACTION_DEFINITIONS,
].filter(({ action }) => cliActions.has(action)).map(({ action, title }) => {
  const fields = (ACTION_PARAMETER_NAMES.get(action) ?? []).filter((field) => !excludedFields.has(field));
  if (dispatch.includes(action)) fields.push('wait', 'timeout', 'lastAssistant');
  if (action === 'session.messages') fields.push('wait', 'timeout');
  return { action, title, fields };
});

function usage(message: string): never {
  throw new TunnelCliError(message, EXIT_CODE.USAGE_ERROR);
}

async function readInput(source: string) {
  if (source === '-') {
    if (process.stdin.isTTY) usage('Pipe a JSON object into --input-stdin.');
    source = '';
    let bytes = 0;
    for await (const chunk of process.stdin.setEncoding('utf8')) {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 1024 * 1024) usage('Control input exceeds 1 MiB.');
      source += chunk;
    }
  }
  let input: unknown;
  try {
    input = JSON.parse(source);
  } catch {
    usage('Invalid JSON. Pass one JSON object.');
  }
  if (!isPlainObject(input)) usage('Control input must be a JSON object.');
  return input;
}

function validateInput(action: string, fields: string[], input: ControlInput) {
  for (const key of Object.keys(input)) {
    if (!fields.includes(key)) usage(`Unsupported field for ${action}. See openchamber control list ${action}.`);
  }
  for (const key of ['model', 'agent', 'prompt', 'directory', 'projectId', 'sessionId', 'worktree', 'messageId'] as const) {
    if (input[key] !== undefined && !asNonEmptyString(input[key])) usage(`${key} must be a non-empty string.`);
  }
  if (isString(input.model)) validateModel(input.model, 'model');
  for (const key of ['wait', 'lastAssistant', 'goal', 'setUpstream', 'all', 'last', 'withStatus', 'busy', 'leads', 'children', 'inWork'] as const) {
    if (input[key] !== undefined && !isBoolean(input[key])) usage(`${key} must be a boolean.`);
  }
  if (input.timeout !== undefined && (!isSafeInteger(input.timeout) || input.timeout < 1 || input.timeout > 86400)) {
    usage('timeout must be an integer from 1 to 86400 seconds.');
  }
  if (input.directory && input.projectId) usage('Provide only one of directory or projectId.');
  if (action === 'session.create' && !input.directory && !input.projectId) usage('session.create needs directory or projectId.');
  if (action === 'models.search') input.directory ??= process.cwd();
  return input;
}

export async function controlCommand(options: CliOptions, command: string | null, name?: string) {
  if (command === 'list') {
    const matches = actions.filter(({ action }) => !name || action.startsWith(name));
    if (isJsonMode(options)) return printJson({ actions: matches });
    for (const { action, title, fields } of matches) {
      process.stdout.write(isQuietMode(options) ? `${action}\n` : `${action}  ${title}\n  ${fields.join(', ') || 'No input'}\n`);
    }
    return;
  }
  if (command !== 'call') usage(`Unknown control command '${command}'.`);
  const entry = actions.find(({ action }) => action === name);
  if (!entry) usage('Specify an action from openchamber control list.');
  const { action, fields } = entry;
  const input = validateInput(action, fields, await readInput(options.controlInput ?? '{}'));
  const port = await resolveTargetPort(options);
  const { response, body: result } = await postControlAction(port, action, input, options);
  if (!response.ok) {
    const message = asNonEmptyString(result?.error) ?? `${action} failed (HTTP ${response.status}).`;
    const exit = [400, 404].includes(response.status) ? EXIT_CODE.USAGE_ERROR : EXIT_CODE.GENERAL_ERROR;
    const partial = result?.partial === true
      ? { partial: true, partialAction: result.partialAction, sessionId: result.sessionId, directory: result.directory }
      : undefined;
    if (!isJsonMode(options)) throw new TunnelCliError(partial ? `${message} ${JSON.stringify(partial)}` : message, exit);
    process.exitCode = exit;
    return printJson({ status: 'error', action, error: { message, code: result?.code }, ...partial });
  }
  if (result == null) throw new Error(`No JSON result for ${action}. Check the server before retrying.`);
  const waiting = reportWaitingForUser({ json: options.json, wait: input.wait === true }, result.sessionStatus);
  if (isJsonMode(options)) return printJson({ status: waiting ? 'warning' : 'ok', action, result });
  process.stdout.write(`${JSON.stringify(result, null, isQuietMode(options) ? 0 : 2)}\n`);
}
