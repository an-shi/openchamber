import { afterEach, expect, test } from 'bun:test';
import { useTerminalStore } from '@/stores/useTerminalStore';
import { analyzeCommands } from './analysis';
import { findProjectCommand, type ProjectCommand, type ProjectScan } from './discovery';
import { commandEvidence, failureEvidence, repairCommand } from './repair';
import { projectRunScope, readAnalysis, saveAnalysis } from './savedAnalysis';

const originalFetch = globalThis.fetch;
const signal = new AbortController().signal;
const project = projectRunScope('local', { id: 'repair', path: '/demo' }, '/demo', []);
const boot: ProjectCommand = { folder: 'api', entry: 'App.java', command: './mvnw spring-boot:run "-Dspring-boot.run.main-class=demo.App"', kind: 'start' };
const testTask: ProjectCommand = { folder: 'api', entry: 'pom.xml', command: './mvnw test', kind: 'test' };
const other = { ...boot, folder: 'web' };
const saved = { types: ['Spring Boot'], commands: [boot, testTask, other], local: false, partial: false };
const system = { ...boot, command: boot.command.replace('./mvnw', 'mvn') };
const scan: ProjectScan = { types: saved.types, commands: [system, { ...testTask, command: 'mvn test' }, other], partial: false };
const error = failureEvidence('private-data\n\u001b[31mCould not find or load main class org.apache.maven.wrapper.MavenWrapperMain\u001b[0m', 1);
const repair = { category: 'command', replacement: 0, advice: 'Use system Maven.', command: 'echo injected' };

afterEach(() => { globalThis.fetch = originalFetch; });

test('diagnosis keeps the exit code of a silent command and releases its snapshot subscription', async () => {
  const store = useTerminalStore.getState();
  const cwd = '/demo/silent';
  const tabId = store.createTab(cwd);
  store.setTabSessionId(cwd, tabId, tabId, { mode: 'command' });
  let subscribed = false;
  try {
    const result = await commandEvidence({
      connect(_id, handlers) {
        subscribed = true;
        handlers.onEvent({ type: 'snapshot', mode: 'command', data: '', status: 'exited', exitCode: 2 });
        return { close() { subscribed = false; } };
      },
    }, cwd, tabId, signal);
    expect(result).toMatchObject({ hasOutput: false, exitCode: 2 });
    expect(subscribed).toBe(false);
  } finally {
    store.removeDirectory(cwd);
  }
});

test('repair shares only error labels and corrects the same module’s stale wrapper tasks across chats', async () => {
  saveAnalysis(project.key, saved);
  let request = '';
  globalThis.fetch = Object.assign(async (_input: RequestInfo | URL, init?: RequestInit) => {
    request = String(init?.body);
    return Response.json({ text: JSON.stringify(repair) });
  }, originalFetch);
  const result = await repairCommand(scan, project, signal, boot, error);
  expect(request).toContain('MavenWrapperMain');
  expect(request).not.toContain('private-data');
  expect(request).not.toContain('Could not find');
  expect(request).not.toContain('demo.App');
  expect(result.category).toBe('fixed');
  expect(readAnalysis(project.key)?.commands.map((item) => item.command)).toEqual(scan.commands.map((item) => item.command));
});

test('repair preserves the fully qualified Java class when filenames are identical', async () => {
  const second = { ...boot, command: boot.command.replace('demo.App', 'other.App') };
  const different = { ...system, command: system.command.replace('demo.App', 'other.App') };
  saveAnalysis(project.key, { ...saved, commands: [second, boot] });
  globalThis.fetch = Object.assign(async () => Response.json({ text: JSON.stringify(repair) }), originalFetch);
  const result = await repairCommand({ ...scan, commands: [different, system] }, project, signal, boot, error);
  expect(result.replacement).toEqual(system);
  expect(readAnalysis(project.key)?.commands.map((item) => item.command)).toEqual([different.command, system.command]);
});

test('a relative import failure can switch a nested Python script to its exact module', async () => {
  const script = { ...boot, entry: 'worker/cli.py', command: 'python worker/cli.py', packageScript: true };
  const before = { ...saved, types: ['Python'], commands: [script] };
  saveAnalysis(project.key, before);
  const evidence = failureEvidence('ImportError: attempted relative import with no known parent package');
  globalThis.fetch = Object.assign(async () => Response.json({ text: JSON.stringify(repair) }), originalFetch);
  const fixed = (await repairCommand(before, project, signal, script, evidence)).replacement;
  expect(fixed?.command).toBe('python -m worker.cli');
  expect(fixed && findProjectCommand(before, fixed)).toEqual(fixed);
  expect(findProjectCommand(before, { ...script, command: 'python -m other.cli' })).toBeUndefined();
  globalThis.fetch = Object.assign(async () => Response.json({}, { status: 503 }), originalFetch);
  expect((await analyzeCommands(before, project, signal)).commands[0].command).toBe('python -m worker.cli');
  expect((await analyzeCommands({ ...before, commands: [] }, project, signal)).commands).toEqual([]);
});

test('a failing but present wrapper has a system alternative that still requires a fresh matching launcher', async () => {
  saveAnalysis(project.key, saved);
  globalThis.fetch = Object.assign(async () => Response.json({ text: JSON.stringify(repair) }), originalFetch);
  expect((await repairCommand(saved, project, signal, boot, error)).replacement).toEqual(system);
  expect(findProjectCommand(saved, system)).toEqual(system);
  expect(findProjectCommand({ ...saved, commands: [other] }, system)).toBeUndefined();
  expect(findProjectCommand(saved, { ...system, command: system.command + ' && echo bad' })).toBeUndefined();
  globalThis.fetch = Object.assign(async () => Response.json({}, { status: 503 }), originalFetch);
  await analyzeCommands(scan, project, signal);
  const restored = await analyzeCommands(saved, project, signal);
  expect(restored.commands[0].command).toBe(system.command);
  expect(restored.commands[1].command).toBe('mvn test');
});

test('project failures are advice only even if the model suggests changing a command', async () => {
  saveAnalysis(project.key, saved);
  const evidence = failureEvidence('Error: listen EADDRINUSE: address already in use');
  expect(evidence.projectErrors).toEqual(['EADDRINUSE']);
  const advice = { category: 'project', replacement: null, advice: 'Check the port.' };
  globalThis.fetch = Object.assign(async () => Response.json({ text: JSON.stringify(advice) }), originalFetch);
  expect(await repairCommand(scan, project, signal, boot, evidence)).toMatchObject({ category: 'project', advice: advice.advice });
  globalThis.fetch = Object.assign(async () => Response.json({ text: JSON.stringify(repair) }), originalFetch);
  expect((await repairCommand(scan, project, signal, boot, evidence)).replacement).toBeUndefined();
  expect(readAnalysis(project.key)).toEqual(saved);
});

test('no logs, invalid choices, offline models and obsolete repairs cannot override newer results', async () => {
  saveAnalysis(project.key, saved);
  const empty = failureEvidence('');
  expect(empty.hasOutput).toBe(false);
  for (const response of [
    Response.json({ text: JSON.stringify({ ...repair, replacement: 1 }) }),
    Response.json({ text: JSON.stringify(repair) }),
    Response.json({ text: 'not json' }),
    Response.json({}, { status: 503 }),
  ]) {
    globalThis.fetch = Object.assign(async () => response, originalFetch);
    expect((await repairCommand(saved, project, signal, boot, empty)).replacement).toBeUndefined();
    expect(readAnalysis(project.key)).toEqual(saved);
  }
  globalThis.fetch = Object.assign(async () => {
    saveAnalysis(project.key, { ...saved, commands: [other] });
    return Response.json({ text: JSON.stringify(repair) });
  }, originalFetch);
  expect((await repairCommand(scan, project, signal, boot, error)).replacement).toBeUndefined();
  expect(readAnalysis(project.key)?.commands).toEqual([other]);
});

test('cancelling a repair preserves the list and an explicit refusal clears it', async () => {
  saveAnalysis(project.key, saved);
  const controller = new AbortController();
  globalThis.fetch = Object.assign(async () => {
    controller.abort();
    return Response.json({ text: JSON.stringify(repair) });
  }, originalFetch);
  await expect(repairCommand(scan, project, controller.signal, boot, error)).rejects.toThrow();
  expect(readAnalysis(project.key)).toEqual(saved);
  globalThis.fetch = Object.assign(async () => Response.json({}, { status: 403 }), originalFetch);
  await expect(repairCommand(scan, project, signal, boot, error)).rejects.toThrow('access denied');
  expect(readAnalysis(project.key)).toBeUndefined();
});
