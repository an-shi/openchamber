import { useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { normalizePath } from '@/lib/pathNormalization';
import type { ProjectRef } from '@/lib/projectContextApi';
import { checkoutHoldsDirectory, checkoutHoldsSubfolder, findWorktreeHoldingDirectory } from '@/lib/worktrees/worktreePaths';
import { getSafeSessionStorage, getSafeStorage } from '@/stores/utils/safeStorage';
import type { WorktreeMetadata } from '@/types/worktree';
import { commandKey, findProjectCommand, isProjectPath, maxCommands, pythonModule, systemRunner, type ProjectCommand, type ProjectScan } from './discovery';

const analysis = z.object({
  types: z.array(z.string().max(120)).max(16),
  local: z.boolean(),
  partial: z.boolean(),
  commands: z.array(z.object({
    kind: z.enum(['start', 'test', 'build', 'other']),
    folder: z.string().refine((path) => !path || isProjectPath(path)),
    entry: z.string().min(1),
    command: z.string().min(1),
    repaired: z.literal(true).optional(),
  })).max(maxCommands),
});
export type Analysis = z.infer<typeof analysis>;
export type ProjectRunScope = { key: string; directory: string };

export function projectRunScope(runtime: string, owner: ProjectRef, active: string, trees: Iterable<WorktreeMetadata>): ProjectRunScope {
  const root = normalizePath(owner.path) ?? owner.path;
  const path = normalizePath(active) ?? active;
  const tree = normalizePath(findWorktreeHoldingDirectory(trees, path)?.path);
  const nestedTree = tree && checkoutHoldsSubfolder(root, tree);
  const directory = !nestedTree && checkoutHoldsDirectory(root, path) ? root : path;
  return { directory, key: 'oc.project-run.v1.' + JSON.stringify([runtime, owner.id, root, directory]) };
}

function parseAnalysis(raw: string | null): Analysis | undefined {
  if (!raw) return;
  try {
    return analysis.safeParse(JSON.parse(raw)).data;
  } catch {
    return undefined;
  }
}

export function readAnalysis(key: string) {
  return parseAnalysis(getSafeStorage().getItem(key));
}

const listeners = new Set<() => void>();

function subscribeAnalysis(update: () => void) {
  listeners.add(update);
  window.addEventListener('storage', update);
  return () => {
    listeners.delete(update);
    window.removeEventListener('storage', update);
  };
}

export function useSavedAnalysis(key: string) {
  const raw = useSyncExternalStore(subscribeAnalysis, () => getSafeStorage().getItem(key));
  return useMemo(() => parseAnalysis(raw), [raw]);
}

function writeAnalysis(key: string, result?: Analysis) {
  if (result) getSafeStorage().setItem(key, JSON.stringify(result));
  else getSafeStorage().removeItem(key);
  for (const update of listeners) update();
}

export function withRepairs(key: string, scan: ProjectScan): ProjectScan {
  const fixed = readAnalysis(key)?.commands.filter((item) => item.repaired);
  if (!fixed?.length) return scan;
  const commands = scan.commands.map((item) => {
    const preferred = fixed.find((saved) => saved.entry === item.entry && saved.folder === item.folder && saved.command === item.command);
    if (preferred) return { ...item, repaired: true };
    const alternative = systemRunner(item) ?? pythonModule(item);
    if (!alternative || !fixed.some((saved) => saved.entry === item.entry && commandKey(saved) === commandKey(alternative))) return item;
    return { ...alternative, repaired: true };
  });
  return { ...scan, commands };
}

export function saveAnalysis(key: string, next: Analysis) {
  const previous = next.partial ? readAnalysis(key) : undefined;
  let result = analysis.parse(next);
  if (previous) {
    const seen = new Set(next.commands.map(commandKey));
    const retained = previous.commands.filter((item) => {
      const fallback = systemRunner(item) ?? pythonModule(item);
      return !seen.has(commandKey(item)) && !(fallback && seen.has(commandKey(fallback)));
    });
    result = {
      ...result,
      types: next.types.length ? next.types : previous.types,
      commands: [...result.commands, ...retained].slice(0, maxCommands),
    };
  }
  writeAnalysis(key, result);
  return result;
}

export function saveRepair(key: string, scan: ProjectScan, failed: ProjectCommand, candidate: ProjectCommand) {
  const latest = readAnalysis(key);
  const fresh = findProjectCommand(scan, candidate);
  const matches = (item: ProjectCommand) => commandKey(item) === commandKey(failed) && item.entry === failed.entry;
  if (!latest?.commands.some(matches) || !fresh || fresh.folder !== failed.folder) return;
  const switchWrapper = systemRunner(failed)?.command === fresh.command;
  const commands = new Map<string, Analysis['commands'][number]>();
  for (const item of latest.commands) {
    const sibling = switchWrapper && item.folder === failed.folder && item.command.split(' ')[0] === failed.command.split(' ')[0]
      ? systemRunner(item) : undefined;
    const replacement = matches(item) ? fresh : sibling && findProjectCommand(scan, sibling);
    const updated = replacement ? { ...replacement, kind: item.kind, repaired: true as const } : item;
    commands.set(commandKey(updated), updated);
  }
  const result = analysis.parse({ ...latest, commands: [...commands.values()] });
  writeAnalysis(key, result);
  return result;
}

export function clearAnalysis(key: string) {
  getSafeSessionStorage().removeItem(key);
  writeAnalysis(key);
}

const logTabs = z.record(z.string(), z.string());

export function readLogTabs(key: string): Record<string, string> {
  try {
    return logTabs.safeParse(JSON.parse(getSafeSessionStorage().getItem(key) ?? '{}')).data ?? {};
  } catch {
    return {};
  }
}

export function saveLogTab(key: string, result: Analysis, command: string, tabId: string) {
  const current = new Set(result.commands.map(commandKey));
  const tabs = Object.fromEntries(Object.entries(readLogTabs(key)).filter(([id]) => current.has(id)));
  tabs[command] = tabId;
  getSafeSessionStorage().setItem(key, JSON.stringify(tabs));
  return tabs;
}
