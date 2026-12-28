import React from 'react';
import { useScreenWidthAtLeast } from '@/lib/device';
import { useUIStore } from '@/stores/useUIStore';
import type { FileEntry } from './types';

const SIDE_BY_SIDE_MIN_WIDTH = 1100;

export type DiffFileLayout = 'inline' | 'side-by-side';
export type DiffLayoutFile = Pick<FileEntry, 'path' | 'isNew'>;

export function useDiffLayout(panelWide?: boolean) {
    const preference = useUIStore((state) => state.diffLayoutPreference);
    const fileLayouts = useUIStore((state) => state.diffFileLayout);
    const windowWide = useScreenWidthAtLeast(SIDE_BY_SIDE_MIN_WIDTH);
    const roomy = panelWide ?? windowWide;

    const modifiedFileLayout: DiffFileLayout = preference === 'dynamic'
        ? (roomy ? 'side-by-side' : 'inline')
        : preference;
    const newFileLayout = panelWide === undefined && preference === 'dynamic' ? 'inline' : modifiedFileLayout;
    const getLayoutForFile = React.useCallback((file: DiffLayoutFile): DiffFileLayout => (
        fileLayouts[file.path] ?? (file.isNew ? newFileLayout : modifiedFileLayout)
    ), [fileLayouts, modifiedFileLayout, newFileLayout]);

    return { getLayoutForFile, modifiedFileLayout };
}
