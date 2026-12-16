import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { deleteBookingDriveFiles } from '../lib/storage';
import { useAuth } from '../hooks/useAuth';
import { usePrinters } from '../hooks/usePrinters';
import type {
  AcademicTerm,
  Booking,
  BookingProject,
  PrinterStatus,
  UsageLog,
  UserRoleRecord,
} from '../types/database';
import { PendingQueuePanel } from '../components/admin/PendingQueuePanel';
import { ActivePrintsPanel } from '../components/admin/ActivePrintsPanel';
import { PrinterManagerPanel } from '../components/admin/PrinterManagerPanel';
import { ProjectManagerPanel } from '../components/admin/ProjectManagerPanel';
import { TermManagerPanel } from '../components/admin/TermManagerPanel';
import { CsvExportPanel } from '../components/admin/CsvExportPanel';
import { AdminTeamPanel } from '../components/admin/AdminTeamPanel';
import { AdminGuidePanel } from '../components/admin/AdminGuidePanel';
import lineOaQr from '../../poster_th_3_1.png';
import {
  BookGuideIcon,
  CalendarIcon,
  ClockIcon,
  CsvExportIcon,
  PrinterIcon,
  SlicerLayersIcon,
  UserAdminIcon,
} from '../components/icons/SvgIcons';

type AdminTab = 'pending' | 'active' | 'printers' | 'projects' | 'terms' | 'csv' | 'admins' | 'guide';

const VALID_ADMIN_TABS: readonly AdminTab[] = [
  'pending',
  'active',
  'printers',
  'projects',
  'terms',
  'csv',
  'admins',
  'guide',
];

function parseAdminTabParam(value: string | null): AdminTab {
  if (value && (VALID_ADMIN_TABS as readonly string[]).includes(value)) {
    return value as AdminTab;
  }
  return 'pending';
}

export function AdminPage() {
  const { user, isOwner, refreshRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<AdminTab>(() => parseAdminTabParam(searchParams.get('tab')));
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [projects, setProjects] = useState<BookingProject[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [adminMembers, setAdminMembers] = useState<UserRoleRecord[]>([]);
  const [notice, setNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const { printers, refresh: refreshPrinters } = usePrinters();

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && (VALID_ADMIN_TABS as readonly string[]).includes(paramTab)) {
      setTab(paramTab as AdminTab);
    }
  }, [searchParams]);

  function handleSelectTab(nextTab: AdminTab) {
    setTab(nextTab);
    if (nextTab === 'pending') {
      if (searchParams.has('tab')) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('tab');
        setSearchParams(nextParams, { replace: true });
      }
    } else {
      setSearchParams({ tab: nextTab }, { replace: true });
    }
  }

  async function fetchAdminData() {
    const [{ data: bData }, { data: tData }, { data: mData }, { data: logData }, { data: projData }] =
      await Promise.all([
        supabase.from('bookings').select('*').order('created_at', { ascending: false }),
        supabase.from('academic_terms').select('*').order('start_date', { ascending: false }),
        supabase
          .from('users_role')
          .select('*')
          .in('role', ['owner', 'admin'])
          .order('created_at', { ascending: true }),
        supabase.from('usage_logs').select('*').order('created_at', { ascending: false }),
        supabase.from('booking_projects').select('*').order('created_at', { ascending: true }),
      ]);
    setBookings((bData as Booking[]) ?? []);
    setTerms((tData as AcademicTerm[]) ?? []);
    setAdminMembers((mData as UserRoleRecord[]) ?? []);
    setUsageLogs((logData as UsageLog[]) ?? []);
    setProjects((projData as BookingProject[]) ?? []);
  }

  useEffect(() => {
    fetchAdminData();
  }, []);

  async function handleApprove(
    bookingId: string,
    payload: {
      estimated_minutes: number;
      printer_id: number;
      start_time: string;
      buffer_minutes: number;
    }
  ) {
    const { error } = await supabase
      .from('bookings')
      .update({
        status: 'approved',
        estimated_minutes: payload.estimated_minutes,
        printer_id: payload.printer_id,
        start_time: payload.start_time,
        buffer_minutes: payload.buffer_minutes,
      })
      .eq('id', bookingId);
    if (error) throw new Error(error.message);

    // Send pickup confirmation code email to the student's @psuwit.ac.th email
    const { error: mailError } = await supabase.functions.invoke('send-pickup-email', {
      body: { bookingId },
    });

    if (mailError) {
      setNotice({
        type: 'warning',
        text: 'อนุมัติคิวแล้ว แต่ส่งอีเมลรหัสรับชิ้นงานไม่สำเร็จ นักเรียนยังดูรหัสได้ในหน้างานของฉัน',
      });
    } else {
      setNotice({
        type: 'success',
        text: 'อนุมัติคิวและส่งรหัสรับชิ้นงานไปยังอีเมลนักเรียนเรียบร้อยแล้ว',
      });
    }

    await fetchAdminData();
  }

  async function handleReject(bookingId: string, reason: string) {
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'rejected', reject_reason: reason })
      .eq('id', bookingId);
    if (error) throw new Error(error.message);

    try {
      await deleteBookingDriveFiles(bookingId);
      setNotice({
        type: 'success',
        text: 'ปฏิเสธคำขอและลบไฟล์ใน Google Drive เรียบร้อยแล้ว',
      });
    } catch {
      setNotice({
        type: 'warning',
        text: 'ปฏิเสธคำขอแล้ว แต่ลบไฟล์ใน Google Drive ไม่สำเร็จ ระบบจะล้างไฟล์ให้อัตโนมัติตามรอบ',
      });
    }

    await fetchAdminData();
  }

  async function handleComplete(bookingId: string, pickupCode: string, forceOverride: boolean) {
    const { error } = await supabase.rpc('complete_booking_with_code', {
      target_booking_id: bookingId,
      input_code: pickupCode,
      force_override: forceOverride,
    });
    if (error) throw new Error(error.message);

    try {
      await deleteBookingDriveFiles(bookingId);
      setNotice({
        type: 'success',
        text: 'ยืนยันรหัสรับชิ้นงาน ปิดงาน และลบไฟล์ใน Google Drive เรียบร้อยแล้ว',
      });
    } catch {
      setNotice({
        type: 'warning',
        text: 'ยืนยันรหัสและปิดงานแล้ว แต่ลบไฟล์ใน Google Drive ไม่สำเร็จ ระบบจะล้างไฟล์ให้อัตโนมัติตามรอบ',
      });
    }

    await fetchAdminData();
  }

  async function handleUpdatePrinterStatus(printerId: number, status: PrinterStatus) {
    await supabase.from('printers').update({ status }).eq('id', printerId);
    await refreshPrinters();
  }

  async function handleDeleteBooking(booking: Booking) {
    const hasFiles = Boolean(
      (Array.isArray(booking.drive_files) && booking.drive_files.length > 0) ||
        booking.drive_file_id ||
        booking.slicer_drive_file_id
    );

    let driveWarning = false;
    if (hasFiles) {
      try {
        await deleteBookingDriveFiles(booking.id);
      } catch {
        driveWarning = true;
      }
    }

    const { error } = await supabase.from('bookings').delete().eq('id', booking.id);
    if (error) {
      throw new Error(error.message);
    }

    setNotice({
      type: driveWarning ? 'warning' : 'success',
      text: driveWarning
        ? 'ลบคำขอจองแล้ว แต่ลบไฟล์ใน Google Drive ไม่สำเร็จ กรุณาตรวจสอบในไดรฟ์อีกครั้ง'
        : 'ลบคำขอจองและไฟล์ใน Google Drive เรียบร้อยแล้ว โดยสถิติการใช้งานยังคงบันทึกไว้',
    });

    await fetchAdminData();
  }

  async function handleEstimateSent(payload: {
    bookingId: string;
    estimatedMinutes: number;
    printDate: string;
    pickupDate: string;
    estimateSentAt: string;
    studentEmail: string;
  }) {
    setNotice({
      type: 'success',
      text: `ส่งผลประเมินเวลาพิมพ์ ${payload.estimatedMinutes} นาที ไปยัง ${payload.studentEmail} เรียบร้อยแล้ว`,
    });
    await fetchAdminData();
  }

  const pendingCount = bookings.filter((b) => b.status === 'pending').length;

  const tabs: Array<{ id: AdminTab; label: string; count?: number; icon: typeof ClockIcon }> = [
    { id: 'pending', label: 'คิวรออนุมัติ', count: pendingCount, icon: ClockIcon },
    { id: 'active', label: 'ตารางพิมพ์', icon: PrinterIcon },
    { id: 'printers', label: 'เครื่องพิมพ์', count: printers.length, icon: PrinterIcon },
    { id: 'projects', label: 'โครงการ/รายวิชา', count: projects.length, icon: SlicerLayersIcon },
    { id: 'terms', label: 'ภาคเรียน', icon: CalendarIcon },
    { id: 'csv', label: 'ส่งออก CSV', icon: CsvExportIcon },
    { id: 'admins', label: 'ผู้ดูแลระบบ', count: adminMembers.length, icon: UserAdminIcon },
    { id: 'guide', label: 'คู่มือผู้ดูแล', icon: BookGuideIcon },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600">
            <UserAdminIcon className="h-5 w-5" />
          </div>
          <h1 className="font-display-tight text-xl font-bold text-slate-900">จัดการระบบ Votech 3D</h1>
        </div>

        <div className="grid w-full grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/90 p-1.5 sm:inline-flex sm:w-auto sm:flex-wrap sm:p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTab(t.id)}
                className={`group inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:px-3.5 ${
                  active
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-700'}`} />
                <span className="truncate">{t.label}</span>
                {typeof t.count === 'number' && (
                  <span
                    className={`num-tabular rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                      active
                        ? 'bg-blue-100 text-blue-700'
                        : t.count > 0
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded-lg px-2 py-1 text-[11px] opacity-75 hover:opacity-100"
          >
            ปิด
          </button>
        </div>
      )}

      <div key={tab} className="animate-tab-fade">
        {tab === 'pending' && (
          <PendingQueuePanel
            bookings={bookings}
            printers={printers}
            onApprove={handleApprove}
            onReject={handleReject}
            onDeleteBooking={handleDeleteBooking}
            onEstimateSent={handleEstimateSent}
          />
        )}
        {tab === 'active' && (
          <ActivePrintsPanel
            bookings={bookings}
            printers={printers}
            onComplete={handleComplete}
            onUpdatePrinterStatus={handleUpdatePrinterStatus}
          />
        )}
        {tab === 'printers' && (
          <PrinterManagerPanel
            printers={printers}
            bookings={bookings}
            onRefreshPrinters={refreshPrinters}
            onNotify={setNotice}
          />
        )}
        {tab === 'projects' && (
          <ProjectManagerPanel
            projects={projects}
            adminMembers={adminMembers}
            onRefresh={fetchAdminData}
            onNotify={setNotice}
          />
        )}
        {tab === 'terms' && <TermManagerPanel terms={terms} onRefresh={fetchAdminData} />}
        {tab === 'csv' && (
          <CsvExportPanel
            bookings={bookings}
            usageLogs={usageLogs}
            terms={terms}
            printers={printers}
          />
        )}
        {tab === 'admins' && (
          <AdminTeamPanel
            members={adminMembers}
            currentUserEmail={user?.email ?? ''}
            isOwner={isOwner}
            onRefresh={fetchAdminData}
            onOwnershipTransferred={refreshRole}
            onNotify={setNotice}
          />
        )}
        {tab === 'guide' && (
          <AdminGuidePanel
            isOwner={isOwner}
            onNavigateTab={(target) => handleSelectTab(target)}
          />
        )}
      </div>

      <section className="glass-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
            <img
              src={lineOaQr}
              alt="QR Code เพิ่มเพื่อน LINE OA แจ้งเตือน Votech 3D"
              className="h-32 w-32 rounded-xl object-contain sm:h-36 sm:w-36"
            />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              LINE OA แจ้งเตือนผู้ดูแล
            </span>
            <h2 className="font-display-tight text-base font-bold text-slate-900">
              สแกนเพื่อรับแจ้งเตือนคิวพิมพ์ใหม่
            </h2>
            <p className="max-w-md text-xs leading-relaxed text-slate-600">
              ครูและผู้ดูแลระบบสามารถสแกน QR Code นี้เพื่อเพิ่มเพื่อน LINE OA และรับการแจ้งเตือนทันทีเมื่อนักเรียนส่งคำขอจองเครื่องพิมพ์ 3 มิติ
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
