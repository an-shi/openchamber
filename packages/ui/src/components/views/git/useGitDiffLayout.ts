import { useCallback } from 'react';
import { useUIStore } from '@/stores/useUIStore';

export function useGitDiffLayout(isWide: boolean) {
  const preference = useUIStore((state) => state.diffLayoutPreference);
  const overrides = useUIStore((state) => state.diffFileLayout);
  const effectiveLayout = preference === 'dynamic' ? (isWide ? 'side-by-side' : 'inline') : preference;
  const getLayoutForFile = useCallback((path: string) => overrides[path] ?? effectiveLayout, [overrides, effectiveLayout]);
  return { effectiveLayout, getLayoutForFile };
}
