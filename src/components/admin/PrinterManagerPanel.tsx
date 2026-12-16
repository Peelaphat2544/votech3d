import { useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import type { Booking, Printer, PrinterStatus } from '../../types/database';
import { CheckCircleIcon, PrinterIcon, TrashIcon } from '../icons/SvgIcons';
import { ConfirmModal } from '../ui/ConfirmModal';

export const MAX_PRINTERS_LIMIT = 20;

interface PrinterManagerPanelProps {
  printers: Printer[];
  bookings: Booking[];
  onRefreshPrinters: () => Promise<void>;
  onNotify: (notice: { type: 'success' | 'warning'; text: string }) => void;
}

export function PrinterManagerPanel({
  printers,
  bookings,
  onRefreshPrinters,
  onNotify,
}: PrinterManagerPanelProps) {
  const [newName, setNewName] = useState('');
  const [newTierLabel, setNewTierLabel] = useState('ทั่วไป');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editTierLabel, setEditTierLabel] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);

  const [deletingPrinter, setDeletingPrinter] = useState<Printer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const approvedCountByPrinter = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of bookings) {
      if (b.status === 'approved' && b.printer_id !== null) {
        counts.set(b.printer_id, (counts.get(b.printer_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [bookings]);

  const isAtLimit = printers.length >= MAX_PRINTERS_LIMIT;

  async function handleCreatePrinter(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setError('กรุณาระบุชื่อเครื่องพิมพ์');
      return;
    }
    if (isAtLimit) {
      setError('ไม่สามารถเพิ่มเครื่องพิมพ์ได้เกิน 20 เครื่อง');
      return;
    }

    setCreating(true);
    try {
      const { error: insertErr } = await supabase.from('printers').insert({
        name: trimmedName,
        tier_label: newTierLabel.trim() || 'ทั่วไป',
        min_minutes: 1,
        max_minutes: null,
        status: 'available',
      });

      if (insertErr) {
        setError(insertErr.message);
        return;
      }

      setNewName('');
      setNewTierLabel('ทั่วไป');
      await onRefreshPrinters();
      onNotify({
        type: 'success',
        text: `เพิ่มเครื่องพิมพ์ "${trimmedName}" เรียบร้อยแล้ว`,
      });
    } finally {
      setCreating(false);
    }
  }

  function startEdit(printer: Printer) {
    setError(null);
    setEditingId(printer.id);
    setEditName(printer.name);
    setEditTierLabel(printer.tier_label);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
    setEditTierLabel('');
  }

  async function handleSaveEdit(printerId: number) {
    setError(null);
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setError('กรุณาระบุชื่อเครื่องพิมพ์');
      return;
    }

    setSavingId(printerId);
    try {
      const { error: updateErr } = await supabase
        .from('printers')
        .update({
          name: trimmedName,
          tier_label: editTierLabel.trim() || 'ทั่วไป',
        })
        .eq('id', printerId);

      if (updateErr) {
        setError(updateErr.message);
        return;
      }

      cancelEdit();
      await onRefreshPrinters();
      onNotify({
        type: 'success',
        text: `บันทึกชื่อเครื่องพิมพ์ "${trimmedName}" เรียบร้อยแล้ว`,
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleStatusChange(printer: Printer, nextStatus: PrinterStatus) {
    setError(null);
    setSavingId(printer.id);
    try {
      const { error: statusErr } = await supabase
        .from('printers')
        .update({ status: nextStatus })
        .eq('id', printer.id);

      if (statusErr) {
        setError(statusErr.message);
        return;
      }
      await onRefreshPrinters();
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingPrinter) return;
    setError(null);
    setDeleting(true);
    try {
      const { error: delErr } = await supabase
        .from('printers')
        .delete()
        .eq('id', deletingPrinter.id);

      if (delErr) {
        setError(delErr.message);
        return;
      }

      const removedName = deletingPrinter.name;
      setDeletingPrinter(null);
      await onRefreshPrinters();
      onNotify({
        type: 'success',
        text: `ลบเครื่องพิมพ์ "${removedName}" ออกจากระบบเรียบร้อยแล้ว`,
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreatePrinter} className="lab-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PrinterIcon className="h-4 w-4 text-blue-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              จัดการเครื่องพิมพ์ 3 มิติ
            </h3>
          </div>
          <span
            className={`num-tabular rounded-full border px-3 py-0.5 text-xs font-bold ${
              isAtLimit
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-blue-200 bg-blue-50 text-blue-700'
            }`}
          >
            {printers.length} / {MAX_PRINTERS_LIMIT} เครื่อง
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ชื่อเครื่องพิมพ์ใหม่ *
            </label>
            <input
              type="text"
              required
              disabled={creating || isAtLimit}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="เช่น Bambu Lab P1S เครื่องที่ 5"
              className="lab-input px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              คำอธิบายประเภทงาน
            </label>
            <input
              type="text"
              disabled={creating || isAtLimit}
              value={newTierLabel}
              onChange={(e) => setNewTierLabel(e.target.value)}
              placeholder="เช่น ทั่วไป หรือ งานด่วน"
              className="lab-input px-3 py-2 text-base sm:text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            {isAtLimit
              ? 'ครบจำนวนสูงสุด 20 เครื่องแล้ว กรุณาลบเครื่องที่ไม่ได้ใช้งานก่อนเพิ่มเครื่องใหม่'
              : 'สามารถเพิ่มเครื่องพิมพ์ได้สูงสุด 20 เครื่อง และเปลี่ยนชื่อให้ตรงกับป้ายหน้าเครื่องได้ตลอดเวลา'}
          </p>
          <button
            type="submit"
            disabled={creating || isAtLimit || !newName.trim()}
            className="lab-btn-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {creating ? 'กำลังเพิ่มเครื่องพิมพ์...' : 'เพิ่มเครื่องพิมพ์'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {printers.length === 0 ? (
          <div className="lab-card rounded-2xl p-8 text-center text-sm text-slate-500">
            ยังไม่มีเครื่องพิมพ์ในระบบ
          </div>
        ) : (
          printers.map((printer) => {
            const isEditing = editingId === printer.id;
            const isBusy = savingId === printer.id;
            const activeJobsCount = approvedCountByPrinter.get(printer.id) ?? 0;

            return (
              <div
                key={printer.id}
                className="lab-card lab-card-hover flex flex-col justify-between gap-3.5 rounded-2xl p-4 lg:flex-row lg:items-center"
              >
                {isEditing ? (
                  <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        ชื่อเครื่องพิมพ์
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        disabled={isBusy}
                        className="lab-input px-3 py-2 text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        ประเภทงาน
                      </label>
                      <input
                        type="text"
                        value={editTierLabel}
                        onChange={(e) => setEditTierLabel(e.target.value)}
                        disabled={isBusy}
                        className="lab-input px-3 py-2 text-base sm:text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num-tabular rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        #{printer.id}
                      </span>
                      <h4 className="truncate text-sm font-bold text-slate-900">{printer.name}</h4>
                      <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {printer.tier_label}
                      </span>
                      {activeJobsCount > 0 && (
                        <span className="num-tabular rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                          มีคิวอนุมัติค้างอยู่ {activeJobsCount} คิว
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || !editName.trim()}
                        onClick={() => handleSaveEdit(printer.id)}
                        className="lab-btn-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        <CheckCircleIcon className="h-4 w-4" />
                        <span>{isBusy ? 'กำลังบันทึก...' : 'บันทึกชื่อ'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={cancelEdit}
                        className="lab-btn-secondary inline-flex min-h-[40px] items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        ยกเลิก
                      </button>
                    </>
                  ) : (
                    <>
                      <select
                        value={printer.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          handleStatusChange(printer, e.target.value as PrinterStatus)
                        }
                        aria-label={`สถานะของ ${printer.name}`}
                        className="lab-input min-h-[40px] w-auto px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="available">ว่าง</option>
                        <option value="printing">กำลังพิมพ์</option>
                        <option value="maintenance">ปิดปรับปรุง</option>
                      </select>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEdit(printer)}
                        className="lab-btn-secondary inline-flex min-h-[40px] items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        เปลี่ยนชื่อ
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || activeJobsCount > 0}
                        onClick={() => setDeletingPrinter(printer)}
                        title={
                          activeJobsCount > 0
                            ? 'ไม่สามารถลบเครื่องที่มีคิวอนุมัติค้างอยู่ได้'
                            : 'ลบเครื่องพิมพ์'
                        }
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deletingPrinter)}
        title="ยืนยันลบเครื่องพิมพ์"
        message={
          deletingPrinter
            ? `ต้องการลบเครื่องพิมพ์ "${deletingPrinter.name}" ออกจากระบบใช่หรือไม่ ประวัติสถิติการพิมพ์ที่ผ่านมาจะยังคงถูกเก็บรักษาไว้`
            : ''
        }
        confirmLabel="ยืนยันลบเครื่องพิมพ์"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingPrinter(null)}
      />
    </div>
  );
}
