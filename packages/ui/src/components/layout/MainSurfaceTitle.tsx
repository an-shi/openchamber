import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/useUIStore';

export function MainSurfaceTitle({ title, subtitle, compact }: {
  title: string;
  subtitle: string | null;
  compact: boolean;
}) {
  const { t } = useI18n();
  return (
    <>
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
      <div className={cn('me-3 flex min-w-0 flex-col items-start px-1 py-0.5 -my-0.5 text-start', compact && 'max-w-[25%]')}>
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
