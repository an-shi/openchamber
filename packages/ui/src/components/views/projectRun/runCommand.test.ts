import { afterEach, expect, test } from 'bun:test';
import { updateCommandLifecycle } from '@/hooks/useCommandTerminalTab';
import { useTerminalStore } from '@/stores/useTerminalStore';
import { commandKey } from './discovery';
import { runCommand } from './runCommand';
import { clearAnalysis, readLogTabs, saveAnalysis, saveLogTab, type Analysis } from './savedAnalysis';

const project = { directory: '/demo', key: 'project-command-test' };
const cwd = '/demo/web';
const analysis: Analysis = {
  commands: [{ folder: 'web', entry: 'dev', kind: 'start', command: 'npm run dev' }],
  types: ['Node.js'], partial: false, local: false,
};
const item = analysis.commands[0];
const key = commandKey(item);
const store = useTerminalStore.getState();
const tabs = () => store.getDirectoryState(cwd)?.tabs;
const session = { sessionId: 'old', mode: 'command', status: 'running', purpose: { type: 'terminal' }, cwd, createdAt: null } as const;

function fixture() {
  const calls: string[] = [];
  const tabId = store.createTab(cwd, session.sessionId);
  store.setTabSessionId(cwd, tabId, tabId, { mode: 'command' });
  saveAnalysis(project.key, analysis);
  saveLogTab(project.key, analysis, key, tabId);
  const controller = new AbortController();
  const request: Parameters<typeof runCommand>[0] = {
    project, item, action: 'restart', tabId, exitMessage: '\r\n[exited]', signal: controller.signal,
    current: () => true,
    scan: async () => { calls.push('scan'); return analysis; },
    terminal: {
      listSessions: async () => [session],
      connect(id, handlers) {
        handlers.onEvent({ type: 'snapshot', mode: 'command', data: 'ready ' + id });
        return { close() {} };
      },
      close: async (id, dir) => { calls.push('stop ' + dir + ' ' + id); },
    },
    launch: async (dir, command) => {
      calls.push('run ' + dir + ' ' + command);
      return store.createTab(dir, 'new');
    },
  };
  return { calls, request, controller };
}

afterEach(() => {
  store.removeDirectory(cwd);
  clearAnalysis(project.key);
});

test('stop keeps the last server log after a reload and touches only the linked command', async () => {
  const { calls, request } = fixture();
  store.createTab(cwd, 'other');
  store.setTabSessionId(cwd, 'other', 'other', { mode: 'command' });
  await runCommand({ ...request, action: 'stop' });
  expect(calls).toEqual(['stop /demo/web old']);
  expect(tabs()?.map((tab) => tab.lifecycle)).toEqual(['exited', 'running']);
  expect(store.getBuffer(cwd, 'old').chunks.map((chunk) => chunk.data).join('')).toBe('ready old\r\n[exited]');
  expect(readLogTabs(project.key)[key]).toBe('old');
});

test('restart verifies the entry, awaits termination and moves the log link to the new tab', async () => {
  const { calls, request } = fixture();
  request.terminal.close = async () => { await Promise.resolve(); calls.push('closed'); };
  await runCommand(request);
  expect(calls).toEqual(['scan', 'closed', 'run /demo/web npm run dev']);
  expect(tabs()?.map((tab) => tab.id)).toEqual(['new']);
  expect(readLogTabs(project.key)[key]).toBe('new');
});

test('a running list from before stop cannot reattach a stopped session and clear its log', async () => {
  const { request } = fixture();
  store.setTabSessionId(cwd, 'old', null);
  updateCommandLifecycle(cwd, 'old', [session]);
  expect(tabs()?.[0].lifecycle).toBe('running');
  await runCommand({ ...request, action: 'stop' });
  updateCommandLifecycle(cwd, 'old', [session]);
  expect(tabs()?.[0]).toMatchObject({ terminalSessionId: null, lifecycle: 'exited' });
  updateCommandLifecycle(cwd, 'old', []);
  expect(store.getBuffer(cwd, 'old').chunks[0].data).toBe('ready old');
});

test('a missing script and a rejected stop both leave the running service alone', async () => {
  const { calls, request } = fixture();
  expect(await runCommand({ ...request, scan: async () => ({ ...analysis, commands: [] }) })).toBe('missing');
  request.terminal.close = async () => { throw new Error('offline'); };
  await expect(runCommand(request)).rejects.toThrow('offline');
  expect(calls).toEqual(['scan']);
  expect(tabs()?.[0].lifecycle).toBe('running');
});

test('a failed replacement leaves the stopped tab and its log available for diagnosis', async () => {
  const { request } = fixture();
  await runCommand({ ...request, launch: async () => null });
  expect(tabs()).toMatchObject([{ id: 'old', lifecycle: 'exited', terminalSessionId: null }]);
  expect(readLogTabs(project.key)[key]).toBe('old');
  expect(store.getBuffer(cwd, 'old').chunks.map((chunk) => chunk.data).join('')).toContain('ready old');
});

test('an unavailable snapshot preserves the service even if the tab has older output', async () => {
  const { request, calls } = fixture();
  store.setTabSessionId(cwd, 'old', null);
  request.terminal.connect = (_, handlers) => {
    handlers.onEvent({ type: 'reconnecting', attempt: 1, maxAttempts: 2 });
    return { close() {} };
  };
  expect(await runCommand({ ...request, action: 'stop' })).toBe('disconnected');
  expect(calls).toEqual([]);
  store.appendToBuffer(cwd, 'old', 'ready');
  expect(await runCommand(request)).toBe('disconnected');
  expect(calls).toEqual(['scan']);
  expect(store.getBuffer(cwd, 'old').chunks[0].data).toBe('ready');
});

test('a toolbar left open through a command repair cannot restart the superseded launcher', async () => {
  const { request, calls } = fixture();
  saveAnalysis(project.key, { ...analysis, commands: [{ ...item, command: 'npm run serve' }] });
  expect(await runCommand(request)).toBe('missing');
  expect(calls).not.toContain('stop /demo/web old');
  expect(tabs()?.[0].lifecycle).toBe('running');
});

test('run adopts a live command after hydration instead of starting a duplicate', async () => {
  const { calls, request } = fixture();
  store.setTabSessionId(cwd, 'old', null);
  expect(await runCommand({ ...request, action: 'run' })).toBe('running');
  expect(tabs()?.[0].terminalSessionId).toBe('old');
  expect(calls).toEqual(['scan']);
});

test('a different directory, an interactive shell or an action session cannot be stopped from the command row', async () => {
  const { calls, request } = fixture();
  for (const entry of [
    { ...session, cwd: '/other' },
    { ...session, mode: 'interactive' as const },
    { ...session, purpose: { type: 'project-action' as const, actionId: 'server', executionId: 'old' } },
  ]) {
    request.terminal.listSessions = async () => [entry];
    expect(await runCommand({ ...request, action: 'stop' })).toBe('unavailable');
  }
  expect(calls).toEqual([]);
});

test('switching projects or replacing the log link during a scan cancels the restart', async () => {
  const { request, controller, calls } = fixture();
  await runCommand({ ...request, scan: async () => { controller.abort(); return analysis; } });
  await runCommand({ ...request, signal: new AbortController().signal, scan: async () => {
    saveLogTab(project.key, analysis, key, 'other');
    return analysis;
  } });
  expect(calls).toEqual([]);
  expect(readLogTabs(project.key)[key]).toBe('other');
});
