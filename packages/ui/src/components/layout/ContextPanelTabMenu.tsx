import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui';
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu';
import { copyTextToClipboard } from '@/lib/clipboard';
import type { useFileReveal } from '@/hooks/useFileReveal';
import { useI18n } from '@/lib/i18n';
import type { ContextPanelTab } from '@/stores/ui/types';
import { ContextPanelOpenChatMenuItem } from './ContextPanelChatActions';
import { ContextPanelRevealMenuItem } from './ContextPanelRevealMenuItem';
import { getRelativePathLabel } from './contextPanelPaths';
import { ZoneMoveMenuItems } from './ZoneMoveMenuItems';

export function ContextPanelTabMenu({ targetTab, index, allIds, close, directoryKey, effectiveDirectory, fileReveal, hideChat, closeTabsKeepingDrafts }: {
  targetTab: ContextPanelTab;
  index: number;
  allIds: string[];
  close: () => void;
  directoryKey: string;
  effectiveDirectory: string;
  fileReveal: ReturnType<typeof useFileReveal>;
  hideChat: boolean;
  closeTabsKeepingDrafts: (ids: string[]) => void;
}) {
  const { t, direction } = useI18n();
  const isRtl = direction === 'rtl';
  const { canReveal, revealLabelKey, handleRevealPath } = fileReveal;
  const { id } = targetTab;
  const filePath = targetTab.mode === 'file' ? targetTab.targetPath : undefined;
  const copyPath = (value: string, relative: boolean) => {
    void copyTextToClipboard(value).then((result) => {
      if (result.ok) {
        toast.success(t(relative ? 'filesView.toast.relativePathCopied' : 'sidebarFilesTree.toast.pathCopied'));
      } else {
        toast.error(t('sidebarFilesTree.toast.copyFailed'));
      }
    });
  };
  const closeOthers = () => closeTabsKeepingDrafts(allIds.filter((tabId) => tabId !== id));
  const before = allIds.slice(0, index);
  const after = allIds.slice(index + 1);
  const closeToLeft = () => closeTabsKeepingDrafts(isRtl ? after : before);
  const closeToRight = () => closeTabsKeepingDrafts(isRtl ? before : after);
  const closeAll = () => closeTabsKeepingDrafts(allIds);
  const hasOthers = allIds.length > 1;
  const nothingToLeft = isRtl ? index === allIds.length - 1 : index === 0;
  const nothingToRight = isRtl ? index === 0 : index === allIds.length - 1;
  return (
    <>
      <ContextPanelOpenChatMenuItem tab={targetTab} directoryKey={directoryKey} effectiveDirectory={effectiveDirectory} hidden={hideChat} />
      {filePath && (
        <>
          <ContextMenuItem onClick={() => copyPath(filePath, false)}>
            <Icon name="link" className="me-2 size-4" /> {t('sidebarFilesTree.menu.copyPath')}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => copyPath(getRelativePathLabel(filePath, effectiveDirectory), true)}>
            <Icon name="file-copy-2" className="me-2 size-4" /> {t('filesView.tree.menu.copyRelativePath')}
          </ContextMenuItem>
          {canReveal && <ContextPanelRevealMenuItem filePath={filePath} labelKey={revealLabelKey} onReveal={handleRevealPath} />}
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuItem onClick={close}>
        <Icon name="close" className="me-2 size-4" />
        {t('contextPanel.tab.menu.close')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={closeOthers} disabled={!hasOthers}>
        <Icon name="expand-horizontal" className="me-2 size-4" />
        {t('contextPanel.tab.menu.closeOthers')}
      </ContextMenuItem>
      <ContextMenuItem onClick={closeToLeft} disabled={nothingToLeft}>
        <Icon name="expand-left" className="me-2 size-4" />
        {t('contextPanel.tab.menu.closeToLeft')}
      </ContextMenuItem>
      <ContextMenuItem onClick={closeToRight} disabled={nothingToRight}>
        <Icon name="expand-right" className="me-2 size-4" />
        {t('contextPanel.tab.menu.closeToRight')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem onClick={closeAll} disabled={!hasOthers}>
        <Icon name="close-circle" className="me-2 size-4" />
        {t('contextPanel.tab.menu.closeAll')}
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ZoneMoveMenuItems mode={targetTab.mode} />
    </>
  );
}
