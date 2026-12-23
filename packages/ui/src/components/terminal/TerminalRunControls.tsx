import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui';
import { ButtonTooltip } from '@/components/ui/action-toolbar';
import { Button } from '@/components/ui/button';
import { useOnDemandComponent } from '@/hooks/useOnDemandComponent';
import { useI18n } from '@/lib/i18n';
import type { TerminalTab } from '@/stores/terminalTab';

const loadRunControls = () => import('@/components/views/projectRun/ProjectRunView').then((m) => m.ProjectRunTerminalControls);

export function TerminalRunControls({ directory, cwd, tab, restarting, onRestart }: {
  directory?: string;
  cwd?: string | null;
  tab?: TerminalTab;
  restarting: boolean;
  onRestart: () => void;
}) {
  const { t } = useI18n();
  const command = tab?.purpose.type === 'terminal' && tab.mode === 'command';
  const Controls = useOnDemandComponent(command && !!directory, loadRunControls, () => toast.error(t('projectRun.failed')));
  const label = t('terminalView.actions.restart');
  const restart = (
    <ButtonTooltip label={label} side="bottom">
      <Button type="button" size="xs" variant="ghost" className="size-7 p-0" onClick={onRestart}
        disabled={restarting || tab?.purpose.type === 'project-action' || command} aria-label={label}>
        <Icon name="restart" className="size-4" />
      </Button>
    </ButtonTooltip>
  );
  return command && Controls && directory && cwd
    ? <Controls directory={directory} cwd={cwd} tab={tab}>{restart}</Controls>
    : restart;
}
