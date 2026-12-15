import { useState, type CSSProperties } from 'react';
import {
  AlertTriangleIcon,
  BookGuideIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  CsvExportIcon,
  PrinterIcon,
  TicketCodeIcon,
  TrashIcon,
  UserAdminIcon,
} from '../icons/SvgIcons';

export type AdminGuideTargetTab = 'pending' | 'active' | 'terms' | 'csv' | 'admins';

interface AdminGuidePanelProps {
  isOwner: boolean;
  onNavigateTab: (tab: AdminGuideTargetTab) => void;
}

type GuideSectionFilter = 'all' | 'queue' | 'pickup' | 'management';

interface AdminGuideCard {
  id: string;
  category: Exclude<GuideSectionFilter, 'all'>;
  stepNumber: number;
  title: string;
  badge: string;
  summary: string;
  bullets: string[];
  targetTab: AdminGuideTargetTab;
  targetLabel: string;
  icon: typeof ClockIcon;
  accent: string;
}

const ADMIN_GUIDE_CARDS: AdminGuideCard[] = [
  {
    id: 'review-approve',
    category: 'queue',
    stepNumber: 1,
    title: 'ตรวจสอบคำขอและอนุมัติคิวพิมพ์',
    badge: 'คิวรออนุมัติ',
    summary:
      'เปิดตรวจสอบไฟล์โมเดลหรือภาพ Slicer จาก Google Drive ตรวจสอบรูปแบบการพิมพ์ แล้วจัดสรรเครื่องพิมพ์และเวลาเริ่มต้นให้เหมาะสม',
    bullets: [
      'สังเกตป้าย มาพิมพ์ด้วยตนเอง เทียบกับป้าย ให้ครูพิมพ์ให้ ที่ไม่รับรองเวลาเสร็จตามกำหนด และดูชนิดกับสีเส้นพลาสติกที่นักเรียนเลือกไว้',
      'โหมดทราบเวลาพิมพ์แนบภาพ Slicer และเวลาพิมพ์เป็นหลัก ส่วนโหมดประเมินเวลาพิมพ์มีไฟล์ .stl สูงสุด 10 ไฟล์ พร้อมปุ่มแจ้งผลประเมินเวลาส่งอีเมลนัดวันพิมพ์และรับชิ้นงานให้นักเรียน',
      'กำหนดเวลาเริ่มพิมพ์ได้เฉพาะวันจันทร์–ศุกร์ ช่วง 09:00 – 18:00 น. พร้อมเลือกเวลาเผื่อพักเครื่อง 15–30 นาที ระบบจะคำนวณเวลาสิ้นสุดและกันคิวชนให้อัตโนมัติ',
      'เมื่อกดอนุมัติ ระบบจะส่งอีเมลแจ้งเลขเครื่อง รอบเวลา และรหัสยืนยัน 6 หลักไปยังอีเมลนักเรียนทันที',
    ],
    targetTab: 'pending',
    targetLabel: 'ไปที่คิวรออนุมัติ',
    icon: ClockIcon,
    accent: 'border-blue-200/80 bg-blue-50/90 text-blue-600',
  },
  {
    id: 'reject-cleanup',
    category: 'queue',
    stepNumber: 2,
    title: 'ปฏิเสธคำขอและล้างไฟล์อัตโนมัติ',
    badge: 'คิวรออนุมัติ',
    summary:
      'หากไฟล์ไม่สมบูรณ์ เวลาเกินเกณฑ์ หรือรายละเอียดไม่ชัดเจน สามารถกดปฏิเสธพร้อมระบุเหตุผลให้นักเรียนแก้ไขและส่งใหม่ได้',
    bullets: [
      'กรอกเหตุผลการปฏิเสธให้ชัดเจน เพื่อให้นักเรียนเห็นคำแนะนำในหน้างานของฉัน',
      'หลังปฏิเสธคำขอ ระบบจะสั่งลบไฟล์ชิ้นงานและภาพ Slicer ใน Google Drive อัตโนมัติทันทีเพื่อลดการใช้พื้นที่',
      'ประวัติรายการที่ถูกปฏิเสธจะถูกลบออกจากระบบอัตโนมัติเมื่อครบ 5 วันทำการ',
    ],
    targetTab: 'pending',
    targetLabel: 'ตรวจสอบคำขอค้างอยู่',
    icon: TrashIcon,
    accent: 'border-rose-200/80 bg-rose-50/90 text-rose-600',
  },
  {
    id: 'schedule-status',
    category: 'pickup',
    stepNumber: 3,
    title: 'จัดการตารางพิมพ์และสถานะเครื่อง 4 เครื่อง',
    badge: 'ตารางพิมพ์',
    summary:
      'ติดตามคิวที่อนุมัติแล้วได้ทั้งแบบรายการและแบบปฏิทิน พร้อมอัปเดตสถานะเครื่องพิมพ์ทั้ง 4 เครื่องให้หน้าแรกแสดงผลตรงตามจริง',
    bullets: [
      'อัปเดตสถานะเครื่องพิมพ์แต่ละเครื่องเป็น ว่าง กำลังพิมพ์ หรือ ปิดปรับปรุง เพื่อให้หน้าแรกอัปเดตแบบเรียลไทม์',
      'สลับมุมมอง ปฏิทิน ในแท็บตารางพิมพ์เพื่อตรวจความหนาแน่นรายวันและกรองดูแยกทีละเครื่องได้',
      'ตรวจสอบป้าย มาพิมพ์เอง เพื่อรอรับนักเรียนตามนัด หรือป้าย ให้ครูพิมพ์ให้ เพื่อวางแผนพิมพ์ตามคิวที่เหมาะสม',
    ],
    targetTab: 'active',
    targetLabel: 'ไปที่ตารางพิมพ์',
    icon: PrinterIcon,
    accent: 'border-sky-200/80 bg-sky-50/90 text-sky-600',
  },
  {
    id: 'verify-pickup-close',
    category: 'pickup',
    stepNumber: 4,
    title: 'ตรวจรหัส 6 หลักและปิดงานส่งมอบชิ้นงาน',
    badge: 'ตารางพิมพ์',
    summary:
      'เมื่อพิมพ์เสร็จและนักเรียนมารับชิ้นงาน ให้กดปุ่มปิดงานและกรอกรหัสยืนยัน 6 หลักเพื่อยืนยันตัวตนก่อนส่งมอบ',
    bullets: [
      'ขอรหัสยืนยัน 6 หลักจากนักเรียนในหน้างานของฉันหรืออีเมลโรงเรียน แล้วกรอกลงในหน้าต่างปิดงาน',
      'หากนักเรียนไม่สามารถแสดงรหัสได้ในกรณีจำเป็น สามารถเลือกช่องทำเครื่องหมาย ปิดงานกรณีฉุกเฉินโดยผู้ดูแลระบบ เพื่อดำเนินการแทนได้',
      'เมื่อยืนยันปิดงานสำเร็จ ระบบจะบันทึกเวลาเสร็จสิ้นและลบไฟล์ใน Google Drive อัตโนมัติทันที โดยยังเก็บข้อมูลไว้สำหรับรายงาน CSV',
    ],
    targetTab: 'active',
    targetLabel: 'เปิดหน้าปิดงาน',
    icon: TicketCodeIcon,
    accent: 'border-emerald-200/80 bg-emerald-50/90 text-emerald-600',
  },
  {
    id: 'terms-csv',
    category: 'management',
    stepNumber: 5,
    title: 'จัดการภาคเรียนและส่งออกรายงาน CSV',
    badge: 'ภาคเรียน • CSV',
    summary:
      'ตั้งชื่อภาคเรียนที่ใช้งานเพื่อจัดกลุ่มข้อมูลการจอง และดาวน์โหลดรายงานการใช้งานเปิดใน Excel ภาษาไทยได้ทันที',
    bullets: [
      'การเปิดใช้งานภาคเรียนใช้สำหรับผูกหมวดหมู่รายงานเท่านั้น ระบบยังคงเปิดรับจองวันจันทร์–ศุกร์ได้ตลอดทั้งปี',
      'ในแท็บส่งออก CSV มีแหล่งข้อมูลสถิติถาวรรายภาคเรียนซึ่งยังคงเก็บข้อมูลครบแม้ผู้จองจะกดซ่อนประวัติ หรือระบบล้างคิวไม่อนุมัติครบ 5 วันทำการแล้ว',
      'ไฟล์ CSV เข้ารหัส UTF-8 พร้อม BOM รองรับภาษาไทยใน Microsoft Excel ทันที รวมถึงคอลัมน์ชนิดเส้นพลาสติก ครูผู้รับผิดชอบ และรูปแบบการพิมพ์',
    ],
    targetTab: 'csv',
    targetLabel: 'ไปที่ส่งออก CSV',
    icon: CsvExportIcon,
    accent: 'border-indigo-200/80 bg-indigo-50/90 text-indigo-600',
  },
  {
    id: 'team-line',
    category: 'management',
    stepNumber: 6,
    title: 'จัดการทีมผู้ดูแล โอนเจ้าของ และแจ้งเตือน LINE OA',
    badge: 'ผู้ดูแลระบบ',
    summary:
      'กำหนดรายชื่อบุคลากรที่เข้าถึงหน้าจัดการระบบได้หลายคน และเพิ่มเพื่อน LINE OA เพื่อรับแจ้งเตือนทันทีเมื่อมีคำขอใหม่',
    bullets: [
      'ระบบอนุญาตเฉพาะบุคลากรที่อยู่ในรายชื่อผู้ดูแลเท่านั้น อีเมลบุคลากรที่ไม่ได้เพิ่มจะเห็นเฉพาะมุมมองผู้จอง',
      'เจ้าของระบบสามารถเพิ่มหรือถอดสิทธิ์ผู้ดูแลหลายคน และโอนสิทธิ์เจ้าของให้ผู้ดูแลท่านอื่นได้ทุกเมื่อ',
      'สแกน QR Code LINE OA ด้านล่างหน้าผู้ดูแลเพื่อรับแจ้งเตือนคำขอจองใหม่พร้อมลิงก์ไฟล์และช่วงเวลาที่จองทันที',
    ],
    targetTab: 'admins',
    targetLabel: 'ไปที่จัดการผู้ดูแล',
    icon: UserAdminIcon,
    accent: 'border-amber-200/80 bg-amber-50/90 text-amber-600',
  },
];

const PRINTER_TIERS = [
  { id: 'เครื่องที่ 1 และ 2', duration: 'ไม่เกิน 2 ชั่วโมง', note: 'งานขนาดเล็ก พิมพ์เร็ว รอบสั้น' },
  { id: 'เครื่องที่ 3', duration: '2 – 5 ชั่วโมง', note: 'งานขนาดกลาง รายละเอียดปานกลาง' },
  { id: 'เครื่องที่ 4', duration: 'มากกว่า 5 ชั่วโมง', note: 'งานขนาดใหญ่ พิมพ์ต่อเนื่องระยะยาว' },
] as const;

export function AdminGuidePanel({ isOwner, onNavigateTab }: AdminGuidePanelProps) {
  const [filter, setFilter] = useState<GuideSectionFilter>('all');

  const visibleCards =
    filter === 'all'
      ? ADMIN_GUIDE_CARDS
      : ADMIN_GUIDE_CARDS.filter((card) => card.category === filter);

  return (
    <div className="space-y-5">
      {/* Admin Mascot Header Banner */}
      <section className="lab-card relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-indigo-100/60 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-blue-200/80 bg-white p-1 shadow-xs sm:h-20 sm:w-20">
              <img
                src="/votech3d-mascot.jpg"
                alt="มาสคอตน้องโวเทค คู่มือผู้ดูแลระบบ"
                className="h-full w-full rounded-xl object-contain"
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
                  <BookGuideIcon className="h-3.5 w-3.5" />
                  <span>คู่มือการใช้งานผู้ดูแลระบบ</span>
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                    isOwner
                      ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                      : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  }`}
                >
                  {isOwner ? 'สิทธิ์ของคุณ: เจ้าของระบบ' : 'สิทธิ์ของคุณ: ผู้ดูแลระบบ'}
                </span>
              </div>
              <h2 className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl">
                ขั้นตอนการดูแลคิวพิมพ์ 3 มิติ Votech 3D
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                สรุปแนวทางการตรวจสอบ อนุมัติ ปิดงานด้วยรหัส 6 หลัก และจัดการข้อมูลสำหรับครูและผู้ดูแลระบบ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/85 p-1">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'queue', label: 'อนุมัติ / ปฏิเสธ' },
                { id: 'pickup', label: 'ตาราง / ปิดงาน' },
                { id: 'management', label: 'รายงาน / ทีม' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  filter === item.id
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Step Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {visibleCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <article
              key={card.id}
              style={{ '--stagger': idx } as CSSProperties}
              className="lab-card lab-card-hover animate-stagger flex flex-col justify-between gap-4 rounded-2xl p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <span className="num-tabular text-[11px] font-bold text-slate-400">
                        หัวข้อที่ {card.stepNumber} • {card.badge}
                      </span>
                      <h3 className="font-display-tight text-base font-bold text-slate-900">
                        {card.title}
                      </h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed font-medium text-slate-600">{card.summary}</p>

                <ul className="space-y-2 border-t border-slate-200/75 pt-3">
                  {card.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                    >
                      <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-slate-200/75 pt-3">
                <button
                  type="button"
                  onClick={() => onNavigateTab(card.targetTab)}
                  className="lab-btn-secondary inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold sm:w-auto"
                >
                  <Icon className="h-4 w-4 text-blue-600" />
                  <span>{card.targetLabel}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Quick Reference: Printer Tiers & Role Matrix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="lab-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <PrinterIcon className="h-4 w-4 text-blue-600" />
            <h3 className="font-display-tight text-sm font-bold text-slate-900">
              เกณฑ์การเลือกเครื่องพิมพ์ 4 เครื่อง
            </h3>
          </div>
          <div className="space-y-2">
            {PRINTER_TIERS.map((tier) => (
              <div
                key={tier.id}
                className="flex flex-col justify-between gap-1 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{tier.id}</p>
                  <p className="text-[11px] text-slate-500">{tier.note}</p>
                </div>
                <span className="num-tabular inline-flex w-fit rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  {tier.duration}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lab-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-indigo-600" />
            <h3 className="font-display-tight text-sm font-bold text-slate-900">
              สรุปสิทธิ์เจ้าของระบบและผู้ดูแลระบบ
            </h3>
          </div>
          <div className="space-y-2 text-xs">
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-3">
              <p className="font-bold text-indigo-900">เจ้าของระบบ</p>
              <p className="mt-0.5 leading-relaxed text-indigo-800/90">
                ใช้งานฟังก์ชันจัดการคิวทั้งหมด พร้อมสิทธิ์เพิ่มหรือถอดผู้ดูแลระบบ และโอนสิทธิ์เจ้าของให้ผู้ดูแลท่านอื่นได้
              </p>
            </div>
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3">
              <p className="font-bold text-blue-900">ผู้ดูแลระบบ</p>
              <p className="mt-0.5 leading-relaxed text-blue-800/90">
                อนุมัติ ปฏิเสธ ปรับสถานะเครื่องพิมพ์ ปิดงานด้วยรหัส 6 หลัก จัดการภาคเรียน และส่งออกรายงาน CSV
              </p>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/85 bg-amber-50/80 p-3 text-amber-900">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-relaxed">
                หากพบข้อความลบไฟล์ใน Google Drive ไม่สำเร็จ กรุณาออกจากระบบและเข้าสู่ระบบใหม่ ระบบยังมีรอบล้างไฟล์อัตโนมัติรายวันช่วยดูแลเพิ่มเติม
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
