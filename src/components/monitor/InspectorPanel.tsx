import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, SlidersHorizontal, Video } from 'lucide-react';
import type { Printer, PrinterStatus } from '../../types/database';
import { resolveEditorPrinterStatus } from '../../lib/printerConstants';
import { StatusIndicator } from './StatusIndicator';

interface InspectorPanelProps {
  printer: Printer | null;
  allPrinters: Printer[];
  onSavePrinter: (
    printerId: number,
    updates: Partial<
      Pick<
        Printer,
        'name' | 'display_name' | 'model' | 'tier_label' | 'status' | 'enabled' | 'connection_info'
      >
    >
  ) => Promise<void>;
}

function Foldout({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-[var(--ue-border)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ue-panel-header flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[11px] font-semibold"
        aria-expanded={open}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span>{title}</span>
      </button>
      {open && <div className="space-y-2 p-2.5">{children}</div>}
    </div>
  );
}

export function InspectorPanel({ printer, allPrinters, onSavePrinter }: InspectorPanelProps) {
  const [displayName, setDisplayName] = useState('');
  const [model, setModel] = useState('');
  const [tierLabel, setTierLabel] = useState('');
  const [status, setStatus] = useState<PrinterStatus>('available');
  const [enabled, setEnabled] = useState(true);
  const [lanIp, setLanIp] = useState('');
  const [cameraUrl, setCameraUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!printer) return;
    setDisplayName(printer.display_name || printer.name);
    setModel(printer.model || 'Bambu Lab');
    setTierLabel(printer.tier_label || 'ทั่วไป');
    setStatus(printer.status);
    setEnabled(printer.enabled !== false);
    setLanIp(printer.connection_info?.lan_ip ?? '');
    setCameraUrl(printer.connection_info?.camera_url ?? '');
  }, [printer]);

  if (!printer) {
    return (
      <div className="flex h-full flex-col">
        <div className="ue-panel-header flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide">
          <SlidersHorizontal size={13} />
          <span>Inspector</span>
        </div>
        <div className="flex flex-1 items-center justify-center p-4 text-center text-[12px] text-[var(--ue-text-muted)]">
          เลือกเครื่องพิมพ์จาก Hierarchy หรือ Grid เพื่อดูและแก้ไขรายละเอียด
        </div>
      </div>
    );
  }

  const duplicateName = allPrinters.some(
    (other) =>
      other.id !== printer.id &&
      (other.display_name || other.name).trim().toLowerCase() === displayName.trim().toLowerCase()
  );

  const visualStatus = resolveEditorPrinterStatus(printer);

  async function handleSave() {
    if (!printer || !displayName.trim()) return;
    setSaving(true);
    try {
      await onSavePrinter(printer.id, {
        name: displayName.trim(),
        display_name: displayName.trim(),
        model: model.trim() || 'Bambu Lab',
        tier_label: tierLabel.trim() || 'ทั่วไป',
        status,
        enabled,
        connection_info: {
          ...printer.connection_info,
          lan_ip: lanIp.trim() || undefined,
          camera_url: cameraUrl.trim() || undefined,
        },
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="ue-panel-header flex items-center justify-between px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
          <SlidersHorizontal size={13} />
          <span>Inspector</span>
        </div>
        <StatusIndicator status={visualStatus} />
      </div>

      <div className="ue-scrollbar flex-1 overflow-y-auto">
        <Foldout title="General">
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">ชื่อแสดงผล</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="ue-input col-span-2"
            />
          </div>
          {duplicateName && (
            <p className="text-[11px] text-amber-400">คำเตือน: ชื่อนี้ซ้ำกับเครื่องอื่นในระบบ</p>
          )}
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">รุ่นเครื่อง</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="ue-input col-span-2"
            />
          </div>
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">เปิดใช้งาน</label>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 justify-self-start accent-[var(--ue-accent)]"
            />
          </div>
        </Foldout>

        <Foldout title="Connection">
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">LAN IP</label>
            <input
              type="text"
              value={lanIp}
              onChange={(e) => setLanIp(e.target.value)}
              placeholder="192.168.1.10x"
              className="ue-input ue-mono col-span-2"
            />
          </div>
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <span className="text-[var(--ue-text-muted)]">ซิงค์ล่าสุด</span>
            <span className="ue-mono col-span-2 text-[11px]">
              {printer.last_telemetry_at
                ? new Date(printer.last_telemetry_at).toLocaleTimeString('th-TH')
                : 'รอการเชื่อมต่อ'}
            </span>
          </div>
        </Foldout>

        <Foldout title="Temperature">
          <div className="ue-surface ue-mono grid grid-cols-2 gap-2 p-2 text-[11px]">
            <div>
              <div className="text-[var(--ue-text-muted)]">Nozzle</div>
              <div className="text-[13px] font-bold">
                {typeof printer.nozzle_temp === 'number' ? `${printer.nozzle_temp.toFixed(1)} °C` : '--.- °C'}
              </div>
            </div>
            <div>
              <div className="text-[var(--ue-text-muted)]">Bed</div>
              <div className="text-[13px] font-bold">
                {typeof printer.bed_temp === 'number' ? `${printer.bed_temp.toFixed(1)} °C` : '--.- °C'}
              </div>
            </div>
          </div>
        </Foldout>

        <Foldout title="Job / Progress">
          <div className="space-y-1.5 text-[12px]">
            <div className="flex justify-between">
              <span className="text-[var(--ue-text-muted)]">ความคืบหน้า</span>
              <span className="ue-mono font-semibold">{printer.print_progress ?? 0}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[var(--ue-bg-app)]">
              <div
                className="h-full bg-[var(--ue-accent)] transition-all"
                style={{ width: `${Math.max(0, Math.min(100, printer.print_progress ?? 0))}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[var(--ue-text-muted)]">
              <span>ไฟล์: {printer.current_gcode_file || '-'}</span>
              <span className="ue-mono">
                {typeof printer.remaining_minutes === 'number' ? `เหลือ ${printer.remaining_minutes} น.` : '-'}
              </span>
            </div>
          </div>
        </Foldout>

        <Foldout title="Camera" defaultOpen={false}>
          <div className="space-y-2 text-[12px]">
            <input
              type="url"
              value={cameraUrl}
              onChange={(e) => setCameraUrl(e.target.value)}
              placeholder="HTTP Snapshot / MJPEG URL"
              className="ue-input w-full"
            />
            {cameraUrl ? (
              <img
                src={cameraUrl}
                alt={`กล้อง ${displayName}`}
                loading="lazy"
                className="h-32 w-full rounded-[2px] border border-[var(--ue-border-subtle)] object-cover"
              />
            ) : (
              <div className="ue-surface flex h-20 flex-col items-center justify-center gap-1 text-[11px] text-[var(--ue-text-muted)]">
                <Video size={16} />
                <span>ยังไม่เชื่อมต่อกล้อง</span>
              </div>
            )}
          </div>
        </Foldout>

        <Foldout title="Settings" defaultOpen={false}>
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">สถานะระบบ</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PrinterStatus)}
              className="ue-input col-span-2"
            >
              <option value="available">ว่าง</option>
              <option value="printing">กำลังพิมพ์</option>
              <option value="maintenance">ปิดปรับปรุง</option>
            </select>
          </div>
          <div className="grid grid-cols-3 items-center gap-2 text-[12px]">
            <label className="text-[var(--ue-text-muted)]">ประเภทงาน</label>
            <input
              type="text"
              value={tierLabel}
              onChange={(e) => setTierLabel(e.target.value)}
              className="ue-input col-span-2"
            />
          </div>
        </Foldout>
      </div>

      <div className="ue-panel-header flex justify-end p-2">
        <button
          type="button"
          disabled={saving || !displayName.trim()}
          onClick={handleSave}
          className="ue-btn ue-btn-primary w-full justify-center"
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าเครื่อง'}
        </button>
      </div>
    </div>
  );
}
