import React from 'react';

import { INTERNAL_FILE_PATH_TYPE } from '@/components/chat/composer/attachments/dataTransfer';
import { openFileContentSearchMatch } from '@/components/views/files/openFileContentSearchMatch';
import { fileContentMatchKey } from '@/components/views/files/useFileContentSearch';
import { useRuntimeAPIs } from '@/hooks/useRuntimeAPIs';
import type { FileContentSearchMatch } from '@/lib/api/types';
import { toastContextFileOpenFailure, validateContextFileOpen } from '@/lib/contextFileOpenGuard';
import { useContextWindowStore } from '@/lib/contextWindow/store';
import { guardGuestPageLeave } from '@/lib/guests/page-dirty';
import { normalizeContextPanelDirectoryKey, useUIStore } from '@/stores/useUIStore';
import { useFilesViewTabsStore } from '@/stores/useFilesViewTabsStore';
import { recordFileTreeDragStart, shouldTreatFileTreeDragEndAsClick } from '../fileTreeDragClick';
import { setFileTreeDragSource } from '../fileTreeMoveDrag';
import type { FileNode } from './fileNode';

export const useFileTreeOpening = ({ root, panelRoot, inSidebar }: { root: string; panelRoot: string; inSidebar: boolean }) => {
  const { files } = useRuntimeAPIs();
  const openContextFile = useUIStore((state) => state.openContextFile);
  const openContextFileAtLine = useUIStore((state) => state.openContextFileAtLine);
  const setSelectedPath = useFilesViewTabsStore((state) => state.setSelectedPath);
  const addOpenPath = useFilesViewTabsStore((state) => state.addOpenPath);
  const [openedMatch, setOpenedMatch] = React.useState<{ path: string; key: string } | null>(null);
  const treeRef = React.useRef<HTMLElement>(null);

  const revealFile = React.useCallback((path: string, open: () => void) => {
    if (!treeRef.current) return;
    const useWorkspace = inSidebar && !useContextWindowStore.getState().detached;
    const reveal = () => {
      if (!treeRef.current) return;
      const state = useUIStore.getState();
      if (useWorkspace && state.fileWorkspaceDirectory !== normalizeContextPanelDirectoryKey(panelRoot)) {
        state.openContextSurface(panelRoot, 'file');
      }
      setSelectedPath(root, path);
      addOpenPath(root, path);
      open();
    };
    if (useWorkspace) guardGuestPageLeave(reveal);
    else reveal();
  }, [addOpenPath, inSidebar, panelRoot, root, setSelectedPath]);

  const handleOpenFile = React.useCallback(async (node: FileNode, options?: { pin?: boolean }) => {
    if (!root) return;

    const openValidation = await validateContextFileOpen(files, node.path, { directory: root });
    if (!openValidation.ok) {
      toastContextFileOpenFailure(node.path, openValidation);
      return;
    }

    revealFile(node.path, () => openContextFile(panelRoot, node.path, { preview: !options?.pin && !useUIStore.getState().isMobile }));
  }, [files, openContextFile, panelRoot, revealFile, root]);

  const handleOpenMatch = React.useCallback(async (match: FileContentSearchMatch, options?: { pin?: boolean }) => {
    if (!root) return;

    await openFileContentSearchMatch({
      files,
      directory: root,
      panelDirectory: panelRoot,
      match,
      preview: !options?.pin && !useUIStore.getState().isMobile,
      openContextFileAtLine: (...args) => revealFile(match.path, () => {
        openContextFileAtLine(...args);
        setOpenedMatch({ path: match.path, key: fileContentMatchKey(match) });
      }),
    });
  }, [files, openContextFileAtLine, panelRoot, revealFile, root]);

  const handleMatchDragStart = React.useCallback((event: React.DragEvent<HTMLButtonElement>, match: FileContentSearchMatch) => {
    recordFileTreeDragStart(event);
    setFileTreeDragSource(null);
    event.dataTransfer.setData(INTERNAL_FILE_PATH_TYPE, match.relativePath);
    event.dataTransfer.effectAllowed = 'copy';
  }, []);

  const handleMatchDragEnd = React.useCallback((event: React.DragEvent<HTMLButtonElement>, match: FileContentSearchMatch) => {
    // external: #2368 Recover the click suppressed by an accidental native micro-drag.
    if (shouldTreatFileTreeDragEndAsClick(event)) {
      void handleOpenMatch(match);
    }
  }, [handleOpenMatch]);

  return { treeRef, openedMatch, handleOpenFile, handleOpenMatch, handleMatchDragStart, handleMatchDragEnd };
};
