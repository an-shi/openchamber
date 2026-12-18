import React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CommitInput } from './CommitInput';
import { AIHighlightsBox } from './AIHighlightsBox';
import { ButtonTooltip } from '@/components/ui/action-toolbar';
import { useDeviceInfo } from '@/lib/device';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Icon } from "@/components/icon/Icon";
import { useI18n } from '@/lib/i18n';
import { useGitPanelInSpace } from '@/lib/spaces/useGitPanelInSpace';

type CommitAction = 'commit' | 'commitAndPush' | null;

interface CommitSectionProps {
  stagedCount: number;
  amending?: boolean;
  readingHead?: boolean;
  onToggleAmend?: () => void;
  commitMessage: string;
  onCommitMessageChange: (value: string) => void;
  generatedHighlights: string[];
  onInsertHighlights: (highlights: string[]) => void;
  onGenerateMessage: () => void;
  isGeneratingMessage: boolean;
  onCommit: (origin?: HTMLElement) => void;
  onCommitAndPush: (origin?: HTMLElement) => void;
  commitAction: CommitAction;
  networkOperationBlocked?: boolean;
  hasPendingIndexMutation?: boolean;
  gitmojiEnabled: boolean;
  onOpenGitmojiPicker: () => void;
  collapsible?: boolean;
  repositoryName?: string | null;
}

export const CommitSection: React.FC<CommitSectionProps> = ({
  stagedCount,
  amending = false,
  readingHead = false,
  onToggleAmend,
  commitMessage,
  onCommitMessageChange,
  generatedHighlights,
  onInsertHighlights,
  onGenerateMessage,
  isGeneratingMessage,
  onCommit,
  onCommitAndPush,
  commitAction,
  networkOperationBlocked = false,
  hasPendingIndexMutation = false,
  gitmojiEnabled,
  onOpenGitmojiPicker,
  collapsible = false,
  repositoryName = null,
}) => {
  const { t } = useI18n();
  const title = repositoryName ? t('gitView.commit.titleInRepository', { name: repositoryName }) : t('gitView.commit.title');
  const hasStagedFiles = stagedCount > 0;
  const canCommit = commitMessage.trim() && (hasStagedFiles || amending) && !readingHead && commitAction === null && !hasPendingIndexMutation;
  const { isMobile, hasTouchInput } = useDeviceInfo();
  const inSpace = useGitPanelInSpace();
  const [formFocused, setFormFocused] = React.useState(false);
  const [collapsePreference, setCollapsePreference] = React.useState<'auto' | 'open' | 'collapsed'>('auto');
  const [prevStagedCount, setPrevStagedCount] = React.useState(stagedCount);
  if (prevStagedCount !== stagedCount) {
    setPrevStagedCount(stagedCount);
    if (prevStagedCount === 0 && stagedCount > 0) {
      setCollapsePreference('open');
    } else if (prevStagedCount > 0 && stagedCount === 0 && !commitMessage.trim() && generatedHighlights.length === 0) {
      setCollapsePreference('auto');
    }
  }

  const commitBlockedHint = !hasStagedFiles && !amending
    ? t('contextTooltips.git.stageFilesFirst')
    : !commitMessage.trim()
      ? t('contextTooltips.git.writeMessageFirst')
      : null;

  if (isMobile && !formFocused && !hasStagedFiles && !commitMessage.trim() && generatedHighlights.length === 0) {
    return (
      <section className="flex items-baseline gap-2">
        <h3 className="min-w-0 max-w-[70%] shrink-0 truncate typography-ui-header font-semibold text-foreground">{title}</h3>
        <span className="min-w-0 truncate typography-meta text-muted-foreground">{t('gitView.commit.stageFilesHint')}</span>
      </section>
    );
  }

  const isDesktopCollapsed = collapsible && !isMobile && (
    collapsePreference === 'collapsed'
    || (collapsePreference === 'auto' && !amending && !readingHead && !formFocused && !hasStagedFiles && !commitMessage.trim() && generatedHighlights.length === 0)
  );

  if (isDesktopCollapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsePreference('open')}
        className="flex w-full items-center gap-2 py-2 text-start text-muted-foreground transition-colors hover:text-foreground"
        aria-expanded={false}
      >
        <span className="min-w-0 shrink truncate typography-ui-header font-semibold text-foreground">{title}</span>
        <span className="min-w-0 flex-1 truncate typography-meta text-muted-foreground">
          {hasStagedFiles
            ? t('gitView.commit.stagedCountSummary', { count: stagedCount })
            : t('gitView.commit.stageFilesHint')}
        </span>
        <Icon name="arrow-up-s" className="size-4 shrink-0 opacity-70" />
      </button>
    );
  }

  const containerClassName = 'border-0 bg-transparent rounded-none';
  const headerClassName = 'flex w-full items-center gap-2 px-0 pt-2 pb-1';
  const contentClassName = 'flex flex-col gap-3 px-0 pt-1 pb-3';

  return (
    <section
      className={containerClassName}
      onFocus={() => setFormFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFormFocused(false); }}
    >
      <div className={headerClassName}>
        <h3 className="min-w-0 shrink truncate typography-ui-header font-semibold text-foreground">{title}</h3>
        <span className="min-w-0 flex-1 truncate typography-meta text-muted-foreground">
          {hasStagedFiles ? t('gitView.commit.stagedCountSummary', { count: stagedCount })
            : amending ? null : t(isMobile ? 'gitView.commit.stageFilesHint' : 'gitView.commit.selectFilesHint')}
        </span>
        {onToggleAmend && !inSpace ? (
          <label className="flex shrink-0 items-center gap-1.5 typography-meta text-foreground">
            <Checkbox checked={amending} onChange={onToggleAmend} ariaLabel={t('gitView.commit.amend')}
              disabled={readingHead || commitAction !== null || isGeneratingMessage || hasPendingIndexMutation} />
            {readingHead ? <Icon name="loader-4" className="size-3.5 animate-spin" /> : t('gitView.commit.amend')}
          </label>
        ) : null}
        {collapsible && !isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsePreference('collapsed')}
            className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-interactive-hover hover:text-foreground"
            aria-label={t('gitView.commit.collapseAria')}
          >
            <Icon name="arrow-down-s" className="size-4" />
          </button>
        ) : null}
      </div>

      <div className={contentClassName}>
        <AIHighlightsBox
          highlights={generatedHighlights}
          onInsert={onInsertHighlights}
        />

        <CommitInput
          value={commitMessage}
          onChange={onCommitMessageChange}
          onSubmit={() => {
            if (canCommit && !isGeneratingMessage) onCommit();
          }}
          placeholder={t('gitView.commit.messagePlaceholder')}
          disabled={commitAction !== null || readingHead}
          hasTouchInput={hasTouchInput}
          isMobile={isMobile}
        />

        {gitmojiEnabled && (
          <ButtonTooltip sideOffset={8} label={t('contextTooltips.git.addGitmoji')} className="w-fit">
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenGitmojiPicker}
              className="w-fit"
              type="button"
            >
              <Icon name="emotion-happy" className="size-4" />
              {t('gitView.commit.addGitmoji')}
            </Button>
          </ButtonTooltip>
        )}

        <div className="@container/commit-actions flex items-center gap-2 min-w-0">
          <ButtonTooltip sideOffset={8} label={hasStagedFiles ? t('gitView.commit.generateAria') : t('contextTooltips.git.stageFilesFirst')}>
            <Button
              variant="outline"
              size="sm"
              onClick={onGenerateMessage}
              disabled={
                amending || readingHead || isGeneratingMessage ||
                commitAction !== null ||
                hasPendingIndexMutation ||
                stagedCount === 0
              }
              type="button"
              aria-label={t('gitView.commit.generateAria')}
              className="commit-actions__btn"
            >
              {isGeneratingMessage ? (
                <Icon name="loader-4" className="size-4 animate-spin" />
              ) : (
                <Icon name="ai-generate-2" className="size-4 text-primary" />
              )}
              <span className="commit-actions__label">{t('gitView.commit.generate')}</span>
            </Button>
          </ButtonTooltip>

          <div className="flex-1" />

          <ButtonTooltip sideOffset={8} label={commitBlockedHint ?? t('contextTooltips.git.commit')}>
            <Button
              size="sm"
              variant={isMobile ? "outline" : "default"}
              onClick={(event) => onCommit(event.currentTarget)}
              disabled={!canCommit || isGeneratingMessage}
              className="commit-actions__btn gap-1 whitespace-nowrap"
              aria-label={t('gitView.commit.commitAria')}
            >
              {commitAction === 'commit' ? (
                <>
                  <Icon name="loader-4" className="size-4 animate-spin" />
                  <span className="commit-actions__label">{t('gitView.commit.committing')}</span>
                </>
              ) : (
                <>
                  <Icon name="git-commit" className="size-4 @[12rem]/commit-actions:hidden @[20rem]/commit-actions:block" />
                  <span className="hidden @[12rem]/commit-actions:inline">{t('gitView.commit.commit')}</span>
                </>
              )}
            </Button>
          </ButtonTooltip>

          {inSpace ? null : isMobile ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="default"
                  size="sm"
                  onClick={(event) => onCommitAndPush(event.currentTarget)}
                  disabled={!canCommit || isGeneratingMessage || networkOperationBlocked}
                  className="h-7 w-7 p-0"
                  aria-label={t('gitView.commit.pushAria')}
                >
                  {commitAction === 'commitAndPush' ? (
                    <Icon name="loader-4" className="size-4 animate-spin" />
                  ) : (
                    <Icon name="arrow-up" className="size-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">
                <p>{t('gitView.commit.push')}</p>
              </TooltipContent>
            </Tooltip>
          ) : (
            <ButtonTooltip sideOffset={8} className="min-w-0" label={commitBlockedHint ?? t('gitView.commit.pushSelection')}>
              <Button
                size="sm"
                variant="outline"
                onClick={(event) => onCommitAndPush(event.currentTarget)}
                disabled={!canCommit || isGeneratingMessage || networkOperationBlocked}
                className="commit-actions__btn min-w-0 gap-1"
                aria-label={t('gitView.commit.pushSelection')}
              >
                {commitAction === 'commitAndPush' ? (
                  <>
                    <Icon name="loader-4" className="size-4 animate-spin" />
                    <span className="commit-actions__label commit-actions__label--push">{t('gitView.commit.pushingSelection')}</span>
                  </>
                ) : (
                  <>
                    <Icon name="arrow-up" className="size-3.5 @[15rem]/commit-actions:hidden @[20rem]/commit-actions:block" />
                    <span className="hidden @[15rem]/commit-actions:inline truncate">{t('gitView.commit.pushSelection')}</span>
                  </>
                )}
              </Button>
            </ButtonTooltip>
          )}
        </div>
      </div>
    </section>
  );
};
