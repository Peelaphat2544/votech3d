import { useState, type FormEvent } from 'react';
import type { Booking } from '../../types/database';
import { CheckCircleIcon } from '../icons/SvgIcons';

interface VerifyPickupModalProps {
  booking: Booking;
  externalError?: string | null;
  onClearExternalError?: () => void;
  onClose: () => void;
  onRequestConfirm: (code: string, forceOverride: boolean) => void;
}

export function VerifyPickupModal({
  booking,
  externalError,
  onClearExternalError,
  onClose,
  onRequestConfirm,
}: VerifyPickupModalProps) {
  const [code, setCode] = useState('');
  const [forceOverride, setForceOverride] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayError = error || externalError;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    onClearExternalError?.();

    if (!forceOverride && !code.trim()) {
      setError('กรุณากรอกรหัสยืนยันรับชิ้นงานจากนักเรียน');
      return;
    }

    onRequestConfirm(code.trim(), forceOverride);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="lab-card animate-modal-pop max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
      >
        <div>
          <h3 className="font-display-tight text-lg font-bold text-slate-900">
            ยืนยันรับชิ้นงาน: {booking.project_title}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {booking.student_name} • {booking.student_class} • เครื่องที่ {booking.printer_id}
          </p>
        </div>

        {displayError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {displayError}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            รหัสยืนยันรับชิ้นงาน *
          </label>
          <input
            type="text"
            autoFocus
            disabled={forceOverride}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError(null);
              onClearExternalError?.();
            }}
            placeholder="เช่น K7M9P2"
            className="lab-input num-tabular px-3.5 py-2.5 text-base font-bold tracking-[0.16em] uppercase disabled:opacity-50 sm:text-sm"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            กรอกรหัสยืนยัน 6 หลักที่นักเรียนได้รับตอนจองคิว ในอีเมล หรือหน้างานของฉัน
          </p>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={forceOverride}
            onChange={(e) => {
              setForceOverride(e.target.checked);
              setError(null);
              onClearExternalError?.();
            }}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>ปิดงานกรณีฉุกเฉินโดยผู้ดูแลระบบ</span>
        </label>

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
            disabled={!forceOverride && !code.trim()}
            className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>ปิดงาน</span>
          </button>
        </div>
      </form>
    </div>
  );
}
