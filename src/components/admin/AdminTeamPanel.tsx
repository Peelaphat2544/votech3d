import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import { isStaffSchoolEmail } from '../../lib/auth';
import type { UserRoleRecord } from '../../types/database';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAdminIcon } from '../icons/SvgIcons';

interface AdminTeamPanelProps {
  members: UserRoleRecord[];
  currentUserEmail: string;
  isOwner: boolean;
  onRefresh: () => Promise<void>;
  onOwnershipTransferred: () => Promise<void>;
  onNotify: (notice: { type: 'success' | 'warning'; text: string }) => void;
}

type PendingAction =
  | { type: 'remove'; member: UserRoleRecord }
  | { type: 'transfer'; member: UserRoleRecord };

export function AdminTeamPanel({
  members,
  currentUserEmail,
  isOwner,
  onRefresh,
  onOwnershipTransferred,
  onNotify,
}: AdminTeamPanelProps) {
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const normalizedMe = currentUserEmail.trim().toLowerCase();

  const sortedMembers = [...members].sort((a, b) => {
    if (a.role === 'owner' && b.role !== 'owner') return -1;
    if (b.role === 'owner' && a.role !== 'owner') return 1;
    return a.email.localeCompare(b.email);
  });

  async function handleAddAdmin(e: FormEvent) {
    e.preventDefault();
    if (!isOwner || adding) return;
    setFormError(null);

    const normalizedEmail = emailInput.trim().toLowerCase();
    if (!normalizedEmail) {
      setFormError('กรุณากรอกอีเมลบุคลากร');
      return;
    }

    if (!isStaffSchoolEmail(normalizedEmail)) {
      setFormError('กรุณาระบุอีเมลบุคลากร @psuwit.ac.th ที่ไม่ใช่รหัสนักเรียน');
      return;
    }

    setAdding(true);
    try {
      const { error } = await supabase.rpc('add_admin_member', {
        target_email: normalizedEmail,
        target_name: nameInput.trim() || null,
      });

      if (error) {
        throw new Error(error.message);
      }

      setEmailInput('');
      setNameInput('');
      onNotify({
        type: 'success',
        text: `เพิ่ม ${normalizedEmail} เป็นผู้ดูแลระบบเรียบร้อยแล้ว`,
      });
      await onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'ไม่สามารถเพิ่มผู้ดูแลระบบได้');
    } finally {
      setAdding(false);
    }
  }

  async function handleConfirmAction() {
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    setFormError(null);

    try {
      if (pendingAction.type === 'remove') {
        const { error } = await supabase.rpc('remove_admin_member', {
          target_email: pendingAction.member.email,
        });
        if (error) throw new Error(error.message);

        onNotify({
          type: 'success',
          text: `ถอดสิทธิ์ผู้ดูแลของ ${pendingAction.member.email} เรียบร้อยแล้ว`,
        });
        setPendingAction(null);
        await onRefresh();
      } else {
        const targetEmail = pendingAction.member.email;
        const { error } = await supabase.rpc('transfer_ownership', {
          target_email: targetEmail,
        });
        if (error) throw new Error(error.message);

        setPendingAction(null);
        await onOwnershipTransferred();
        await onRefresh();
        onNotify({
          type: 'success',
          text: `โอนสิทธิ์เจ้าของระบบให้ ${targetEmail} เรียบร้อยแล้ว คุณเปลี่ยนสถานะเป็นผู้ดูแลระบบ`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่';
      setPendingAction(null);
      setFormError(msg);
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {isOwner ? (
        <form onSubmit={handleAddAdmin} className="lab-card space-y-4 rounded-3xl p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="font-display-tight text-base font-bold text-slate-900">
              เพิ่มผู้ดูแลระบบ
            </h2>
            <p className="text-xs leading-relaxed text-slate-500">
              กำหนดเฉพาะอีเมลบุคลากร @psuwit.ac.th ที่ได้รับอนุญาตให้จัดการระบบ สามารถเพิ่มล่วงหน้าก่อนเข้าสู่ระบบครั้งแรกได้
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                อีเมลบุคลากร *
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="เช่น teacher@psuwit.ac.th"
                className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                ชื่อผู้ดูแล
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="เช่น ครูสมชาย ใจดี"
                className="lab-input px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>

            <div className="flex items-end sm:col-span-3">
              <button
                type="submit"
                disabled={adding}
                className="lab-btn-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adding ? 'กำลังเพิ่ม...' : 'เพิ่มผู้ดูแล'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/75 px-4 py-3.5 text-xs leading-relaxed text-blue-900">
          คุณมีสิทธิ์ผู้ดูแลระบบ สามารถจัดการคิวพิมพ์ เครื่องพิมพ์ ภาคเรียน และส่งออก CSV ได้ เฉพาะเจ้าของระบบเท่านั้นที่เพิ่มหรือถอดผู้ดูแล และโอนสิทธิ์เจ้าของได้
        </div>
      )}

      <section className="lab-card space-y-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-4">
          <div>
            <h2 className="font-display-tight text-base font-bold text-slate-900">
              รายชื่อผู้ดูแลระบบ
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              บุคลากรที่ไม่ได้อยู่ในรายชื่อนี้จะใช้งานได้เฉพาะสิทธิ์จองคิวทั่วไป
            </p>
          </div>
          <span className="num-tabular rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            ทั้งหมด {sortedMembers.length} คน
          </span>
        </div>

        {!isOwner && formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
          >
            {formError}
          </div>
        )}

        <div className="space-y-3">
          {sortedMembers.map((member) => {
            const memberIsOwner = member.role === 'owner';
            const isMe = member.email.toLowerCase() === normalizedMe;
            const displayName = member.full_name?.trim() || member.email.split('@')[0];

            return (
              <div
                key={member.email}
                className={`flex flex-col gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-center sm:justify-between ${
                  memberIsOwner
                    ? 'border-amber-200/90 bg-gradient-to-r from-amber-50/60 via-white to-white'
                    : 'border-slate-200/85 bg-white/90'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {member.avatar_url ? (
                    <img
                      src={member.avatar_url}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-blue-100"
                    />
                  ) : (
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                        memberIsOwner
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-blue-200 bg-blue-50 text-blue-600'
                      }`}
                    >
                      <UserAdminIcon className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          memberIsOwner
                            ? 'border-amber-200 bg-amber-100/90 text-amber-800'
                            : 'border-blue-200 bg-blue-50 text-blue-700'
                        }`}
                      >
                        {memberIsOwner ? 'เจ้าของระบบ' : 'ผู้ดูแลระบบ'}
                      </span>
                      {isMe && (
                        <span className="inline-flex items-center rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          คุณ
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span className="break-all font-medium">{member.email}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          member.user_id ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            member.user_id ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        {member.user_id ? 'เข้าใช้งานแล้ว' : 'รอเข้าสู่ระบบครั้งแรก'}
                      </span>
                    </div>
                  </div>
                </div>

                {isOwner && !memberIsOwner && (
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                    <button
                      type="button"
                      onClick={() => setPendingAction({ type: 'transfer', member })}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                    >
                      โอนเจ้าของ
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingAction({ type: 'remove', member })}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      ถอดสิทธิ์
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <ConfirmModal
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'transfer'
            ? 'ยืนยันการโอนสิทธิ์เจ้าของระบบ'
            : 'ยืนยันการถอดสิทธิ์ผู้ดูแลระบบ'
        }
        message={
          pendingAction?.type === 'transfer'
            ? `ต้องการโอนสิทธิ์เจ้าของระบบให้ ${pendingAction.member.email} ใช่หรือไม่ หลังโอนแล้วคุณจะเปลี่ยนสถานะเป็นผู้ดูแลระบบ และไม่สามารถเพิ่มหรือถอดผู้ดูแลได้จนกว่าเจ้าของคนใหม่จะโอนสิทธิ์คืน`
            : `ต้องการถอดสิทธิ์ผู้ดูแลระบบของ ${pendingAction?.member.email ?? ''} ใช่หรือไม่ บัญชีนี้จะไม่สามารถเข้าหน้าจัดการระบบได้อีก`
        }
        confirmLabel={pendingAction?.type === 'transfer' ? 'ยืนยันโอนเจ้าของ' : 'ถอดสิทธิ์'}
        variant="danger"
        isLoading={actionBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
