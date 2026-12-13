import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircleIcon,
  ClockIcon,
  PrinterIcon,
  TicketCodeIcon,
  UploadModelIcon,
  UserAdminIcon,
} from '../icons/SvgIcons';

const GUIDE_STEPS = [
  {
    step: 1,
    title: 'เข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน',
    description: 'ลงชื่อเข้าใช้งานด้วยอีเมล @psuwit.ac.th ระบบจะซิงก์ชื่อ โปรไฟล์ และสิทธิ์การใช้งานให้อัตโนมัติ',
    icon: UserAdminIcon,
    accent: 'border-blue-200/80 bg-blue-50/90 text-blue-600',
  },
  {
    step: 2,
    title: 'กรอกข้อมูลและแนบไฟล์ชิ้นงาน',
    description:
      'เลือกแบบ A มีภาพ Slicer พร้อมเวลาพิมพ์ รองรับไฟล์ .stl และ .gcode หรือแบบ B ส่งเฉพาะไฟล์ .stl ให้ครูช่วยตั้งค่า โดยเปิดรับจองวันจันทร์–ศุกร์',
    icon: UploadModelIcon,
    accent: 'border-sky-200/80 bg-sky-50/90 text-sky-600',
  },
  {
    step: 3,
    title: 'เก็บรหัสยืนยันจากหน้าจอและอีเมล',
    description:
      'เมื่อส่งคำขอสำเร็จ ระบบจะแสดงรหัสรับชิ้นงาน 6 หลักทันทีบนหน้าจอพร้อมส่งสำเนาไปยังอีเมลโรงเรียนของคุณ',
    icon: TicketCodeIcon,
    accent: 'border-indigo-200/80 bg-indigo-50/90 text-indigo-600',
  },
  {
    step: 4,
    title: 'ติดตามสถานะและคิวพิมพ์แบบเรียลไทม์',
    description:
      'ตรวจสอบสถานะการอนุมัติ เลขเครื่อง และช่วงเวลาพิมพ์ได้ตลอดเวลา พร้อมกดยกเลิกคำขอเองได้ขณะที่ยังรอตรวจสอบ',
    icon: ClockIcon,
    accent: 'border-amber-200/80 bg-amber-50/90 text-amber-600',
  },
  {
    step: 5,
    title: 'แสดงรหัสยืนยันต่อครูเพื่อรับชิ้นงาน',
    description:
      'เมื่อชิ้นงานพิมพ์เสร็จสิ้น นำรหัสยืนยัน 6 หลักมาแสดงต่อครูผู้ดูแลเพื่อยืนยันการรับชิ้นงานและปิดงาน',
    icon: CheckCircleIcon,
    accent: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-600',
  },
] as const;

export function StudentGuideSection() {
  return (
    <section
      aria-labelledby="student-guide-heading"
      className="glass-card rounded-3xl p-5 sm:p-7"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
            คู่มือสำหรับนักเรียน
          </span>
          <h2
            id="student-guide-heading"
            className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl"
          >
            ขั้นตอนการจองคิวพิมพ์ 3 มิติ
          </h2>
          <p className="text-xs leading-relaxed text-slate-500">
            ทำตาม 5 ขั้นตอนง่าย ๆ เพื่อส่งไฟล์ จองคิว และรับชิ้นงานอย่างรวดเร็ว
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
        {GUIDE_STEPS.map((item, idx) => {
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
          <span>เริ่มจองคิวพิมพ์เลย</span>
        </Link>
      </div>
    </section>
  );
}
