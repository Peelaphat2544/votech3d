import { useCallback, useEffect, useState } from 'react';
import type { GridLayoutMode } from '../lib/printerConstants';

export const MONITOR_LAYOUT_STORAGE_KEY = 'votech3d:monitor-editor-layout:v1';

export type UnityThemeMode = 'unity-dark' | 'unity-light';
export type ConsoleTabId = 'events' | 'queue' | 'history';

export interface MonitorLayoutState {
  version: 1;
  theme: UnityThemeMode;
  gridMode: GridLayoutMode;
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  bottomCollapsed: boolean;
  activeConsoleTab: ConsoleTabId;
}

export const DEFAULT_MONITOR_LAYOUT: MonitorLayoutState = {
  version: 1,
  theme: 'unity-dark',
  gridMode: '4x5',
  leftWidth: 250,
  rightWidth: 310,
  bottomHeight: 170,
  leftCollapsed: false,
  rightCollapsed: false,
  bottomCollapsed: false,
  activeConsoleTab: 'events',
};

export function clampLeftWidth(width: number): number {
  return Math.max(190, Math.min(420, Math.round(width)));
}

export function clampRightWidth(width: number): number {
  return Math.max(240, Math.min(480, Math.round(width)));
}

export function clampBottomHeight(height: number): number {
  return Math.max(110, Math.min(380, Math.round(height)));
}

export function parseMonitorLayout(raw: string | null): MonitorLayoutState {
  if (!raw) return DEFAULT_MONITOR_LAYOUT;
  try {
    const parsed = JSON.parse(raw) as Partial<MonitorLayoutState> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
      return DEFAULT_MONITOR_LAYOUT;
    }

    const validGridModes: readonly GridLayoutMode[] = ['2x2', '3x3', '4x5', 'auto', 'focus'];
    const validTabs: readonly ConsoleTabId[] = ['events', 'queue', 'history'];

    return {
      version: 1,
      theme: parsed.theme === 'unity-light' ? 'unity-light' : 'unity-dark',
      gridMode: validGridModes.includes(parsed.gridMode as GridLayoutMode)
        ? (parsed.gridMode as GridLayoutMode)
        : DEFAULT_MONITOR_LAYOUT.gridMode,
      leftWidth:
        typeof parsed.leftWidth === 'number' && Number.isFinite(parsed.leftWidth)
          ? clampLeftWidth(parsed.leftWidth)
          : DEFAULT_MONITOR_LAYOUT.leftWidth,
      rightWidth:
        typeof parsed.rightWidth === 'number' && Number.isFinite(parsed.rightWidth)
          ? clampRightWidth(parsed.rightWidth)
          : DEFAULT_MONITOR_LAYOUT.rightWidth,
      bottomHeight:
        typeof parsed.bottomHeight === 'number' && Number.isFinite(parsed.bottomHeight)
          ? clampBottomHeight(parsed.bottomHeight)
          : DEFAULT_MONITOR_LAYOUT.bottomHeight,
      leftCollapsed: Boolean(parsed.leftCollapsed),
      rightCollapsed: Boolean(parsed.rightCollapsed),
      bottomCollapsed: Boolean(parsed.bottomCollapsed),
      activeConsoleTab: validTabs.includes(parsed.activeConsoleTab as ConsoleTabId)
        ? (parsed.activeConsoleTab as ConsoleTabId)
        : DEFAULT_MONITOR_LAYOUT.activeConsoleTab,
    };
  } catch {
    return DEFAULT_MONITOR_LAYOUT;
  }
}

export function useMonitorLayout() {
  const [layout, setLayout] = useState<MonitorLayoutState>(() => {
    try {
      return parseMonitorLayout(window.localStorage.getItem(MONITOR_LAYOUT_STORAGE_KEY));
    } catch {
      return DEFAULT_MONITOR_LAYOUT;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(MONITOR_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [layout]);

  const setGridMode = useCallback((gridMode: GridLayoutMode) => {
    setLayout((prev) => ({ ...prev, gridMode }));
  }, []);

  const toggleTheme = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      theme: prev.theme === 'unity-dark' ? 'unity-light' : 'unity-dark',
    }));
  }, []);

  const setLeftWidth = useCallback((width: number) => {
    setLayout((prev) => ({ ...prev, leftWidth: clampLeftWidth(width) }));
  }, []);

  const setRightWidth = useCallback((width: number) => {
    setLayout((prev) => ({ ...prev, rightWidth: clampRightWidth(width) }));
  }, []);

  const setBottomHeight = useCallback((height: number) => {
    setLayout((prev) => ({ ...prev, bottomHeight: clampBottomHeight(height) }));
  }, []);

  const toggleLeftPanel = useCallback(() => {
    setLayout((prev) => ({ ...prev, leftCollapsed: !prev.leftCollapsed }));
  }, []);

  const toggleRightPanel = useCallback(() => {
    setLayout((prev) => ({ ...prev, rightCollapsed: !prev.rightCollapsed }));
  }, []);

  const toggleBottomPanel = useCallback(() => {
    setLayout((prev) => ({ ...prev, bottomCollapsed: !prev.bottomCollapsed }));
  }, []);

  const setActiveConsoleTab = useCallback((activeConsoleTab: ConsoleTabId) => {
    setLayout((prev) => ({ ...prev, activeConsoleTab, bottomCollapsed: false }));
  }, []);

  const resetLayout = useCallback(() => {
    setLayout(DEFAULT_MONITOR_LAYOUT);
    try {
      window.localStorage.removeItem(MONITOR_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  return {
    layout,
    setGridMode,
    toggleTheme,
    setLeftWidth,
    setRightWidth,
    setBottomHeight,
    toggleLeftPanel,
    toggleRightPanel,
    toggleBottomPanel,
    setActiveConsoleTab,
    resetLayout,
  };
}
