import type { ReactNode } from 'react';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/useUIStore';

export function BackToChatButton() {
  const { t } = useI18n();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="app-region-no-drag me-1 size-6 text-muted-foreground hover:bg-transparent hover:text-foreground"
          aria-label={t('header.mainSurface.backToChat')}
          onClick={() => useUIStore.getState().closeMainSurfaces()}
        >
          <Icon name="arrow-left" className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{t('header.mainSurface.backToChat')}</TooltipContent>
    </Tooltip>
  );
}

export function HeaderChatTab({ asTab, filesActive, children }: {
  asTab: boolean;
  filesActive: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  if (!asTab) return <div className="flex min-w-0 flex-col justify-center px-1">{children}</div>;
  return (
    <button
      type="button"
      data-workspace-chat-tab=""
      aria-pressed={!filesActive}
      aria-label={filesActive ? t('header.mainSurface.backToChat') : undefined}
      onClick={() => useUIStore.getState().closeFileWorkspace()}
      className={cn(
        'relative flex h-10 min-w-0 items-center gap-2 rounded-sm px-2 text-start hover:bg-interactive-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        !filesActive && 'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground',
      )}
    >
      <Icon name={filesActive ? 'arrow-left' : 'chat-4'} className="size-4 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-col items-start">{children}</span>
    </button>
  );
}

export function MainSurfaceTitle({ title, subtitle }: {
  title: string;
  subtitle: string | null;
}) {
  return (
    <>
      <BackToChatButton />
      <div className="me-3 flex min-w-0 flex-col items-start px-1 py-0.5 -my-0.5 text-start">
        <span className="oc-truncate typography-ui-label text-[0.875rem] font-normal leading-tight text-foreground max-w-full">
          {title}
        </span>
        {subtitle ? (
          <span className="oc-truncate typography-micro text-[0.65625rem] font-normal leading-tight text-muted-foreground max-w-full">
            {subtitle}
          </span>
        ) : null}
      </div>
    </>
  );
}
