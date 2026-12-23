import type { TerminalAPI } from '@/lib/api/types';
import { normalizeTerminalDirectory } from '@/lib/pathNormalization';
import { terminalSnapshotSize } from '@/lib/terminalApi';
import { useTerminalStore } from '@/stores/useTerminalStore';
import { commandTab } from '@/stores/terminalTab';
import { commandSnapshot } from './commandSnapshot';
import { commandDirectory, commandKey, findProjectCommand, type ProjectCommand, type ProjectScan } from './discovery';
import { readAnalysis, readLogTabs, saveLogTab, type ProjectRunScope } from './savedAnalysis';

export type CommandAction = 'run' | 'stop' | 'restart';

export function commandLabel(item: ProjectCommand) {
  return item.folder ? item.folder + ' · ' + item.command : item.command;
}

type CommandRequest = {
  project: ProjectRunScope;
  item: ProjectCommand;
  action: CommandAction;
  tabId?: string;
  terminal: Pick<TerminalAPI, 'listSessions' | 'close' | 'connect'>;
  signal: AbortSignal;
  exitMessage: string;
  scan: () => Promise<ProjectScan>;
  launch: (cwd: string, command: string) => Promise<string | null>;
  current: () => boolean;
};

export async function runCommand({ project, item, action, tabId, terminal, scan, launch, current, signal, exitMessage }: CommandRequest) {
  const cwd = commandDirectory(project.directory, item.folder);
  const key = commandKey(item);
  const store = useTerminalStore.getState();
  const tab = () => commandTab(store.getDirectoryState(cwd)?.tabs.find((entry) => entry.id === tabId));
  const owns = () => current() && !signal.aborted && readLogTabs(project.key)[key] === tabId;
  const latest = () => {
    const analysis = readAnalysis(project.key);
    return analysis?.commands.some((entry) => entry.entry === item.entry && commandKey(entry) === key) ? analysis : undefined;
  };
  if (!owns()) return;

  const candidate = action === 'stop' ? undefined : findProjectCommand(await scan(), item);
  if (!owns()) return;
  if (action !== 'stop' && (!candidate || !latest())) return 'missing';

  if (tabId && tab()) {
    const sessions = await terminal.listSessions?.(cwd);
    if (!owns() || !tab()) return;
    const session = sessions?.find((entry) => entry.sessionId === tabId);
    if (session && (session.mode !== 'command' || session.purpose?.type !== 'terminal'
      || normalizeTerminalDirectory(session.cwd) !== normalizeTerminalDirectory(cwd))) return 'unavailable';
    const running = sessions ? session?.status === 'running' : tab()?.lifecycle === 'running';
    if (running && action === 'run') {
      store.setTabSessionId(cwd, tabId, tabId, { mode: 'command' });
      return 'running';
    }
    if (running) {
      const snapshot = await commandSnapshot(terminal, cwd, tabId, signal);
      if (!owns() || !tab()) return;
      if (action === 'restart' && !latest()) return 'missing';
      if (!snapshot) return 'disconnected';
      if (snapshot.data) store.replaceBuffer(cwd, tabId, snapshot.data, snapshot.sequence ?? 0, terminalSnapshotSize(snapshot));
      await terminal.close(tabId, cwd);
      if (!owns() || !tab()) return;
      store.appendToBuffer(cwd, tabId, exitMessage);
    }
    if ((!session || running) && tab()?.terminalSessionId) store.setTabSessionId(cwd, tabId, null);
    else store.setTabLifecycle(cwd, tabId, 'exited');
  } else if (action !== 'run') {
    return 'unavailable';
  }

  if (!candidate || !owns()) return;
  const analysis = latest();
  if (!analysis) return 'missing';
  const next = await launch(cwd, candidate.command);
  if (!next || !current()) return;
  store.setTabLabel(cwd, next, commandLabel(item));
  saveLogTab(project.key, analysis, key, next);
  if (action === 'restart' && tabId && tabId !== next && tab()?.lifecycle === 'exited') {
    if (tab()?.terminalSessionId) await terminal.close(tabId, cwd).catch(() => undefined);
    if (current() && tab()?.lifecycle === 'exited') store.closeTab(cwd, tabId);
  }
  return 'started';
}
