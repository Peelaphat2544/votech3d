import { useState, type FormEvent } from 'react';
import type { Booking } from '../../types/database';

interface RejectModalProps {
  booking: Booking;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const PRESET_REASONS = [
  'ไฟล์โมเดลไม่สมบูรณ์หรือ Mesh เสียหาย',
  'เวลาพิมพ์เกินกำหนดของเครื่องที่ว่าง',
  'ไม่มีภาพ Slicer',
];

export function RejectModal({ booking, onClose, onConfirm }: RejectModalProps) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim()) return;
    setError(null);
    setSaving(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถปฏิเสธคำขอได้');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="lab-card animate-modal-pop max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border-rose-200 p-5 shadow-2xl sm:p-6"
      >
        <h3 className="font-display-tight text-lg font-bold text-slate-900">ปฏิเสธคำขอ: {booking.project_title}</h3>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {PRESET_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setReason(preset)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
            >
              {preset}
            </button>
          ))}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">เหตุผล *</label>
          <textarea
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="ระบุเหตุผลให้นักเรียนทราบ..."
            className="lab-input px-3 py-2 text-base sm:text-sm"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            เมื่อยืนยันปฏิเสธ ระบบจะลบไฟล์ที่แนบออกจาก Google Drive ทันที และลบรายการนี้อัตโนมัติหลังครบ 5 วันทำการ
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-3 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !reason.trim()}
            className="lab-btn-danger inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'กำลังบันทึก...' : 'ยืนยันปฏิเสธ'}
          </button>
        </div>
      </form>
    </div>
  );
}
