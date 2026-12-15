import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangleIcon,
  BookGuideIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  MailCheckIcon,
  PrinterIcon,
  TicketCodeIcon,
  UploadModelIcon,
  UserAdminIcon,
} from '../icons/SvgIcons';

const BOOKING_GUIDE_STEPS = [
  {
    step: 1,
    title: 'เข้าสู่ระบบด้วยบัญชีโรงเรียน',
    description:
      'ลงชื่อเข้าใช้งานด้วยบัญชี Google @psuwit.ac.th ระบบจะเชื่อมต่อข้อมูลชื่อ โปรไฟล์ และสิทธิ์การใช้งานให้อัตโนมัติ',
    icon: UserAdminIcon,
    accent: 'border-blue-200/80 bg-blue-50/90 text-blue-600',
  },
  {
    step: 2,
    title: 'กรอกข้อมูล เลือกครู และแนบไฟล์',
    description:
      'เลือกโหมดทราบเวลาพิมพ์เพื่อแนบภาพ Slicer และมาพิมพ์ด้วยตนเอง หรือโหมดประเมินเวลาพิมพ์เพื่อแนบไฟล์ .stl สูงสุด 10 ไฟล์ ไฟล์ละไม่เกิน 50 MB พร้อมเลือกครูผู้รับผิดชอบ ชนิดและสีเส้นพลาสติก วันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.',
    icon: UploadModelIcon,
    accent: 'border-sky-200/80 bg-sky-50/90 text-sky-600',
  },
  {
    step: 3,
    title: 'เก็บรหัสยืนยัน 6 หลักทันที',
    description:
      'เมื่อส่งคำขอสำเร็จ ระบบจะแสดงรหัสรับชิ้นงาน 6 หลักบนหน้าจอทันทีพร้อมส่งสำเนาไปยังอีเมลโรงเรียนของท่าน',
    icon: TicketCodeIcon,
    accent: 'border-indigo-200/80 bg-indigo-50/90 text-indigo-600',
  },
  {
    step: 4,
    title: 'ติดตามคิวพิมพ์แบบเรียลไทม์',
    description:
      'ตรวจสอบผลการอนุมัติ เลขเครื่องพิมพ์ และรอบเวลาได้ตลอดเวลาในหน้าปฏิทินและงานของฉัน พร้อมยกเลิกคำขอด้วยตนเองได้ขณะรออนุมัติ',
    icon: ClockIcon,
    accent: 'border-amber-200/80 bg-amber-50/90 text-amber-600',
  },
  {
    step: 5,
    title: 'พิมพ์งานและแสดงรหัสรับชิ้นงาน',
    description:
      'ดำเนินการพิมพ์ตามรูปแบบที่เลือก เมื่อชิ้นงานพิมพ์เสร็จสมบูรณ์ให้นำรหัสยืนยัน 6 หลักแสดงต่อครูผู้ดูแลเพื่อยืนยันและปิดงาน',
    icon: CheckCircleIcon,
    accent: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-600',
  },
] as const;

const PICKUP_STEPS = [
  {
    step: 1,
    title: 'ตรวจสอบสถานะและเลขเครื่อง',
    description:
      'ตรวจสอบหน้างานของฉันหรืออีเมลโรงเรียนเพื่อยืนยันว่าคำขอได้รับอนุมัติแล้ว รวมถึงเลขเครื่องพิมพ์และรอบเวลา',
    icon: MailCheckIcon,
    accent: 'border-blue-200/80 bg-blue-50/90 text-blue-600',
  },
  {
    step: 2,
    title: 'เตรียมรหัสยืนยัน 6 หลัก',
    description:
      'เปิดตรวจสอบรหัสรับชิ้นงานได้ตลอดเวลาจากหน้างานของฉันหรืออีเมลยืนยัน กดปุ่มคัดลอกหรือเปิดหน้าจอเตรียมไว้ล่วงหน้า',
    icon: TicketCodeIcon,
    accent: 'border-indigo-200/80 bg-indigo-50/90 text-indigo-600',
  },
  {
    step: 3,
    title: 'ติดต่อห้องพิมพ์ 3 มิติในเวลาทำการ',
    description:
      'ติดต่อครูผู้ดูแลในวันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น. พร้อมแจ้งชื่อชิ้นงาน ชื่อผู้จอง และชั้นเรียน',
    icon: CalendarIcon,
    accent: 'border-sky-200/80 bg-sky-50/90 text-sky-600',
  },
  {
    step: 4,
    title: 'แจ้งรหัสให้ครูปิดงานและรับชิ้นงาน',
    description:
      'แจ้งรหัสยืนยัน 6 หลักให้ครูกรอกปิดงานในระบบ ตรวจสอบความเรียบร้อยของชิ้นงานให้ครบถ้วนแล้วรับชิ้นงานกลับได้ทันที',
    icon: CheckCircleIcon,
    accent: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-600',
  },
] as const;

export function StudentGuideSection() {
  const [pickupModeTab, setPickupModeTab] = useState<'self' | 'teacher'>('self');

  return (
    <div className="space-y-6">
      {/* Part 1: 5-Step Booking Guide */}
      <section
        aria-labelledby="student-guide-heading"
        className="lab-card rounded-3xl p-5 sm:p-7"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
              <BookGuideIcon className="h-3.5 w-3.5" />
              <span>คู่มือสำหรับนักเรียน</span>
            </span>
            <h2
              id="student-guide-heading"
              className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl"
            >
              ขั้นตอนการจองคิวพิมพ์ 3 มิติ
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
              ปฏิบัติตาม 5 ขั้นตอนเพื่อส่งไฟล์ จองคิว และรับชิ้นงานอย่างเป็นระบบ
            </p>
          </div>

          <Link
            to="/book"
            className="lab-btn-primary hidden min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold sm:inline-flex"
          >
            <PrinterIcon className="h-4 w-4" />
            <span>เริ่มจองคิวพิมพ์</span>
          </Link>
        </div>

        <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {BOOKING_GUIDE_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <li
                key={item.step}
                style={{ '--stagger': idx } as CSSProperties}
                className="lab-card lab-card-hover animate-stagger flex flex-col gap-3 rounded-2xl p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="num-tabular inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-2 text-[11px] font-bold text-slate-600">
                    {item.step}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display-tight text-sm font-bold leading-snug text-slate-900">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-5 flex justify-center sm:hidden">
          <Link
            to="/book"
            className="lab-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <PrinterIcon className="h-4 w-4" />
            <span>เริ่มจองคิวพิมพ์</span>
          </Link>
        </div>
      </section>

      {/* Part 2: Pickup Procedure Guide */}
      <section
        id="pickup-guide"
        aria-labelledby="pickup-guide-heading"
        className="lab-card scroll-mt-24 rounded-3xl p-5 sm:p-7"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
              <TicketCodeIcon className="h-3.5 w-3.5" />
              <span>คู่มือการรับชิ้นงาน</span>
            </span>
            <h2
              id="pickup-guide-heading"
              className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl"
            >
              วิธีการมารับชิ้นงานและยืนยันรหัส
            </h2>
            <p className="text-xs leading-relaxed text-slate-500">
              เตรียมรหัสยืนยัน 6 หลักให้พร้อม เพื่อให้ครูตรวจสอบและปิดงานได้อย่างรวดเร็ว
            </p>
          </div>

          <div className="inline-flex w-full rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setPickupModeTab('self')}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
                pickupModeTab === 'self'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PrinterIcon className="h-3.5 w-3.5" />
              <span>กรณีมาพิมพ์เอง</span>
            </button>
            <button
              type="button"
              onClick={() => setPickupModeTab('teacher')}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none ${
                pickupModeTab === 'teacher'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserAdminIcon className="h-3.5 w-3.5" />
              <span>กรณีให้ครูพิมพ์ให้</span>
            </button>
          </div>
        </div>

        <div
          key={pickupModeTab}
          className={`animate-tab-fade mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
            pickupModeTab === 'self'
              ? 'border-sky-200/85 bg-sky-50/75 text-sky-900'
              : 'border-amber-200/90 bg-amber-50/85 text-amber-900'
          }`}
        >
          {pickupModeTab === 'self' ? (
            <PrinterIcon className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          ) : (
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <p>
            {pickupModeTab === 'self'
              ? 'สำหรับโหมดทราบเวลาพิมพ์และโหมดประเมินเวลาพิมพ์ที่เลือกมาพิมพ์ด้วยตนเอง นักเรียนต้องมาใช้งานเครื่องพิมพ์ตรงตามวันและเวลาที่ได้รับอนุมัติ เมื่อพิมพ์เสร็จแล้วแจ้งรหัส 6 หลักให้ครูปิดงานก่อนรับชิ้นงานกลับ'
              : 'สำหรับโหมดประเมินเวลาพิมพ์ที่เลือกให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด กรุณาตรวจสอบกำหนดการจากอีเมลผลประเมินหรือในหน้างานของฉันก่อนมารับชิ้นงาน'}
          </p>
        </div>

        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PICKUP_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <li
                key={item.step}
                style={{ '--stagger': idx } as CSSProperties}
                className="lab-card lab-card-hover animate-stagger flex flex-col gap-3 rounded-2xl p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${item.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="num-tabular inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-emerald-50 px-2 text-[11px] font-bold text-emerald-700">
                    ขั้นที่ {item.step}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display-tight text-sm font-bold leading-snug text-slate-900">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 sm:text-sm">
          <span>หากไม่พบรหัสยืนยันรับชิ้นงาน สามารถตรวจสอบได้ตลอดเวลาที่หน้างานของฉัน</span>
          <Link
            to="/my-bookings"
            className="lab-btn-secondary inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
          >
            <TicketCodeIcon className="h-3.5 w-3.5 text-blue-600" />
            <span>ตรวจสอบรหัสในหน้างานของฉัน</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
