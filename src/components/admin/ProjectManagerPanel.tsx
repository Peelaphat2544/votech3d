import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import type { BookingProject, UserRoleRecord } from '../../types/database';
import { BookGuideIcon, CheckCircleIcon, TrashIcon, UserAdminIcon } from '../icons/SvgIcons';
import { ConfirmModal } from '../ui/ConfirmModal';

interface ProjectManagerPanelProps {
  projects: BookingProject[];
  adminMembers: UserRoleRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (notice: { type: 'success' | 'warning'; text: string }) => void;
}

export function ProjectManagerPanel({
  projects,
  adminMembers,
  onRefresh,
  onNotify,
}: ProjectManagerPanelProps) {
  const [name, setName] = useState('');
  const [advisorEmail, setAdvisorEmail] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAdvisorEmail, setEditAdvisorEmail] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [deletingProject, setDeletingProject] = useState<BookingProject | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resolveAdvisorName(email: string): string | null {
    const clean = email.trim().toLowerCase();
    if (!clean) return null;
    const found = adminMembers.find((m) => m.email.toLowerCase() === clean);
    return found?.full_name?.trim() || found?.email || clean;
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('กรุณาระบุชื่อโครงการหรือรายวิชา');
      return;
    }

    setCreating(true);
    try {
      const selectedEmail = advisorEmail.trim().toLowerCase() || null;
      const { error: insertErr } = await supabase.from('booking_projects').insert({
        name: trimmedName,
        advisor_email: selectedEmail,
        advisor_name: selectedEmail ? resolveAdvisorName(selectedEmail) : null,
        is_active: true,
      });

      if (insertErr) {
        setError(insertErr.message);
        return;
      }

      setName('');
      setAdvisorEmail('');
      await onRefresh();
      onNotify({
        type: 'success',
        text: `เพิ่มโครงการหรือรายวิชา "${trimmedName}" เรียบร้อยแล้ว`,
      });
    } finally {
      setCreating(false);
    }
  }

  function startEdit(project: BookingProject) {
    setError(null);
    setEditingId(project.id);
    setEditName(project.name);
    setEditAdvisorEmail(project.advisor_email ?? '');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
    setEditAdvisorEmail('');
  }

  async function handleSaveEdit(projectId: string) {
    setError(null);
    const trimmedName = editName.trim();
    if (!trimmedName) {
      setError('กรุณาระบุชื่อโครงการหรือรายวิชา');
      return;
    }

    setBusyId(projectId);
    try {
      const selectedEmail = editAdvisorEmail.trim().toLowerCase() || null;
      const { error: updateErr } = await supabase
        .from('booking_projects')
        .update({
          name: trimmedName,
          advisor_email: selectedEmail,
          advisor_name: selectedEmail ? resolveAdvisorName(selectedEmail) : null,
        })
        .eq('id', projectId);

      if (updateErr) {
        setError(updateErr.message);
        return;
      }

      cancelEdit();
      await onRefresh();
      onNotify({
        type: 'success',
        text: `บันทึกข้อมูล "${trimmedName}" เรียบร้อยแล้ว`,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(project: BookingProject) {
    setError(null);
    setBusyId(project.id);
    try {
      const nextActive = !project.is_active;
      const { error: toggleErr } = await supabase
        .from('booking_projects')
        .update({ is_active: nextActive })
        .eq('id', project.id);

      if (toggleErr) {
        setError(toggleErr.message);
        return;
      }

      await onRefresh();
      onNotify({
        type: 'success',
        text: `${nextActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'} "${project.name}" เรียบร้อยแล้ว`,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingProject) return;
    setError(null);
    setDeleting(true);
    try {
      const { error: delErr } = await supabase
        .from('booking_projects')
        .delete()
        .eq('id', deletingProject.id);

      if (delErr) {
        setError(delErr.message);
        return;
      }

      const removedName = deletingProject.name;
      setDeletingProject(null);
      await onRefresh();
      onNotify({
        type: 'success',
        text: `ลบโครงการหรือรายวิชา "${removedName}" เรียบร้อยแล้ว`,
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="lab-card space-y-4 rounded-2xl p-5">
        <div className="flex items-center gap-2">
          <BookGuideIcon className="h-4 w-4 text-blue-600" />
          <h3 className="font-display text-sm font-bold text-slate-900">
            จัดการโครงการและรายวิชา
          </h3>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ชื่อโครงการหรือรายวิชา *
            </label>
            <input
              type="text"
              required
              disabled={creating}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น ชิ้นงานในรายวิชาออกแบบและวิทยาการคำนวณ"
              className="lab-input px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ครูที่ปรึกษาประจำวิชา
            </label>
            <select
              disabled={creating}
              value={advisorEmail}
              onChange={(e) => setAdvisorEmail(e.target.value)}
              className="lab-input px-3 py-2 text-base sm:text-sm"
            >
              <option value="">ไม่ระบุครูที่ปรึกษา</option>
              {adminMembers.map((member) => (
                <option key={member.email} value={member.email}>
                  {member.full_name ? `${member.full_name} — ${member.email}` : member.email}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            เมื่อนักเรียนเลือกโครงการหรือรายวิชาที่มีครูที่ปรึกษา ระบบจะเลือกครูผู้รับผิดชอบในหน้าจองให้อัตโนมัติ
          </p>
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="lab-btn-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50 sm:w-auto"
          >
            {creating ? 'กำลังบันทึก...' : 'เพิ่มโครงการหรือรายวิชา'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {projects.length === 0 ? (
          <div className="lab-card rounded-2xl p-8 text-center text-sm text-slate-500">
            ยังไม่มีโครงการหรือรายวิชาในระบบ
          </div>
        ) : (
          projects.map((project) => {
            const isEditing = editingId === project.id;
            const isBusy = busyId === project.id;

            return (
              <div
                key={project.id}
                className="lab-card lab-card-hover flex flex-col justify-between gap-3.5 rounded-2xl p-4 lg:flex-row lg:items-center"
              >
                {isEditing ? (
                  <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        ชื่อโครงการหรือรายวิชา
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
                        ครูที่ปรึกษาประจำวิชา
                      </label>
                      <select
                        value={editAdvisorEmail}
                        onChange={(e) => setEditAdvisorEmail(e.target.value)}
                        disabled={isBusy}
                        className="lab-input px-3 py-2 text-base sm:text-sm"
                      >
                        <option value="">ไม่ระบุครูที่ปรึกษา</option>
                        {adminMembers.map((member) => (
                          <option key={member.email} value={member.email}>
                            {member.full_name
                              ? `${member.full_name} — ${member.email}`
                              : member.email}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{project.name}</h4>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          project.is_active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {project.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                      </span>
                    </div>
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <UserAdminIcon className="h-3.5 w-3.5 text-blue-600" />
                      <span>
                        ครูที่ปรึกษา:{' '}
                        {project.advisor_name
                          ? `${project.advisor_name}${project.advisor_email ? ` • ${project.advisor_email}` : ''}`
                          : 'ไม่ระบุครูที่ปรึกษา'}
                      </span>
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || !editName.trim()}
                        onClick={() => handleSaveEdit(project.id)}
                        className="lab-btn-primary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        <CheckCircleIcon className="h-4 w-4" />
                        <span>{isBusy ? 'กำลังบันทึก...' : 'บันทึก'}</span>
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
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEdit(project)}
                        className="lab-btn-secondary inline-flex min-h-[40px] items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(project)}
                        className={`inline-flex min-h-[40px] items-center justify-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                          project.is_active
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {project.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeletingProject(project)}
                        title="ลบโครงการหรือรายวิชา"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 disabled:opacity-50"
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
        isOpen={Boolean(deletingProject)}
        title="ยืนยันลบโครงการหรือรายวิชา"
        message={
          deletingProject
            ? `ต้องการลบ "${deletingProject.name}" ออกจากระบบใช่หรือไม่ คำขอจองที่ผ่านมาจะยังคงเก็บชื่อโครงการเดิมไว้ในสถิติ`
            : ''
        }
        confirmLabel="ยืนยันลบรายการ"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingProject(null)}
      />
    </div>
  );
}
