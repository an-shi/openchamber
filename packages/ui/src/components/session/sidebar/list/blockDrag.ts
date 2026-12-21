import { create } from 'zustand';
import type { VisibleSidebarSection } from '../sections/sectionMembership';
import { sidebarComputerKey } from '../sessionSidebarBlocks';
import { PROJECTS_CAPTION_COLLAPSE_KEY, SIDEBAR_ACTIVITY_KEYS, sidebarSectionActivityKey } from '../sessionSidebarRowModel';

export const useSidebarBlockDragStore = create<{ kind: 'project' | 'section' | null }>(() => ({ kind: null }));

export const setSidebarBlockDrag = (kind: 'project' | 'section' | null): void => useSidebarBlockDragStore.setState({ kind });

export const collapsedSectionsForDrag = (
  sections: readonly VisibleSidebarSection[],
  computers: readonly { nodeId: string }[],
): Set<string> => new Set([
  ...SIDEBAR_ACTIVITY_KEYS,
  PROJECTS_CAPTION_COLLAPSE_KEY,
  ...sections.flatMap((entry) => entry.kind === 'custom' ? [sidebarSectionActivityKey(entry.section.id)] : []),
  ...computers.map(({ nodeId }) => sidebarComputerKey(nodeId)),
]);
