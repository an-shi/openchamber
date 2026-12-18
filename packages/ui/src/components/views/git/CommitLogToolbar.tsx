import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useCommitLogFilterDraft, type CommitLogFilter } from '@/hooks/useCommitComparison';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { branchRefLabel } from './baseBranch';

interface LogBranchesProps {
  branches: readonly string[];
  current: string | null;
  selected?: string;
  onSelect: (ref?: string) => void;
}

export function LogBranches({ branches, current, selected, onSelect }: LogBranchesProps) {
  const { t } = useI18n();
  const [search, setSearch] = React.useState('');
  const [localOpen, setLocalOpen] = React.useState(true);
  const [remoteOpen, setRemoteOpen] = React.useState(true);
  const term = search.trim().toLowerCase();
  const matches = branches.filter((name) => name !== 'HEAD' && branchRefLabel(name).toLowerCase().includes(term));

  const row = (label: string, ref?: string) => (
    <button
      key={ref ?? 'HEAD'}
      type="button"
      title={label}
      aria-pressed={ref === selected}
      className={cn(
        'flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-start typography-ui-label hover:bg-interactive-hover',
        ref && ref !== 'all' && 'ps-5',
        ref === selected && 'bg-interactive-selection text-interactive-selection-foreground',
      )}
      onClick={() => onSelect(ref)}
    >
      <Icon name={ref === 'all' ? 'git-merge' : 'git-branch'} className="size-3.5 shrink-0" />
      <span className="truncate" dir="auto">{label}</span>
    </button>
  );

  const section = (remote: boolean, open: boolean, toggle: () => void) => {
    const entries = matches.filter((name) => name.startsWith('remotes/') === remote);
    if (!entries.length) return null;
    const expanded = open || Boolean(term);
    return (
      <>
        <button
          type="button"
          aria-expanded={expanded}
          className="mt-1 flex h-7 w-full items-center gap-1 rounded-md px-1 text-start typography-meta font-medium text-muted-foreground hover:bg-interactive-hover"
          onClick={toggle}
          disabled={Boolean(term)}
        >
          <Icon name={expanded ? 'arrow-down-s' : 'arrow-right-s'} className={cn('size-4 shrink-0', !expanded && 'rtl:rotate-180')} />
          <span className="truncate">{t(remote ? 'gitView.branch.remoteBranches' : 'gitView.branch.localBranches')}</span>
        </button>
        {expanded && entries.map((name) => row(branchRefLabel(name), remote ? `refs/${name}` : `refs/heads/${name}`))}
      </>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col" role="group" aria-label={t('gitView.branch.selectBranch')}>
      <div className="shrink-0 p-2">
        <Input inputSize="compact" value={search} type="search" onChange={(e) => setSearch(e.target.value)}
          placeholder={t('gitView.branch.searchPlaceholder')} aria-label={t('gitView.branch.searchPlaceholder')} />
      </div>
      <ScrollableOverlay outerClassName="min-h-0 flex-1" className="px-1.5 pb-2" disableHorizontal>
        {!term && row(current && current !== 'HEAD' ? `HEAD · ${current}` : 'HEAD')}
        {!term && row(t('gitView.history.allBranches'), 'all')}
        {section(false, localOpen, () => setLocalOpen(!localOpen))}
        {section(true, remoteOpen, () => setRemoteOpen(!remoteOpen))}
        {term && !matches.length && <p className="p-2 typography-meta text-muted-foreground">{t('gitView.branch.empty')}</p>}
      </ScrollableOverlay>
    </div>
  );
}

export function CommitLogToolbar({ branchPicker, filter, onFilter, onRefresh, loading }: {
  branchPicker?: LogBranchesProps;
  filter: CommitLogFilter;
  onFilter: (next: CommitLogFilter) => void;
  onRefresh: () => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [expanded, setExpanded] = React.useState(Boolean(filter.author || filter.file || filter.since));
  const { draft, setEdits, reset } = useCommitLogFilterDraft(filter, onFilter);
  const filterLabel = [t('gitView.history.author'), t('gitView.history.since'), t('gitView.history.filePath')].join(' · ');
  const active = Boolean(filter.author || filter.since || filter.file);
  return (
    <div className="shrink-0 border-b border-edge-muted p-2">
      <div className="flex min-w-0 items-center gap-1">
        {branchPicker && (
          <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 max-w-[30%] shrink-0 gap-1 px-1.5" aria-label={t('gitView.branch.selectBranch')}>
                <Icon name="git-branch" className="size-3.5 shrink-0" />
                <span dir="auto" className="truncate">{filter.ref === 'all' ? t('gitView.history.allBranches') : branchRefLabel(filter.ref ?? 'HEAD')}</span>
                <Icon name="arrow-down-s" className="size-3 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="h-[min(60dvh,22rem)] w-60 p-0" onKeyDown={(event) => {
              if (event.key !== 'Escape') event.stopPropagation();
            }}>
              <LogBranches {...branchPicker} onSelect={(ref) => {
                branchPicker.onSelect(ref);
                setOpen(false);
              }} />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Icon name="search" className="pointer-events-none absolute inset-s-2.5 size-3.5 text-muted-foreground" />
          <Input inputSize="compact" type="search" value={draft.search ?? ''} className="ps-8"
            onChange={(e) => setEdits({ ...draft, search: e.target.value })}
            placeholder={t('gitView.history.query')} aria-label={t('gitView.history.query')} />
        </div>
        <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} aria-label={filterLabel} title={filterLabel}
          className={cn('h-7 shrink-0 gap-1 px-1.5', (expanded || active) && 'bg-interactive-selection text-interactive-selection-foreground')}
          onClick={() => setExpanded(!expanded)}>
          <Icon name="filter-3" className="size-4" />
          <span className="hidden @[34rem]:inline">{filterLabel}</span>
        </Button>
        <Button type="button" variant="ghost" size="sm" className="size-7 shrink-0 p-0 text-muted-foreground"
          aria-label={t('gitView.history.refresh')} title={t('gitView.history.refresh')} onClick={onRefresh} disabled={loading}>
          <Icon name="refresh" className={cn('size-4', loading && 'animate-spin')} />
        </Button>
      </div>
      {expanded && (
        <div className="mt-1.5 flex flex-wrap items-end gap-1.5">
          {(['author', 'since', 'file'] as const).map((field) => (
            <label key={field} className="min-w-24 flex-1 space-y-0.5 typography-micro text-muted-foreground">
              <span>{t(field === 'file' ? 'gitView.history.filePath' : field === 'author' ? 'gitView.history.author' : 'gitView.history.since')}</span>
              <Input inputSize="compact" type={field === 'since' ? 'date' : 'search'} dir={field === 'file' ? 'ltr' : undefined}
                value={draft[field] ?? ''} onChange={(e) => setEdits({ ...draft, [field]: e.target.value })} />
            </label>
          ))}
          <Button type="button" variant="ghost" size="sm" className="h-7 px-1.5" onClick={reset}>{t('gitView.common.reset')}</Button>
        </div>
      )}
    </div>
  );
}
