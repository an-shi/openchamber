import type { ComponentProps, ReactNode } from 'react';
import type { CommitLogFilter, useCommitComparison } from '@/hooks/useCommitComparison';
import type { GitLogEntry } from '@/lib/api/types';
import { useI18n } from '@/lib/i18n';
import { CommitListPanel, CommitSummary } from './CommitListPanel';
import { CommitLogToolbar, LogBranches } from './CommitLogToolbar';
import type { useCommitHistoryView } from './useCommitHistoryView';

type CommitLogPaneProps = Pick<ComponentProps<typeof CommitListPanel>,
  'actions' | 'branchDivider' | 'focusSelected' | 'onFocused' | 'onSelectCommit'
> & {
  isWide: boolean;
  history: ReturnType<typeof useCommitHistoryView>;
  comparison: ReturnType<typeof useCommitComparison>;
  currentBranch: string | null;
  branches: readonly string[];
  selectedCommit: GitLogEntry | null;
  onRefreshBranches: () => void;
  renderFiles: (hash: string) => ReactNode;
  selectPrompt: ReactNode;
};

export function CommitLogPane({
  isWide, history, comparison, currentBranch, branches, selectedCommit, onRefreshBranches, renderFiles, selectPrompt,
  actions, branchDivider, ...listProps
}: CommitLogPaneProps) {
  const { t } = useI18n();
  const { filter, loading, error, commits, hasMore } = comparison;
  const filterLog = (next: CommitLogFilter) => {
    history.resetCommitLimit();
    comparison.setFilter(next);
  };
  const branchPicker = {
    branches,
    current: currentBranch,
    selected: filter.ref,
    onSelect: (ref?: string) => filterLog({ ...filter, ref }),
  };
  const refresh = () => {
    void comparison.refresh();
    onRefreshBranches();
  };
  const list = (
    <CommitListPanel
      {...listProps}
      actions={actions}
      branchDivider={Object.values(filter).some(Boolean) ? null : branchDivider}
      graphMode={history.graphMode}
      commits={commits}
      selectedHash={selectedCommit?.hash ?? null}
      loading={loading}
      error={error}
      hasMore={hasMore}
      onLoadMore={history.loadMoreCommits}
      onRefresh={refresh}
      toolbar={(
        <CommitLogToolbar
          branchPicker={isWide ? undefined : branchPicker}
          filter={filter}
          onFilter={filterLog}
          onRefresh={refresh}
          loading={loading}
        />
      )}
    />
  );
  if (!isWide) return list;
  return (
    <div className="flex min-h-0 flex-1 overflow-hidden" role="group" aria-label={t('gitView.history.log')}>
      {!history.graphMode && (
        <div className="w-[18%] min-w-36 max-w-64 shrink-0 border-e border-edge-muted">
          <LogBranches {...branchPicker} />
        </div>
      )}
      {list}
      <div className="flex w-[27%] min-w-48 max-w-[30rem] shrink-0 flex-col border-s border-edge-muted">
        {selectedCommit ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col">{renderFiles(selectedCommit.hash)}</div>
            <CommitSummary commit={selectedCommit} actions={actions} />
          </>
        ) : selectPrompt}
      </div>
    </div>
  );
}
