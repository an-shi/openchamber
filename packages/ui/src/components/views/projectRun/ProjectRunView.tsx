import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { ContextPanelHeaderToolbar } from '@/components/layout/contextPanelHeaderSlot';
import { Button } from '@/components/ui/button';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { Spinner } from '@/components/ui/spinner';
import { useCommandTerminalTab } from '@/hooks/useCommandTerminalTab';
import { useProjectContextOwner } from '@/hooks/useProjectContextOwner';
import { useQueueActionScope } from '@/hooks/useQueueActionScope';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import { CHAT_DRAFT_PROJECT_ID } from '@/lib/chatDirectories';
import { useI18n } from '@/lib/i18n';
import { normalizePath, normalizeTerminalDirectory } from '@/lib/pathNormalization';
import { captureRuntimeInstance, getRuntimeKey, subscribeRuntimeEndpointChanged } from '@/lib/runtime-switch';
import { useTerminalStore } from '@/stores/useTerminalStore';
import { commandTab, type TerminalTab } from '@/stores/terminalTab';
import { useUIStore } from '@/stores/useUIStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { analyzeCommands } from './analysis';
import { ProjectRunActivity, type RunActivity } from './ProjectRunActivity';
import { useCommandControls } from './useCommandControls';
import { commandDirectory, commandKey, discoverProject, type ProjectCommand } from './discovery';
import { commandLabel } from './runCommand';
import { commandEvidence, repairCommand } from './repair';
import { projectRunScope, useSavedAnalysis, type ProjectRunScope } from './savedAnalysis';

type Props = { directory: string; panelDirectory: string };

function useRunProject(directory: string) {
  const owner = useProjectContextOwner(directory);
  const runtime = React.useSyncExternalStore(subscribeRuntimeEndpointChanged, getRuntimeKey, getRuntimeKey);
  const trees = useSessionUIStore((state) => state.availableWorktreesByProject.get(normalizePath(owner?.path) ?? ''));
  if (!directory || !owner || owner.id === CHAT_DRAFT_PROJECT_ID) return;
  return projectRunScope(runtime, owner, directory, trees ?? []);
}

export function ProjectRunView(props: Props) {
  const { t } = useI18n();
  const project = useRunProject(props.directory);
  if (!project) {
    return <p className="p-4 typography-ui-label text-muted-foreground">{t('projectRun.noProject')}</p>;
  }
  return <ProjectRunner key={project.key} project={project} panelDirectory={props.panelDirectory} />;
}

function ProjectRunner({ project, panelDirectory }: { project: ProjectRunScope; panelDirectory: string }) {
  const { directory, key: storageKey } = project;
  const { t } = useI18n();
  const { files, terminal } = useRuntimeAPIs();
  const result = useSavedAnalysis(storageKey);
  const [activity, setActivity] = React.useState<RunActivity>();
  const directoryLabel = React.useRef<HTMLDivElement>(null);
  const scope = useQueueActionScope(directory);
  const [current] = React.useState(() => captureRuntimeInstance());

  const showTerminal = (cwd: string, tabId: string) => {
    if (!current()) return;
    useTerminalStore.getState().setActiveTab(cwd, tabId);
    useUIStore.getState().openContextPanelTab(panelDirectory, { mode: 'terminal', targetDirectory: cwd });
  };
  const controls = useCommandControls(project, result, showTerminal);
  const analyzing = activity?.phase === 'scanning' || activity?.phase === 'analyzing' || activity?.phase === 'diagnosing';
  const busy = analyzing || !!controls.pending;

  const analyze = async (failed?: ProjectCommand) => {
    const signal = scope.current;
    if (!signal || signal.aborted || !current() || busy) return;
    directoryLabel.current?.scrollIntoView({ block: 'nearest' });
    let progress: RunActivity = { phase: 'scanning', files: [], failed };
    const update = (change: Partial<RunActivity>) => {
      if (signal.aborted || !current()) return;
      progress = { ...progress, ...change };
      setActivity(progress);
    };
    setActivity(progress);
    try {
      const [scan, evidence] = await Promise.all([
        discoverProject(files, directory, signal, (file) => update({ files: [...progress.files, file] })),
        failed && commandEvidence(terminal, commandDirectory(directory, failed.folder), controls.logs[commandKey(failed)], signal),
      ]);
      if (signal.aborted || !current()) return;
      update({ phase: failed ? 'diagnosing' : 'analyzing', count: scan.commands.length, types: scan.types, evidence });
      if (failed && evidence) {
        const outcome = await repairCommand(scan, project, signal, failed, evidence);
        if (signal.aborted || !current()) return;
        update({ phase: outcome.category, summary: outcome.advice, replacement: outcome.replacement });
      } else {
        const next = await analyzeCommands(scan, project, signal, (summary) => update({ summary }));
        if (signal.aborted || !current()) return;
        update({ phase: 'analyzed', count: next.commands.length });
      }
    } catch {
      if (current() && !signal.aborted) {
        update({ phase: 'failed' });
      }
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col typography-ui-label">
      <ContextPanelHeaderToolbar>
        <div className="flex min-w-0 flex-1 items-center gap-2 ps-2">
          <span className="min-w-0 truncate font-medium">{t('contextPanel.mode.projectRun')}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void analyze()}>
            {analyzing && !activity.failed ? <Spinner className="size-4" /> : <Icon name="sparkling" className="size-4" />}
            {t('projectRun.analyze')}
          </Button>
        </div>
      </ContextPanelHeaderToolbar>
      <ScrollableOverlay outerClassName="min-h-0 flex-1" className="px-4 py-3" disableHorizontal>
        <div ref={directoryLabel} dir="ltr" className="oc-ui-start-align truncate text-muted-foreground" title={directory}>{directory}</div>
        {activity && <ProjectRunActivity activity={activity} working={analyzing} />}
        <div role="status" className="mt-2 space-y-1">
          {!result && !activity && <p className="text-muted-foreground">{t('contextRail.surface.projectRun.description')}</p>}
          {result?.local && !analyzing && !activity?.failed && <p className="text-muted-foreground">{t('projectRun.local')}</p>}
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
                const key = commandKey(item);
                const cwd = commandDirectory(directory, item.folder);
                const label = item.folder ? item.folder + '/' + item.entry : item.entry;
                return (
                  <div key={key} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <div dir="auto" className="oc-ui-start-align truncate" title={label}>{label}</div>
                      <code dir="ltr" className="oc-ui-start-align block break-all typography-meta text-muted-foreground">{item.command}</code>
                    </div>
                    <RowActions cwd={cwd} item={item} controls={controls} showTerminal={showTerminal}
                      busy={busy} repairing={analyzing && activity.failed === item} repair={analyze} />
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

function CommandControls({ controls, item, running, toolbar, disabled }: {
  controls: ReturnType<typeof useCommandControls>;
  item: ProjectCommand;
  running: boolean;
  toolbar?: boolean;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const { pending, execute } = controls;
  const name = commandLabel(item);
  const action = running || toolbar ? 'restart' : 'run';
  const title = action === 'restart' ? t('projectRun.restart', { name }) : t('projectActions.actions.runNamedAria', { name });
  const stop = t('projectActions.actions.stopNamedAria', { name });
  const waiting = pending?.command === commandKey(item) && pending.action;
  return (
    <>
      <Button size="xs" variant="ghost" className="size-7 shrink-0 p-0" title={title} aria-label={title}
        disabled={disabled || !!pending} onClick={() => void execute(action, item)}>
        {waiting === action ? <Spinner className="size-4" /> :
          <Icon name={action === 'restart' ? 'restart' : 'play'} className={action === 'restart' ? 'size-4 text-[var(--status-success)]' : 'size-4'} />}
      </Button>
      {running && (
        <Button size="xs" variant="ghost" className="size-7 shrink-0 p-0 text-[var(--status-error-text)]" title={stop} aria-label={stop}
          disabled={!!pending} onClick={() => void execute('stop', item)}>
          {waiting === 'stop' ? <Spinner className="size-4" /> : <Icon name="stop" className="size-4" />}
        </Button>
      )}
    </>
  );
}

function RowActions({ cwd, item, controls, showTerminal, busy, repairing, repair }: {
  cwd: string;
  item: ProjectCommand;
  controls: ReturnType<typeof useCommandControls>;
  showTerminal: (cwd: string, tabId: string) => void;
  busy: boolean;
  repairing: boolean;
  repair: (item: ProjectCommand) => void;
}) {
  const { t } = useI18n();
  const tab = useCommandTerminalTab(cwd, controls.logs[commandKey(item)]);
  const running = tab?.lifecycle === 'running';
  const name = commandLabel(item);
  const label = t('projectRun.logs', { name });
  return (
    <div className="flex items-center gap-1">
      {tab && (
        <Button size="xs" variant="ghost" className="size-7 p-0" title={label} aria-label={label} onClick={() => showTerminal(cwd, tab.id)}>
          <Icon name="terminal-box" className={running ? 'size-4 text-[var(--status-success)]' : 'size-4'} />
        </Button>
      )}
      {!running && (
        <Button size="xs" variant="ghost" className="size-7 p-0" disabled={busy} title={t('projectRun.repair')}
          aria-label={t('projectRun.repair') + ' · ' + name} onClick={() => repair(item)}>
          {repairing ? <Spinner className="size-4" /> : <Icon name="wrench" className="size-4" />}
        </Button>
      )}
      <CommandControls controls={controls} item={item} running={running} disabled={busy} />
    </div>
  );
}

export function ProjectRunTerminalControls({ directory, cwd, tab, children }: {
  directory: string;
  cwd: string;
  tab: TerminalTab;
  children: React.ReactNode;
}) {
  const project = useRunProject(directory);
  return project && commandTab(tab)
    ? <TerminalActions key={project.key + tab.id} project={project} cwd={cwd} tab={tab}>{children}</TerminalActions>
    : children;
}

function TerminalActions({ project, cwd, tab, children }: {
  project: ProjectRunScope; cwd: string; tab: TerminalTab; children: React.ReactNode;
}) {
  const analysis = useSavedAnalysis(project.key);
  const controls = useCommandControls(project, analysis);
  const item = analysis?.commands.find((candidate) => controls.logs[commandKey(candidate)] === tab.id
    && normalizeTerminalDirectory(commandDirectory(project.directory, candidate.folder)) === normalizeTerminalDirectory(cwd));
  return item ? <CommandControls controls={controls} item={item} running={tab.lifecycle === 'running'} toolbar /> : children;
}
