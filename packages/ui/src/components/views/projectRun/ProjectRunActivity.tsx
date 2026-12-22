import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { copyTextToClipboard } from '@/lib/clipboard';
import { useI18n } from '@/lib/i18n';
import type { ProjectCommand, ScanEvent } from './discovery';
import type { failureEvidence, repairCommand } from './repair';

export type RunActivity = {
  phase: 'scanning' | 'analyzing' | 'diagnosing' | 'analyzed' | 'failed' | Awaited<ReturnType<typeof repairCommand>>['category'];
  files: ScanEvent[];
  failed?: ProjectCommand;
  evidence?: ReturnType<typeof failureEvidence>;
  count?: number;
  types?: string[];
  summary?: string;
  replacement?: ProjectCommand;
};

export function ProjectRunActivity({ activity, working }: { activity: RunActivity; working: boolean }) {
  const { t } = useI18n();
  const { files, phase, evidence, failed, summary, replacement } = activity;
  const errors = evidence && [...evidence.commandErrors, ...evidence.projectErrors];
  const copy = async () => {
    if (!summary) return;
    const result = await copyTextToClipboard(summary);
    if (result.ok) toast.success(t('contextSidebar.actions.copied'));
    else toast.error(t('terminalView.toast.copyFailed'));
  };
  const count = t('projectRun.analyzed', { count: activity.count ?? 0 });
  const success = phase === 'fixed' || phase === 'analyzed';
  return (
    <div className="oc-tile mt-3 space-y-2 rounded-lg px-3 py-2">
      <details className="group" open={working}>
        <summary className="flex cursor-pointer list-none items-center gap-2">
          <Icon name="arrow-down-s" className="size-4 shrink-0 -rotate-90 text-muted-foreground group-open:rotate-0 rtl:rotate-90 rtl:group-open:rotate-0" />
          {working ? <Spinner className="size-3.5" /> : success
            ? <Icon name="check" className="size-4 shrink-0 text-[var(--status-success)]" />
            : <Icon name="error-warning" className="size-4 shrink-0 text-[var(--status-warning-text)]" />}
          <span role="status" className="font-medium">{phase === 'analyzed' ? count : t(`projectRun.${phase}`)}</span>
        </summary>
        <div className="ms-2 mt-2 max-h-48 space-y-1.5 overflow-y-auto border-s border-edge-muted ps-3 typography-meta text-muted-foreground">
          {evidence && <div className="flex items-center gap-2">
            <Icon name="terminal-box" className="size-3.5 shrink-0" />
            <span>
              {t(evidence.hasOutput || evidence.exitCode !== undefined ? 'projectRun.output' : 'projectRun.noOutput')}
              {evidence.exitCode !== undefined && t('terminalView.stream.processExitedWithCode', { exitCode: evidence.exitCode })}
              {' '}<bdi dir="ltr">{errors?.join(' · ')}</bdi>
            </span>
          </div>}
          <div className="flex items-center gap-2">
            <Icon name="search" className="size-3.5 shrink-0" />
            {activity.types?.length ? <bdi>{activity.types.join(' · ')}</bdi> : t('projectRun.scanning')}
          </div>
          {files.map(({ file, skipped }) => (
            <div key={file + (skipped ? '!' : '')} className="flex items-center gap-2">
              <Icon name={skipped ? 'error-warning' : 'file-text'} className="size-3.5 shrink-0" />
              {skipped ? <span className="break-all text-[var(--status-warning-text)]">{t('projectRun.skipped', { file })} <bdi dir="ltr">{skipped}</bdi></span>
                : <code className="truncate" title={file} dir="ltr">{file}</code>}
            </div>
          ))}
          {activity.count !== undefined && <div className="flex items-center gap-2">
            <Icon name="sparkling" className="size-3.5 shrink-0" />
            {count}
          </div>}
        </div>
      </details>
      {!failed && summary && <p className="whitespace-pre-wrap break-words typography-meta text-muted-foreground">{summary}</p>}
      {failed && (
        <div className="space-y-1 typography-meta">
          <code dir="ltr" className="oc-ui-start-align block break-all text-muted-foreground">{failed.command}</code>
          {replacement && <code dir="ltr" className="oc-ui-start-align block break-all text-[var(--status-success-text)]">{replacement.command}</code>}
          {summary && <div className="flex items-start gap-1">
            <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{summary}</p>
            <Button size="xs" variant="ghost" title={t('contextSidebar.actions.copy')} aria-label={t('contextSidebar.actions.copy')} onClick={() => void copy()}>
              <Icon name="file-copy" className="size-3.5" />
            </Button>
          </div>}
        </div>
      )}
    </div>
  );
}
