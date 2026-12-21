import { useCallback, useEffect, useRef, useState } from 'react';
import type { GitLogEntry } from '@/lib/api/types';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { useI18n } from '@/lib/i18n';
import { useGitStore } from '@/stores/useGitStore';
import { commitSelectionKey, useCommitSelectionStore } from '@/stores/useCommitSelectionStore';
import { useDebouncedValue } from './useDebouncedValue';
import { useRuntimeAPIs } from './useRuntimeAPIs';

type CommitHistory =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; commits: GitLogEntry[]; loadingMore?: boolean }
  | { key: string; status: 'error'; message: string };
const NO_COMMITS: GitLogEntry[] = [];
export interface CommitLogFilter {
  ref?: string;
  search?: string;
  author?: string;
  since?: string;
  file?: string;
}
const DEFAULT_FILTER: CommitLogFilter = {};

export function useCommitLogFilterDraft(filter: CommitLogFilter, onFilter: (next: CommitLogFilter) => void) {
  const [edits, setEdits] = useState<CommitLogFilter | null>(null);
  const draft = edits ?? filter;
  const debounced = useDebouncedValue(edits, 300);
  useEffect(() => {
    if (!debounced || debounced !== edits) return;
    setEdits(null);
    onFilter({ ...debounced, ref: filter.ref });
  }, [debounced, edits, filter.ref, onFilter]);
  const reset = () => {
    setEdits(null);
    onFilter({ ref: filter.ref });
  };
  return { draft, setEdits, reset };
}

export function useCommitComparison(directory: string | null, branch: string | null, enabled: boolean, preferredHash?: string, maxCount = 50, allRefs = false) {
  const { git } = useRuntimeAPIs();
  const { t } = useI18n();
  const runtimeKey = useGitStore((state) => state.runtimeKey);
  const scope = commitSelectionKey(directory ?? '', branch, runtimeKey);
  const [filterState, setFilterState] = useState<{ scope: string; filter: CommitLogFilter } | null>(null);
  const filter = filterState?.scope === scope && !preferredHash && !allRefs ? filterState.filter : DEFAULT_FILTER;
  const setFilter = useCallback((next: CommitLogFilter) => setFilterState({ scope, filter: next }), [scope]);
  const { ref, search, author, since, file } = filter;
  const key = ref || search || author || since || file
    ? JSON.stringify([scope, ref, search, author, since, file])
    : scope;
  const historyKey = allRefs ? `graph:${key}` : key;
  const selectedCommit = useCommitSelectionStore((state) => state.selections.get(key) ?? null);
  const selectCommit = useCommitSelectionStore((state) => state.select);
  const [history, setHistory] = useState<CommitHistory | null>(null);
  const requestId = useRef(0);
  const preferredHashRef = useRef(preferredHash);
  preferredHashRef.current = preferredHash;
  const refresh = useCallback(async () => {
    if (!directory || !enabled) return;
    const id = ++requestId.current;
    const requestRuntime = getRuntimeKey();
    setHistory((previous) => (previous?.key === historyKey && previous.status === 'ready'
      ? { ...previous, loadingMore: true }
      : { key: historyKey, status: 'loading' }));
    try {
      const to = ref || (branch && branch !== 'HEAD' ? `refs/heads/${branch}` : 'HEAD');
      if (!git.getGitLog) {
        setHistory({ key: historyKey, status: 'error', message: t('commitComparison.loadError') });
        return;
      }
      const result = await git.getGitLog(directory, {
        maxCount, ...(allRefs || to === 'all' ? { all: true } : { to }),
        search, author, file, since: since ? new Date(since + 'T00:00:00').toISOString() : undefined,
      });
      if (requestId.current !== id || getRuntimeKey() !== requestRuntime) return;
      const commits = result.all.slice(0, maxCount);
      setHistory({ key: historyKey, status: 'ready', commits });
      const previous = useCommitSelectionStore.getState().selections.get(key);
      if (!previous || !commits.some((entry) => entry.hash === previous.hash)) {
        const graphHead = allRefs ? commits.find((commit) => /(?:^|, )HEAD(?: -> |,|$)/.test(commit.refs)) : undefined;
        const initial = preferredHashRef.current
          ? commits.find((commit) => commit.hash === preferredHashRef.current)
          : graphHead ?? commits[0];
        if (initial) selectCommit(key, initial);
      }
    } catch (error) {
      if (requestId.current !== id || getRuntimeKey() !== requestRuntime) return;
      setHistory({ key: historyKey, status: 'error', message: error instanceof Error ? error.message : t('commitComparison.loadError') });
    }
  }, [allRefs, branch, directory, enabled, git, historyKey, key, maxCount, selectCommit, t, ref, search, author, since, file]);

  useEffect(() => {
    if (preferredHash) setFilterState(null);
  }, [preferredHash]);

  useEffect(() => {
    void refresh();
    return () => { requestId.current += 1; };
  }, [refresh]);

  const current = history?.key === historyKey ? history : null;
  return {
    filter,
    setFilter,
    selectedCommit: current?.status === 'ready' ? current.commits.find((entry) => entry.hash === selectedCommit?.hash) ?? null : selectedCommit,
    commits: current?.status === 'ready' ? current.commits : NO_COMMITS,
    loading: enabled && (!current || current.status === 'loading' || (current.status === 'ready' && current.loadingMore === true)),
    hasMore: current?.status === 'ready' && current.commits.length >= maxCount,
    error: current?.status === 'error' ? current.message : null,
    refresh,
    select: (commit: GitLogEntry) => selectCommit(key, commit),
  };
}
