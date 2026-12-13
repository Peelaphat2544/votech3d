import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import type { AcademicTerm } from '../../types/database';
import { CalendarIcon, TrashIcon } from '../icons/SvgIcons';

interface TermManagerPanelProps {
  terms: AcademicTerm[];
  onRefresh: () => Promise<void>;
}

export function TermManagerPanel({ terms, onRefresh }: TermManagerPanelProps) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const { error: err } = await supabase.from('academic_terms').insert({
      name: name.trim(),
      start_date: startDate,
      end_date: endDate,
      is_active: terms.length === 0,
    });
    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }
    setName('');
    setStartDate('');
    setEndDate('');
    await onRefresh();
  }

  async function handleSetActive(termId: string) {
    await supabase.rpc('set_active_term', { target_term_id: termId });
    await onRefresh();
  }

  async function handleDelete(termId: string) {
    const { error: err } = await supabase.from('academic_terms').delete().eq('id', termId);
    if (err) {
      setError('ไม่สามารถลบภาคเรียนที่มีประวัติการจองแล้วได้');
      return;
    }
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="lab-card space-y-4 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-blue-600" />
          <h3 className="font-display text-sm font-bold text-slate-900">เพิ่มภาคเรียน</h3>
        </div>
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น ภาคเรียนที่ 2/2569"
            className="lab-input px-3 py-2 text-base sm:col-span-2 sm:text-sm"
          />
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="lab-input num-tabular px-3 py-2 text-base sm:text-sm"
          />
          <input
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="lab-input num-tabular px-3 py-2 text-base sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="lab-btn-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50 sm:w-auto"
        >
          {saving ? 'กำลังบันทึก...' : 'เพิ่มภาคเรียน'}
        </button>
      </form>

      <div className="space-y-2.5">
        {terms.map((t) => (
          <div
            key={t.id}
            className="lab-card lab-card-hover flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="num-tabular text-sm font-bold text-slate-900">{t.name}</span>
                {t.is_active && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    ใช้งานอยู่
                  </span>
                )}
              </div>
              <p className="num-tabular mt-0.5 text-xs text-slate-500">
                {t.start_date} ถึง {t.end_date}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!t.is_active && (
                <button
                  type="button"
                  onClick={() => handleSetActive(t.id)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  เปิดใช้งาน
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDelete(t.id)}
                className="group flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                title="ลบภาคเรียน"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
