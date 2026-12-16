import { useRef, type ReactNode } from 'react';
import {
  clampBottomHeight,
  clampLeftWidth,
  clampRightWidth,
  type MonitorLayoutState,
} from '../../hooks/useMonitorLayout';

interface DockWorkspaceProps {
  layout: MonitorLayoutState;
  leftPane: ReactNode;
  centerPane: ReactNode;
  rightPane: ReactNode;
  bottomPane: ReactNode;
  onResizeLeft: (width: number) => void;
  onResizeRight: (width: number) => void;
  onResizeBottom: (height: number) => void;
}

export function DockWorkspace({
  layout,
  leftPane,
  centerPane,
  rightPane,
  bottomPane,
  onResizeLeft,
  onResizeRight,
  onResizeBottom,
}: DockWorkspaceProps) {
  const dragCleanupRef = useRef<(() => void) | null>(null);

  function startHorizontalDrag(side: 'left' | 'right', startX: number) {
    dragCleanupRef.current?.();
    const initialSize = side === 'left' ? layout.leftWidth : layout.rightWidth;

    const handleMove = (ev: PointerEvent) => {
      const delta = ev.clientX - startX;
      if (side === 'left') {
        onResizeLeft(clampLeftWidth(initialSize + delta));
      } else {
        onResizeRight(clampRightWidth(initialSize - delta));
      }
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      dragCleanupRef.current = null;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    dragCleanupRef.current = handleUp;
  }

  function startVerticalDrag(startY: number) {
    dragCleanupRef.current?.();
    const initialHeight = layout.bottomHeight;

    const handleMove = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      onResizeBottom(clampBottomHeight(initialHeight + delta));
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      dragCleanupRef.current = null;
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    dragCleanupRef.current = handleUp;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Upper 3-column dock: Hierarchy | Scene/Grid | Inspector */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden xl:flex-row">
        {!layout.leftCollapsed && (
          <>
            <aside
              style={{ width: `${layout.leftWidth}px` }}
              className="ue-panel hidden min-h-0 shrink-0 flex-col overflow-hidden xl:flex"
              aria-label="Hierarchy Panel"
            >
              {leftPane}
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="ปรับขนาดแผง Hierarchy"
              tabIndex={0}
              onPointerDown={(e) => {
                e.preventDefault();
                startHorizontalDrag('left', e.clientX);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') onResizeLeft(layout.leftWidth - 16);
                if (e.key === 'ArrowRight') onResizeLeft(layout.leftWidth + 16);
              }}
              className="ue-splitter-h ue-focus-ring hidden xl:block"
            />
          </>
        )}

        <main className="ue-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {centerPane}
        </main>

        {!layout.rightCollapsed && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="ปรับขนาดแผง Inspector"
              tabIndex={0}
              onPointerDown={(e) => {
                e.preventDefault();
                startHorizontalDrag('right', e.clientX);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') onResizeRight(layout.rightWidth + 16);
                if (e.key === 'ArrowRight') onResizeRight(layout.rightWidth - 16);
              }}
              className="ue-splitter-h ue-focus-ring hidden xl:block"
            />
            <aside
              style={{ width: `${layout.rightWidth}px` }}
              className="ue-panel hidden min-h-0 shrink-0 flex-col overflow-hidden xl:flex"
              aria-label="Inspector Panel"
            >
              {rightPane}
            </aside>
          </>
        )}
      </div>

      {/* Bottom Dock: Console / Queue / History */}
      {!layout.bottomCollapsed && (
        <>
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="ปรับขนาดแผง Console"
            tabIndex={0}
            onPointerDown={(e) => {
              e.preventDefault();
              startVerticalDrag(e.clientY);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') onResizeBottom(layout.bottomHeight + 16);
              if (e.key === 'ArrowDown') onResizeBottom(layout.bottomHeight - 16);
            }}
            className="ue-splitter-v ue-focus-ring"
          />
          <section
            style={{ height: `${layout.bottomHeight}px` }}
            className="ue-panel flex shrink-0 flex-col overflow-hidden"
            aria-label="Console Panel"
          >
            {bottomPane}
          </section>
        </>
      )}
    </div>
  );
}
