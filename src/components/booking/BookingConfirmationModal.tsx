import { useState } from 'react';
import type { PrintMode } from '../../types/database';
import { CheckCircleIcon, CopyIcon, MailCheckIcon, TicketCodeIcon } from '../icons/SvgIcons';

export interface BookingConfirmationData {
  pickupCode: string;
  projectTitle: string;
  projectName?: string | null;
  studentClass: string;
  studentEmail: string;
  option: 'A' | 'B';
  printMode: PrintMode;
  assignedTeacherName?: string | null;
  filamentType?: string | null;
  filamentColor?: string | null;
  fileCount?: number;
  emailSent: boolean;
}

interface BookingConfirmationModalProps {
  data: BookingConfirmationData;
  onGoToBookings: () => void;
  onClose: () => void;
}

export function BookingConfirmationModal({
  data,
  onGoToBookings,
  onClose,
}: BookingConfirmationModalProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(data.pickupCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers / restricted clipboard
      const textarea = document.createElement('textarea');
      textarea.value = data.pickupCode;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-confirm-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="lab-card animate-modal-pop max-h-[92dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600 shadow-xs">
            <CheckCircleIcon className="h-7 w-7" />
          </div>
          <h3 id="booking-confirm-title" className="font-display-tight text-xl font-bold text-slate-900">
            ส่งคำขอจองคิวสำเร็จ
          </h3>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {data.projectTitle} • {data.studentClass} •{' '}
            {data.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์'} •{' '}
            {data.option === 'B' && data.printMode === 'teacher' ? 'ให้ครูพิมพ์ให้' : 'มาพิมพ์ด้วยตนเอง'}
          </p>
          {(data.projectName || data.assignedTeacherName || data.filamentType || data.fileCount) && (
            <p className="mt-1.5 text-[11px] font-medium text-slate-500">
              {[
                data.projectName ? `โครงการ/รายวิชา: ${data.projectName}` : '',
                data.assignedTeacherName ? `ผู้รับผิดชอบ: ${data.assignedTeacherName}` : '',
                data.filamentType
                  ? `เส้นพลาสติก: ${data.filamentType}${data.filamentColor ? ` สี${data.filamentColor}` : ''}`
                  : '',
                data.fileCount ? `แนบแล้ว ${data.fileCount} ไฟล์` : '',
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
          )}
        </div>

        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-center text-xs leading-relaxed font-medium ${
            data.option === 'B' && data.printMode === 'teacher'
              ? 'border-amber-200/90 bg-amber-50/90 text-amber-900'
              : 'border-sky-200/90 bg-sky-50/85 text-sky-900'
          }`}
        >
          {data.option === 'B' && data.printMode === 'teacher'
            ? 'ท่านเลือกให้ครูพิมพ์ให้ ซึ่งไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด'
            : 'กรุณามาใช้งานเครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่ได้รับการอนุมัติ'}
        </div>

        <div className="rounded-2xl border border-blue-200/90 bg-gradient-to-b from-blue-50/90 to-white p-5 text-center shadow-xs">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
            <TicketCodeIcon className="h-4 w-4" />
            <span>รหัสยืนยันรับชิ้นงาน</span>
          </div>

          <p className="font-display-tight num-tabular mt-2 select-all text-3xl font-extrabold tracking-[0.2em] text-blue-700 sm:text-4xl">
            {data.pickupCode}
          </p>

          <button
            type="button"
            onClick={handleCopyCode}
            className="lab-btn-secondary mt-3.5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            {copied ? (
              <>
                <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                <span className="text-emerald-700">คัดลอกรหัสแล้ว</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-4 w-4 text-blue-600" />
                <span>คัดลอกรหัส</span>
              </>
            )}
          </button>
        </div>

        {data.emailSent ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-3 text-xs leading-relaxed text-emerald-800">
            <MailCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              ส่งรหัสยืนยันนี้ไปยังอีเมลโรงเรียน <strong>{data.studentEmail}</strong> เรียบร้อยแล้ว กรุณาเก็บไว้แสดงต่อครูเมื่อมารับชิ้นงาน
            </span>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
            <MailCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              บันทึกคิวเรียบร้อยแล้ว แต่ส่งอีเมลไม่สำเร็จ กรุณาคัดลอกรหัสนี้ไว้ หรือดูรหัสได้ตลอดเวลาในหน้างานของฉัน
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onClose}
            className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            จองรายการเพิ่ม
          </button>
          <button
            type="button"
            onClick={onGoToBookings}
            className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            ไปหน้างานของฉัน
          </button>
        </div>
      </div>
    </div>
  );
}
