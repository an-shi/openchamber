import React from 'react';
import { IndexCheckbox } from './IndexCheckbox';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export type HunkDiffAction = 'stage' | 'unstage' | 'discard';

export type HunkBusyState = {
  index: number;
  action: HunkDiffAction;
} | null;

interface HunkActionsProps {
  index: number;
  revealed: boolean;
  staged: boolean;
  busyHunk: HunkBusyState;
  disabled: boolean;
  onAction: (hunkIndex: number, action: HunkDiffAction) => void;
}

export const HunkActions = React.memo<HunkActionsProps>(function HunkActions({
  index, revealed, staged, busyHunk, disabled, onAction,
}) {
  const { t } = useI18n();
  const actions: HunkDiffAction[] = staged ? ['unstage'] : ['stage', 'discard'];
  return (
    <div className="pointer-events-none absolute inset-e-3 z-20" style={{ top: 'var(--oc-hunk-action-offset, 0.25rem)' }} data-hunk-actions={index}>
      <div className="pointer-events-auto flex items-center gap-0.5 rounded-md bg-surface-elevated shadow-sm" onPointerDown={(event) => event.stopPropagation()}>
        {actions.map((action) => {
          const label = t(action === 'stage' ? 'diffView.hunk.stageTitle'
            : action === 'unstage' ? 'diffView.hunk.unstageTitle' : 'diffView.hunk.discardTitle', { index: index + 1 });
          const tooltip = t(action === 'stage' ? 'contextTooltips.diff.hunkStage'
            : action === 'unstage' ? 'contextTooltips.diff.hunkUnstage' : 'contextTooltips.diff.hunkDiscard');
          const busy = busyHunk?.index === index && busyHunk.action === action;
          return (
            <Tooltip key={action}>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  {action !== 'discard' ? (
                    <IndexCheckbox checked={staged} label={label} tooltip={tooltip} busy={busy}
                      disabled={disabled || busyHunk !== null} onChange={() => onAction(index, action)} />
                  ) : (
                    <Button
                      variant="ghost"
                      size="xs"
                      className={cn(
                        'size-6 p-0 transition-colors hover:text-[var(--status-error)]',
                        revealed || busy ? 'text-[var(--status-error)]' : 'text-muted-foreground',
                      )}
                      disabled={disabled || busyHunk !== null}
                      aria-label={label}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        onAction(index, action);
                      }}
                    >
                      <Icon name={busy ? 'loader-4' : 'arrow-go-back'} className={cn('size-3.5', busy && 'animate-spin')} />
                    </Button>
                  )}
                </span>
              </TooltipTrigger>
              <TooltipContent sideOffset={6}>{tooltip}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
});
