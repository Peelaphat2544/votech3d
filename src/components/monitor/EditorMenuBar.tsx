import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Moon, RotateCcw, Sun } from 'lucide-react';
import type { GridLayoutMode } from '../../lib/printerConstants';
import type { UnityThemeMode } from '../../hooks/useMonitorLayout';

interface EditorMenuBarProps {
  theme: UnityThemeMode;
  onToggleTheme: () => void;
  onAddPrinter: () => void;
  canAdd: boolean;
  onRefresh: () => void;
  onResetLayout: () => void;
  onSetGridMode: (mode: GridLayoutMode) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleBottom: () => void;
}

type MenuKey = 'file' | 'edit' | 'view' | 'printers' | 'help' | null;

export function EditorMenuBar({
  theme,
  onToggleTheme,
  onAddPrinter,
  canAdd,
  onRefresh,
  onResetLayout,
  onSetGridMode,
  onToggleLeft,
  onToggleRight,
  onToggleBottom,
}: EditorMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);

  function close() {
    setOpenMenu(null);
  }

  return (
    <header className="ue-panel-header relative z-20 flex h-8 items-center justify-between px-2 select-none">
      <div className="flex items-center gap-1">
        <span className="mr-2 text-[12px] font-bold tracking-tight">
          Votech <span style={{ color: 'var(--ue-accent)' }}>3D</span> Monitor
        </span>

        {(
          [
            { key: 'file', label: 'File' },
            { key: 'edit', label: 'Edit' },
            { key: 'view', label: 'View' },
            { key: 'printers', label: 'Printers' },
            { key: 'help', label: 'Help' },
          ] as const
        ).map((item) => (
          <div key={item.key} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === item.key ? null : item.key))}
              className="ue-focus-ring rounded-[2px] px-2 py-0.5 text-[12px] hover:bg-[var(--ue-bg-hover)]"
              aria-expanded={openMenu === item.key}
            >
              {item.label}
            </button>

            {openMenu === item.key && (
              <div
                className="ue-surface absolute top-full left-0 z-30 mt-0.5 min-w-[190px] py-1 shadow-lg"
                onMouseLeave={close}
              >
                {item.key === 'file' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onRefresh();
                        close();
                      }}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      <span>รีเฟรชข้อมูล</span>
                      <span className="ue-mono text-[10px] opacity-75">F5</span>
                    </button>
                    <Link
                      to="/admin"
                      onClick={close}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      กลับหน้าผู้ดูแลระบบ
                    </Link>
                  </>
                )}

                {item.key === 'edit' && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      close();
                    }}
                    className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                  >
                    สลับธีม {theme === 'unity-dark' ? 'สว่าง (Light)' : 'มืด (Dark)'}
                  </button>
                )}

                {item.key === 'view' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleLeft();
                        close();
                      }}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      แสดง/ซ่อน Hierarchy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleRight();
                        close();
                      }}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      แสดง/ซ่อน Inspector
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleBottom();
                        close();
                      }}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      แสดง/ซ่อน Console
                    </button>
                    <div className="my-1 border-t border-[var(--ue-border-subtle)]" />
                    <button
                      type="button"
                      onClick={() => {
                        onSetGridMode('4x5');
                        close();
                      }}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      โหมดตาราง 4×5
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetLayout();
                        close();
                      }}
                      className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white"
                    >
                      รีเซ็ตเลย์เอาต์เริ่มต้น
                    </button>
                  </>
                )}

                {item.key === 'printers' && (
                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => {
                      onAddPrinter();
                      close();
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] hover:bg-[var(--ue-accent)] hover:text-white disabled:opacity-45"
                  >
                    <span>เพิ่มเครื่องพิมพ์ใหม่</span>
                    <span className="ue-mono text-[10px] opacity-75">Ctrl+N</span>
                  </button>
                )}

                {item.key === 'help' && (
                  <div className="space-y-1 px-3 py-1.5 text-[11px] text-[var(--ue-text-muted)]">
                    <p className="font-semibold text-[var(--ue-text-primary)]">คีย์ลัด</p>
                    <p>Ctrl+N: เพิ่มเครื่องพิมพ์</p>
                    <p>F2: เปลี่ยนชื่อเครื่อง</p>
                    <p>Delete: ลบเครื่องที่เลือก</p>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onResetLayout}
          title="รีเซ็ตเลย์เอาต์"
          aria-label="รีเซ็ตเลย์เอาต์"
          className="ue-btn py-0.5 text-[11px]"
        >
          <RotateCcw size={12} />
          <span className="hidden sm:inline">Reset Layout</span>
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          title="สลับธีมมืด/สว่าง"
          aria-label="สลับธีมมืดหรือสว่าง"
          className="ue-btn py-0.5 text-[11px]"
        >
          {theme === 'unity-dark' ? <Sun size={12} /> : <Moon size={12} />}
        </button>
      </div>
    </header>
  );
}
