import React from 'react';
import type { Virtualizer } from '@tanstack/react-virtual';
import { clearSidebarFocus } from '@/components/session/sidebar/sections/sectionActions';
import { sidebarComputerKey } from '@/components/session/sidebar/sessionSidebarBlocks';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { useUIStore } from '@/stores/useUIStore';

export const useRevealFileSection = (
  enabled: boolean,
  resetSessionSearch: () => void,
  setCollapsedActivities: React.Dispatch<React.SetStateAction<Set<string>>>,
) => {
  const filesOpen = useUIStore((state) => state.fileWorkspaceDirectory !== null);
  React.useLayoutEffect(() => {
    if (!filesOpen || !enabled || useSessionDisplayStore.getState().hiddenSections.includes('files')) return;
    resetSessionSearch();
    clearSidebarFocus();
    setCollapsedActivities((current) => {
      const hub = sidebarComputerKey(null);
      if (!current.has('files') && !current.has(hub)) return current;
      const next = new Set(current);
      next.delete('files');
      next.delete(hub);
      return next;
    });
  }, [enabled, filesOpen, resetSessionSearch, setCollapsedActivities]);
};

export const useScrollToFileSection = (
  treeIndex: number | undefined,
  scrollElement: HTMLElement | null,
  virtualizer: Virtualizer<HTMLElement, HTMLDivElement>,
) => {
  const filesOpen = useUIStore((state) => state.fileWorkspaceDirectory !== null);
  const revealedFiles = React.useRef(false);
  React.useEffect(() => {
    if (!filesOpen) revealedFiles.current = false;
    if (!filesOpen || revealedFiles.current || treeIndex === undefined || !scrollElement) return;
    revealedFiles.current = true;
    virtualizer.scrollToIndex(treeIndex, { align: 'auto' });
  }, [filesOpen, scrollElement, treeIndex, virtualizer]);
};
