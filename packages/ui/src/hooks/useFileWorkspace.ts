import React from 'react';
import { getZoneView, resolveZoneActiveTab, zoneOfMode, type ContextZone } from '@/lib/workspace/zones';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { useEffectiveDirectory } from './useEffectiveDirectory';

export type FileWorkspace = { zone: ContextZone; header: HTMLElement | null; inSidebar: boolean };

export const useFileWorkspace = ({ isSurfacePageOpen, contextPanelDetached }: {
  isSurfacePageOpen: boolean;
  contextPanelDetached: boolean;
}) => {
  const directory = normalizeContextPanelDirectoryKey(useEffectiveDirectory() ?? '');
  const fileDirectory = useUIStore((state) => state.fileWorkspaceDirectory);
  const zone = useUIStore((state) => {
    if (!fileDirectory || fileDirectory !== directory || isSurfacePageOpen || contextPanelDetached) return null;
    const panel = state.contextPanelByDirectory[directory];
    const zone = zoneOfMode(state.contextSurfaceZones, 'file');
    return panel && getZoneView(panel, zone).isOpen && resolveZoneActiveTab(panel, state.contextSurfaceZones, zone)?.mode === 'file' ? zone : null;
  });
  const [header, setHeader] = React.useState<HTMLDivElement | null>(null);
  const inSidebar = useSessionDisplayStore((state) => !state.hiddenSections.includes('files'));
  React.useLayoutEffect(() => {
    if (zone && inSidebar) useUIStore.getState().setSidebarOpen(true);
  }, [zone, inSidebar]);
  React.useLayoutEffect(() => {
    if (!fileDirectory || zone) return;
    if (contextPanelDetached) useUIStore.setState({ fileWorkspaceDirectory: null });
    else useUIStore.getState().closeFileWorkspace();
  }, [contextPanelDetached, fileDirectory, zone]);

  return {
    fileWorkspace: zone ? { zone, header, inSidebar } : undefined,
    fileHeaderRef: zone ? setHeader : undefined,
  };
};
