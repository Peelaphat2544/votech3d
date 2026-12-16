import { useState, type FormEvent } from 'react';
import type { Printer } from '../../types/database';
import { MAX_PRINTERS } from '../../lib/printerConstants';

interface AddPrinterModalProps {
  isOpen: boolean;
  existingPrinters: Printer[];
  onClose: () => void;
  onSubmit: (payload: {
    displayName: string;
    model: string;
    tierLabel: string;
    lanIp: string;
    enabled: boolean;
  }) => Promise<void>;
}

export function AddPrinterModal({
  isOpen,
  existingPrinters,
  onClose,
  onSubmit,
}: AddPrinterModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [model, setModel] = useState('Bambu Lab P1S');
  const [tierLabel, setTierLabel] = useState('ทั่วไป');
  const [lanIp, setLanIp] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isDuplicate = existingPrinters.some(
    (p) => (p.display_name || p.name).trim().toLowerCase() === displayName.trim().toLowerCase()
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!displayName.trim()) {
      setError('กรุณาระบุชื่อเครื่องพิมพ์');
      return;
    }
    if (existingPrinters.length >= MAX_PRINTERS) {
      setError(`ไม่สามารถเพิ่มเครื่องพิมพ์ได้เกิน ${MAX_PRINTERS} เครื่อง`);
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        displayName: displayName.trim(),
        model: model.trim() || 'Bambu Lab',
        tierLabel: tierLabel.trim() || 'ทั่วไป',
        lanIp: lanIp.trim(),
        enabled,
      });
      setDisplayName('');
      setLanIp('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มเครื่องพิมพ์ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="เพิ่มเครื่องพิมพ์ใหม่"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <form onSubmit={handleSubmit} className="ue-surface w-full max-w-md space-y-3 p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--ue-border-subtle)] pb-2">
          <h2 className="text-[13px] font-bold">เพิ่มเครื่องพิมพ์ใหม่ ({existingPrinters.length}/{MAX_PRINTERS})</h2>
          <button type="button" onClick={onClose} className="ue-btn py-0.5 text-[11px]">
            ปิด
          </button>
        </div>

        {error && (
          <div className="rounded-[2px] border border-red-500/50 bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-300">
            {error}
          </div>
        )}

        <div className="space-y-2 text-[12px]">
          <div>
            <label className="mb-1 block text-[var(--ue-text-muted)]">ชื่อเครื่องพิมพ์ *</label>
            <input
              type="text"
              required
              autoFocus
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="เช่น Bambu Lab P1S เครื่องที่ 5"
              className="ue-input w-full"
            />
            {isDuplicate && (
              <p className="mt-1 text-[11px] text-amber-400">คำเตือน: ชื่อนี้ซ้ำกับเครื่องที่มีอยู่</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[var(--ue-text-muted)]">รุ่นเครื่อง</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="ue-input w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--ue-text-muted)]">ประเภทงาน</label>
              <input
                type="text"
                value={tierLabel}
                onChange={(e) => setTierLabel(e.target.value)}
                className="ue-input w-full"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[var(--ue-text-muted)]">LAN IP (ถ้ามี)</label>
            <input
              type="text"
              value={lanIp}
              onChange={(e) => setLanIp(e.target.value)}
              placeholder="192.168.1.105"
              className="ue-input ue-mono w-full"
            />
          </div>

          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-[var(--ue-accent)]"
            />
            <span>เปิดใช้งานทันที</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--ue-border-subtle)] pt-3">
          <button type="button" onClick={onClose} className="ue-btn">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="ue-btn ue-btn-primary">
            {saving ? 'กำลังเพิ่ม...' : 'เพิ่มเครื่องพิมพ์'}
          </button>
        </div>
      </form>
    </div>
  );
}
