import { describe, expect, it } from 'vitest';
import {
  clampBottomHeight,
  clampLeftWidth,
  clampRightWidth,
  DEFAULT_MONITOR_LAYOUT,
  parseMonitorLayout,
} from './useMonitorLayout';

describe('useMonitorLayout & localStorage persistence', () => {
  it('falls back safely to defaults on null or corrupt JSON', () => {
    expect(parseMonitorLayout(null)).toEqual(DEFAULT_MONITOR_LAYOUT);
    expect(parseMonitorLayout('{invalid-json')).toEqual(DEFAULT_MONITOR_LAYOUT);
    expect(parseMonitorLayout(JSON.stringify({ version: 99 }))).toEqual(DEFAULT_MONITOR_LAYOUT);
  });

  it('clamps splitter dimensions and preserves valid layout state', () => {
    expect(clampLeftWidth(50)).toBe(190);
    expect(clampLeftWidth(999)).toBe(420);
    expect(clampRightWidth(100)).toBe(240);
    expect(clampBottomHeight(20)).toBe(110);

    const parsed = parseMonitorLayout(
      JSON.stringify({
        version: 1,
        theme: 'unity-light',
        gridMode: '3x3',
        leftWidth: 300,
        rightWidth: 350,
        bottomHeight: 200,
        leftCollapsed: true,
        rightCollapsed: false,
        bottomCollapsed: true,
        activeConsoleTab: 'queue',
      })
    );

    expect(parsed.theme).toBe('unity-light');
    expect(parsed.gridMode).toBe('3x3');
    expect(parsed.leftWidth).toBe(300);
    expect(parsed.leftCollapsed).toBe(true);
    expect(parsed.activeConsoleTab).toBe('queue');
  });
});
