import React from 'react';
import { create } from 'zustand';
import { toast } from '@/components/ui';
import { useQueueActionScope } from '@/hooks/useQueueActionScope';
import { useRunInTerminal } from '@/hooks/useRunInTerminal';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import { useI18n } from '@/lib/i18n';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { useUIStore } from '@/stores/useUIStore';
import { commandDirectory, commandKey, discoverProject, type ProjectCommand } from './discovery';
import { runCommand, type CommandAction } from './runCommand';
import { readLogTabs, type Analysis, type ProjectRunScope } from './savedAnalysis';

type Pending = { command: string; action: CommandAction; logs: Record<string, string> };
const usePending = create<ReadonlyMap<string, Pending>>(() => new Map());

export function useCommandControls(project: ProjectRunScope, analysis: Analysis | undefined, show?: (cwd: string, tabId: string) => void) {
  const { key, directory } = project;
  const { t } = useI18n();
  const { files, terminal } = useRuntimeAPIs();
  const { run } = useRunInTerminal();
  const scope = useQueueActionScope(key);
  const pending = usePending((state) => state.get(key));
  const logs = React.useMemo(() => pending?.logs ?? (analysis ? readLogTabs(key) : {}), [key, pending, analysis]);

  const execute = async (action: CommandAction, item: ProjectCommand) => {
    const signal = scope.current;
    if (!analysis || !signal || signal.aborted || usePending.getState().has(key)) return;
    const command = commandKey(item);
    const current = captureRuntimeInstance();
    const active = () => current() && !signal.aborted;
    usePending.setState((state) => new Map(state).set(key, { command, action, logs }), true);
    try {
      const status = await runCommand({
        action, project, item, tabId: logs[command], terminal, current, signal,
        exitMessage: t('terminalView.stream.processExitedMessage', { exitCodeSegment: '', signalSegment: '' }),
        scan: () => discoverProject(files, directory, signal),
        launch: (cwd, command) => run({ directory: cwd, command, shell: useUIStore.getState().terminalShell }),
      });
      if (!active()) return;
      if (status === 'missing') toast.error(t('projectRun.commandMissing'));
      else if (status === 'disconnected') toast.error(t('terminalView.error.cannotConnect'));
      else if (status === 'unavailable') toast.error(t('terminalView.error.sessionEnded'));
      else if (status === 'started' || status === 'running') {
        const tabId = readLogTabs(key)[command];
        if (tabId) show?.(commandDirectory(directory, item.folder), tabId);
      }
    } catch {
      if (active()) toast.error(t(action === 'stop' ? 'chat.toolPart.background.stopFailed'
        : action === 'restart' ? 'terminalView.error.restartFailed' : 'projectRun.failed'));
    } finally {
      const next = new Map(usePending.getState());
      next.delete(key);
      usePending.setState(next, true);
    }
  };
  return { logs, pending, execute };
}
