import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ContextPanelHeaderToolbar } from '@/components/layout/contextPanelHeaderSlot';
import { Button } from '@/components/ui/button';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Spinner } from '@/components/ui/spinner';
import { useProjectContextOwner } from '@/hooks/useProjectContextOwner';
import { useQueueActionScope } from '@/hooks/useQueueActionScope';
import { useRunInTerminal } from '@/hooks/useRunInTerminal';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import { CHAT_DRAFT_PROJECT_ID } from '@/lib/chatDirectories';
import { useI18n } from '@/lib/i18n';
import { captureRuntimeInstance, getRuntimeKey, subscribeRuntimeEndpointChanged } from '@/lib/runtime-switch';
import { useTerminalStore } from '@/stores/useTerminalStore';
import { useUIStore } from '@/stores/useUIStore';
import { analyzeCommands } from './analysis';
import { commandDirectory, discoverProject, type ProjectCommand } from './discovery';

type Props = { directory: string; panelDirectory: string };
type Result = Awaited<ReturnType<typeof analyzeCommands>>;

export function ProjectRunView(props: Props) {
  const { t } = useI18n();
  const owner = useProjectContextOwner(props.directory);
  const runtime = React.useSyncExternalStore(subscribeRuntimeEndpointChanged, getRuntimeKey, getRuntimeKey);
  if (!props.directory || !owner || owner.id === CHAT_DRAFT_PROJECT_ID) {
    return <p className="p-4 typography-ui-label text-muted-foreground">{t('projectRun.noProject')}</p>;
  }
  return <ProjectRunner key={runtime} {...props} />;
}

function ProjectRunner({ directory, panelDirectory }: Props) {
  const { t } = useI18n();
  const { files } = useRuntimeAPIs();
  const { run, starting } = useRunInTerminal();
  const [result, setResult] = React.useState<Result>();
  const [status, setStatus] = React.useState<'idle' | 'analyzing' | 'failed'>('idle');
  const [logs, setLogs] = React.useState<Record<string, string>>({});
  const scope = useQueueActionScope(directory);
  const [current] = React.useState(() => captureRuntimeInstance());

  const analyze = async () => {
    const signal = scope.current;
    if (!signal || signal.aborted || !current() || status === 'analyzing') return;
    setStatus('analyzing');
    try {
      const scan = await discoverProject(files, directory, signal);
      if (!current()) return;
      const next = await analyzeCommands(scan, directory, signal);
      if (signal.aborted || !current()) return;
      setResult(next);
      setStatus('idle');
    } catch {
      if (current() && !signal.aborted) setStatus('failed');
    }
  };

  const showTerminal = (cwd: string, tabId: string) => {
    if (!current()) return;
    useTerminalStore.getState().setActiveTab(cwd, tabId);
    useUIStore.getState().openContextPanelTab(panelDirectory, { mode: 'terminal', targetDirectory: cwd });
  };

  const start = async (item: ProjectCommand, key: string) => {
    const signal = scope.current;
    if (!signal || signal.aborted || !current() || status !== 'idle') return;
    const cwd = commandDirectory(directory, item.folder);
    const tabId = await run({ directory: cwd, command: item.command, shell: useUIStore.getState().terminalShell });
    if (!tabId || signal.aborted || !current()) return;
    useTerminalStore.getState().setTabLabel(cwd, tabId, commandLabel(item));
    setLogs((previous) => ({ ...previous, [key]: tabId }));
    showTerminal(cwd, tabId);
  };

  const analyzing = status === 'analyzing';
  return (
    <div className="flex h-full min-h-0 flex-col typography-ui-label">
      <ContextPanelHeaderToolbar>
        <div className="flex min-w-0 flex-1 items-center gap-2 ps-2">
          <span className="min-w-0 truncate font-medium">{t('contextPanel.mode.projectRun')}</span>
          <Button size="sm" variant="outline" disabled={analyzing || starting} onClick={() => void analyze()}>
            {analyzing ? <Spinner className="size-4" /> : <Icon name="sparkling" className="size-4" />}
            {t('projectRun.analyze')}
          </Button>
        </div>
      </ContextPanelHeaderToolbar>
      <ScrollableOverlay outerClassName="min-h-0 flex-1" className="px-4 py-3" disableHorizontal>
        <div dir="ltr" className="oc-ui-start-align truncate text-muted-foreground" title={directory}>{directory}</div>
        <div role="status" aria-busy={analyzing} className="mt-2 space-y-1">
          {status === 'failed' && <p className="text-[var(--status-error-text)]">{t('projectRun.failed')}</p>}
          {!result && status !== 'failed' && <p className="text-muted-foreground">{t('contextRail.surface.projectRun.description')}</p>}
          {result?.local && status === 'idle' && <p className="text-muted-foreground">{t('projectRun.local')}</p>}
          {result?.partial && <p className="text-[var(--status-warning-text)]">{t('projectRun.partial')}</p>}
          {result && <p dir="auto" className="oc-ui-start-align font-medium">{result.types.join(' · ')}</p>}
          {result && !result.commands.length && <p>{t('projectRun.empty')}</p>}
        </div>
        {result && (['start', 'test', 'build', 'other'] as const).map((kind) => {
          const items = result.commands.filter((item) => item.kind === kind);
          if (!items.length) return null;
          return (
            <section key={kind} className="mt-5">
              <h3 className="mb-1 text-muted-foreground">{t(`projectRun.${kind}`)}</h3>
              {items.map((item) => {
                const key = item.folder + '\n' + item.command;
                const cwd = commandDirectory(directory, item.folder);
                const label = item.folder ? item.folder + '/' + item.entry : item.entry;
                return (
                  <div key={key} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <div dir="auto" className="oc-ui-start-align truncate" title={label}>{label}</div>
                      <code dir="ltr" className="oc-ui-start-align block break-all typography-meta text-muted-foreground">{item.command}</code>
                    </div>
                    {logs[key] && <LogButton cwd={cwd} tabId={logs[key]} name={commandLabel(item)} onClick={showTerminal} />}
                    <Button size="xs" variant="ghost" disabled={starting || status !== 'idle'}
                      aria-label={t('projectActions.actions.runNamedAria', { name: commandLabel(item) })}
                      title={t('markdownRenderer.code.actions.runInTerminalTitle')} onClick={() => void start(item, key)}>
                      <Icon name="play" className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </ScrollableOverlay>
    </div>
  );
}

function commandLabel(item: ProjectCommand) {
  return item.folder ? item.folder + ' · ' + item.command : item.command;
}

function LogButton({ cwd, tabId, name, onClick }: {
  cwd: string;
  tabId: string;
  name: string;
  onClick: (cwd: string, tabId: string) => void;
}) {
  const { t } = useI18n();
  const lifecycle = useTerminalStore((state) => state.getDirectoryState(cwd)?.tabs.find((tab) => tab.id === tabId)?.lifecycle);
  if (!lifecycle) return null;
  const label = t('projectRun.logs', { name });
  return (
    <Button size="xs" variant="ghost" title={label} aria-label={label} onClick={() => onClick(cwd, tabId)}>
      <Icon name="terminal-box" className={lifecycle === 'running' ? 'size-4 text-[var(--status-success)]' : 'size-4'} />
    </Button>
  );
}
