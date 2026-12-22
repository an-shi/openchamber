import { expect, test } from 'bun:test';
import { getSafeStorage } from '@/stores/utils/safeStorage';
import { commandKey, findProjectCommand } from './discovery';
import { projectRunScope, readAnalysis, readLogTabs, saveAnalysis, saveLogTab, type Analysis } from './savedAnalysis';

const alpha = { id: 'alpha', path: 'C:/work/alpha' };
const result: Analysis = {
  types: ['Node.js + Go'], local: false, partial: false,
  commands: [{ kind: 'test', folder: 'web', entry: 'test', command: 'npm run test' }],
};

test('new chats recover the last analysis of their project and checkout only', () => {
  const { key } = projectRunScope('local', alpha, alpha.path, []);
  expect(readAnalysis(key)).toBeUndefined();
  saveAnalysis(key, result);
  const testKey = commandKey(result.commands[0]);
  saveLogTab(key, result, testKey, 'alpha-tab');
  const chat = projectRunScope('local', alpha, 'c:\\work\\alpha\\web\\', []);
  expect(chat.directory).toBe(alpha.path);
  expect(readAnalysis(chat.key)).toEqual(result);
  expect(readLogTabs(chat.key)[testKey]).toBe('alpha-tab');
  const beta = { id: 'beta', path: 'C:/work/beta' };
  const other = projectRunScope('local', beta, beta.path, []);
  expect(readAnalysis(other.key)).toBeUndefined();
  expect(readLogTabs(other.key)).toEqual({});
  saveAnalysis(other.key, { ...result, types: ['Go'], local: true });
  expect(readAnalysis(projectRunScope('remote', alpha, alpha.path, []).key)).toBeUndefined();
  const tree = { path: alpha.path + '/trees/one', branch: 'one', label: 'one', projectDirectory: alpha.path };
  const checkout = projectRunScope('local', alpha, tree.path, [tree]);
  expect(checkout.directory).toBe(tree.path);
  expect(readAnalysis(checkout.key)).toBeUndefined();
  const api = { id: 'api', path: '/repo/api' };
  const feature = { ...tree, projectDirectory: '/repo', path: '/feature' };
  expect(projectRunScope('local', api, '/feature/api', [feature]).directory).toBe('/feature/api');
  expect(readAnalysis(key)).toEqual(result);
  expect(readAnalysis(other.key)?.types).toEqual(['Go']);
});

test('an incomplete refresh preserves prior commands, a completed empty scan clears them', () => {
  const key = projectRunScope('local', { ...alpha, id: 'refresh' }, alpha.path, []).key;
  saveAnalysis(key, result);
  const build = { ...result.commands[0], entry: 'build', command: 'npm run build' };
  saveAnalysis(key, { ...result, commands: [build], partial: true });
  expect(readAnalysis(key)).toEqual({ ...result, partial: true, commands: [build, ...result.commands] });
  saveAnalysis(key, { ...result, commands: [] });
  expect(readAnalysis(key)?.commands).toEqual([]);
});

test('only an exact match from the current module can launch a restored command', () => {
  const [item] = result.commands;
  expect(findProjectCommand(result, { ...item, kind: 'other' })).toEqual(item);
  expect(findProjectCommand(result, { ...item, folder: 'api' })).toBeUndefined();
  expect(findProjectCommand(result, { ...item, command: 'npm run renamed' })).toBeUndefined();
  expect(findProjectCommand(result, { ...item, command: 'npm run test && echo injected' })).toBeUndefined();
});

test('broken saved data cannot restore a command outside the project', () => {
  const key = projectRunScope('local', { ...alpha, id: 'invalid' }, alpha.path, []).key;
  for (const raw of ['{', '{}', JSON.stringify({ ...result, commands: [{ ...result.commands[0], folder: '../other' }] })]) {
    getSafeStorage().setItem(key, raw);
    expect(readAnalysis(key)).toBeUndefined();
  }
});
