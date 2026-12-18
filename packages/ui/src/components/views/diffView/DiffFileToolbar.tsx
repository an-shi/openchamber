import * as React from 'react';
import { DiffViewToggle } from '@/components/chat/message/DiffViewToggle';
import { ToolbarTooltipButton } from '@/components/ui/action-toolbar';
import type { PatchHunkAnchor } from '@/lib/diff/patchFileDiff';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';
import type { PierreDiffViewerHandle } from '../PierreDiffViewer';

interface DiffFileToolbarProps {
  path: string;
  sideBySide: boolean;
  hideWhitespace: boolean;
  wrapLines: boolean;
  highlightWords: boolean;
  onHighlightWords: (value: boolean) => void;
  anchors: readonly PatchHunkAnchor[];
  viewer: React.RefObject<PierreDiffViewerHandle | null>;
}

export function DiffFileToolbar({
  path, sideBySide, hideWhitespace, wrapLines, highlightWords, onHighlightWords, anchors, viewer,
}: DiffFileToolbarProps) {
  const { t } = useI18n();
  const setLayout = useUIStore((state) => state.setDiffFileLayout);
  const setHideWhitespace = useUIStore((state) => state.setDiffHideWhitespace);
  const setWrapLines = useUIStore((state) => state.setDiffWrapLines);
  const [position, setPosition] = React.useState<{ anchors: readonly PatchHunkAnchor[]; index: number } | null>(null);
  const index = position?.anchors === anchors ? position.index : 0;
  const jump = (step: number) => {
    const next = (index + step + anchors.length) % anchors.length;
    setPosition({ anchors, index: next });
    const { side, lineNumber } = anchors[next];
    viewer.current?.scrollToLine({ side, lineNumber, align: 'center' });
  };

  return (
    <div className="flex h-8 items-center gap-1 border-t border-edge-muted px-3">
      {!hideWhitespace && anchors.length > 0 && (
        <>
          <ToolbarTooltipButton icon="arrow-up" label={t('diffView.hunk.previous')} onClick={() => jump(-1)} />
          <span dir="ltr" className="typography-meta tabular-nums text-muted-foreground" aria-live="polite">{index + 1} / {anchors.length}</span>
          <ToolbarTooltipButton icon="arrow-down" label={t('diffView.hunk.next')} onClick={() => jump(1)} />
          <span className="mx-1 h-4 w-px bg-edge-muted" />
        </>
      )}
      <DiffViewToggle mode={sideBySide ? 'side-by-side' : 'unified'}
        onModeChange={(mode) => setLayout(path, mode === 'side-by-side' ? mode : 'inline')} />
      <ToolbarTooltipButton icon="space" label={t('diffView.actions.hideWhitespace')} pressed={hideWhitespace}
        onClick={() => setHideWhitespace(!hideWhitespace)} />
      <ToolbarTooltipButton icon="text" label={t('diffView.hunk.highlightWords')} pressed={highlightWords}
        onClick={() => onHighlightWords(!highlightWords)} />
      <ToolbarTooltipButton icon="text-wrap" label={t('diffView.actions.wrapLines')} pressed={wrapLines}
        onClick={() => setWrapLines(!wrapLines)} />
    </div>
  );
}
