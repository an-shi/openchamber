import { afterEach, expect, test } from 'bun:test';
import { analyzeCommands } from './analysis';
import type { ProjectScan } from './discovery';
import { projectRunScope, readAnalysis } from './savedAnalysis';

const originalFetch = globalThis.fetch;
const signal = new AbortController().signal;
const project = projectRunScope('local', { id: 'demo', path: '/demo' }, '/demo', []);
const scan: ProjectScan = {
  types: ['Node.js', 'Go'],
  commands: [
    { kind: 'other', folder: 'web', entry: 'sandbox', command: 'pnpm run sandbox' },
    { kind: 'test', folder: 'web', entry: 'test', command: 'pnpm run test' },
    { kind: 'start', folder: 'cli', entry: 'main.go', command: 'go run .' },
    { kind: 'other', folder: 'web', entry: 'inspect', command: 'pnpm run inspect' },
  ],
  partial: false,
};

afterEach(() => { globalThis.fetch = originalFetch; });

test('AI ranks real entries by ID, cannot supply shell text, and leaves other modules runnable', async () => {
  let request = '';
  let url = '';
  const selection = { type: 'Node.js + Go', start: [0, 0, 99], test: [1], build: [], other: [], command: 'unexpected' };
  globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
    url = String(input);
    request = String(init?.body);
    return Response.json({ text: '```json\n' + JSON.stringify(selection) + '\n```' });
  }, originalFetch);
  const result = await analyzeCommands(scan, project, signal);
  expect(url.endsWith('/api/small-model/generate')).toBe(true);
  expect(request).toContain('sandbox');
  expect(request).not.toContain('pnpm run sandbox');
  expect(result.local).toBe(false);
  expect(readAnalysis(project.key)).toEqual(result);
  expect(result.types).toEqual(['Node.js + Go']);
  expect(result.commands.map(({ kind, command }) => [kind, command])).toEqual([
    ['start', 'pnpm run sandbox'], ['test', 'pnpm run test'], ['start', 'go run .'],
  ]);
});

test('unavailable, malformed or unrelated model responses fall back to the local list', async () => {
  for (const response of [
    Response.json({}, { status: 503 }),
    Response.json({ text: 'Failed' }),
    Response.json({ text: JSON.stringify({ type: 'App', start: [80], test: [], build: [], other: [] }) }),
    Response.json({ text: JSON.stringify({ type: 'App', start: ['made up command'], test: [], build: [], other: [] }) }),
  ]) {
    globalThis.fetch = Object.assign(async () => response, originalFetch);
    expect(await analyzeCommands(scan, project, signal)).toEqual({ ...scan, local: true });
  }
});

test('a refusal or cancellation cannot be mistaken for an offline model', async () => {
  globalThis.fetch = Object.assign(async () => Response.json({}, { status: 503 }), originalFetch);
  await analyzeCommands(scan, project, signal);
  expect(readAnalysis(project.key)?.commands).toEqual(scan.commands);
  globalThis.fetch = Object.assign(async () => Response.json({}, { status: 403 }), originalFetch);
  await expect(analyzeCommands(scan, project, signal)).rejects.toThrow('access denied');
  expect(readAnalysis(project.key)).toBeUndefined();
  const controller = new AbortController();
  globalThis.fetch = Object.assign(async () => {
    controller.abort();
    return Response.json({});
  }, originalFetch);
  await expect(analyzeCommands(scan, project, controller.signal)).rejects.toThrow();
  expect(readAnalysis(project.key)).toBeUndefined();
});
