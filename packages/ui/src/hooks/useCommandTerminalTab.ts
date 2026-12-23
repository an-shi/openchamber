import { useEffect } from 'react';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import type { TerminalServerSession } from '@/lib/api/types';
import { observeTerminalSessions } from '@/lib/terminalSessionObserver';
import { commandTab } from '@/stores/terminalTab';
import { useTerminalStore } from '@/stores/useTerminalStore';

export function updateCommandLifecycle(cwd: string, id: string, sessions: readonly TerminalServerSession[]) {
  const store = useTerminalStore.getState();
  const tab = commandTab(store.getDirectoryState(cwd)?.tabs.find((entry) => entry.id === id));
  if (!tab || (!tab.terminalSessionId && store.getBuffer(cwd, id).chunks.length)) return;
  const session = sessions.find((entry) => entry.sessionId === id && entry.mode === 'command' && entry.purpose?.type === 'terminal');
  store.setTabLifecycle(cwd, id, session?.status ?? 'exited');
}

export function useCommandTerminalTab(cwd: string, tabId: string | undefined) {
  const { terminal } = useRuntimeAPIs();
  const tab = useTerminalStore((s) => tabId ? commandTab(s.getDirectoryState(cwd)?.tabs.find((item) => item.id === tabId)) : undefined);
  const id = tab?.id;
  useEffect(() => {
    if (!id) return;
    const store = useTerminalStore.getState();
    return observeTerminalSessions(terminal, cwd, store.captureStartedActionMutationRevisions, ({ sessions }) => {
      updateCommandLifecycle(cwd, id, sessions);
    });
  }, [terminal, cwd, id]);
  return tab;
}
