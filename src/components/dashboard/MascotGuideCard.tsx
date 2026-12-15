import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  BookGuideIcon,
  CalendarIcon,
  PrinterIcon,
  SlicerLayersIcon,
  TicketCodeIcon,
} from '../icons/SvgIcons';

type MascotTopicId = 'modes' | 'pickup' | 'rules';

interface MascotTopic {
  id: MascotTopicId;
  chipLabel: string;
  headline: string;
  bullets: string[];
  ctaLabel: string;
  ctaTo?: string;
  ctaScrollTargetId?: string;
}

const TOPICS: readonly MascotTopic[] = [
  {
    id: 'modes',
    chipLabel: 'โหมดการจอง',
    headline: 'เลือกโหมดการจองให้เหมาะสมกับการใช้งาน',
    bullets: [
      'ทราบเวลาพิมพ์ แนบภาพหน้าจอโปรแกรม Slicer พร้อมระบุเวลาพิมพ์ และมาใช้งานเครื่องพิมพ์ด้วยตนเองตามนัดหมาย',
      'ประเมินเวลาพิมพ์ แนบไฟล์ .stl ได้สูงสุด 10 ไฟล์ เลือกมาพิมพ์ด้วยตนเองหรือให้ครูพิมพ์ให้ และเลือกชนิดกับสีเส้นพลาสติกได้ทันที',
    ],
    ctaLabel: 'เริ่มจองคิวพิมพ์',
    ctaTo: '/book',
  },
  {
    id: 'pickup',
    chipLabel: 'การรับชิ้นงาน',
    headline: 'เตรียมรหัสยืนยัน 6 หลักสำหรับรับชิ้นงาน',
    bullets: [
      'ตรวจสอบรหัสยืนยัน 6 หลักได้ตลอดเวลาจากหน้างานของฉัน หรืออีเมลโรงเรียนของท่าน',
      'ติดต่อรับชิ้นงานที่ห้องพิมพ์ 3 มิติ วันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น. และแจ้งรหัสต่อครูผู้ดูแลเพื่อยืนยันปิดงาน',
    ],
    ctaLabel: 'อ่านคู่มือรับชิ้นงาน',
    ctaScrollTargetId: 'pickup-guide',
  },
  {
    id: 'rules',
    chipLabel: 'เวลาและกติกา',
    headline: 'ข้อกำหนดเวลาทำการและการซ่อนประวัติ',
    bullets: [
      'เปิดรับจองเฉพาะวันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น. และปิดทำการวันเสาร์–อาทิตย์ โดยเลือกครูผู้รับผิดชอบและแนบไฟล์ได้สูงสุด 50 MB ต่อไฟล์',
      'ยกเลิกคำขอด้วยตนเองได้ขณะสถานะรออนุมัติ และสามารถกดซ่อนประวัติงานที่เสร็จสิ้นหรือไม่อนุมัติในหน้างานของฉันได้ทุกเมื่อ',
    ],
    ctaLabel: 'เปิดหน้างานของฉัน',
    ctaTo: '/my-bookings',
  },
];

export function MascotGuideCard() {
  const { profile } = useAuth();
  const [activeTopic, setActiveTopic] = useState<MascotTopicId>('modes');
  const [waveTick, setWaveTick] = useState(0);

  const firstName = profile.fullName?.trim().split(/\s+/)[0] || '';
  const greetingText = firstName
    ? `สวัสดี ${firstName} น้องโวเทคยินดีต้อนรับ`
    : 'สวัสดี น้องโวเทคยินดีต้อนรับ';

  const currentTopic = TOPICS.find((t) => t.id === activeTopic) ?? TOPICS[0];

  function handleMascotTap() {
    setWaveTick((prev) => prev + 1);
    const currentIdx = TOPICS.findIndex((t) => t.id === activeTopic);
    const nextTopic = TOPICS[(currentIdx + 1) % TOPICS.length];
    if (nextTopic) {
      setActiveTopic(nextTopic.id);
    }
  }

  function handleScrollToGuide(targetId: string) {
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  return (
    <section
      aria-labelledby="mascot-guide-heading"
      className="lab-card animate-stagger relative overflow-hidden rounded-3xl p-4 sm:p-6"
    >
      <div
        className="pointer-events-none absolute -right-16 -bottom-16 h-48 w-48 rounded-full bg-sky-100/60 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative grid grid-cols-1 items-center gap-5 md:grid-cols-12 md:gap-6">
        {/* Clean Interactive Mascot Avatar */}
        <div className="flex flex-col items-center md:col-span-4 lg:col-span-3">
          <button
            type="button"
            onClick={handleMascotTap}
            aria-label="แตะมาสคอตน้องโวเทคเพื่อสลับหัวข้อคำแนะนำ"
            className="group flex flex-col items-center focus:outline-none"
          >
            <div
              key={waveTick}
              className={`h-28 w-28 overflow-hidden rounded-3xl border border-blue-200/80 bg-white p-1.5 shadow-sm transition group-hover:border-blue-400 sm:h-32 sm:w-32 ${
                waveTick > 0 ? 'anim-mascot-wave' : 'anim-mascot-float'
              }`}
            >
              <img
                src="/votech3d-mascot.jpg"
                alt="มาสคอตน้องโวเทค Votech 3D"
                className="h-full w-full rounded-2xl object-contain"
              />
            </div>

            <span className="mt-2.5 text-xs font-medium text-blue-700 transition group-hover:text-blue-800">
              แตะเพื่อเปลี่ยนคำแนะนำ
            </span>
          </button>
        </div>

        {/* Clean Greeting, Compact Tabs & Scannable Content */}
        <div className="space-y-4 md:col-span-8 lg:col-span-9">
          <div className="space-y-1 text-center md:text-left">
            <h2
              id="mascot-guide-heading"
              className="font-display-tight text-lg font-bold text-slate-900 sm:text-xl"
            >
              {greetingText}
            </h2>
            <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
              เลือกหัวข้อด้านล่างเพื่อตรวจสอบขั้นตอนการใช้งานและการรับชิ้นงาน
            </p>
          </div>

          <div
            className="flex flex-wrap justify-center gap-1.5 md:justify-start"
            role="tablist"
            aria-label="หัวข้อแนะนำการใช้งาน"
          >
            {TOPICS.map((topic) => {
              const active = topic.id === currentTopic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTopic(topic.id);
                    setWaveTick((prev) => prev + 1);
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                      : 'border-slate-200/90 bg-white/90 text-slate-600 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  {topic.id === 'modes' && <SlicerLayersIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'pickup' && <TicketCodeIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'rules' && <CalendarIcon className="h-3.5 w-3.5" />}
                  <span>{topic.chipLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            key={currentTopic.id}
            role="tabpanel"
            className="animate-tab-fade space-y-3 rounded-2xl border border-slate-200/85 bg-white/90 p-4 sm:p-5"
          >
            <h3 className="font-display-tight text-sm font-bold text-slate-900 sm:text-base">
              {currentTopic.headline}
            </h3>

            <ul className="space-y-2">
              {currentTopic.bullets.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 sm:text-sm"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="pt-1">
              {currentTopic.ctaTo ? (
                <Link
                  to={currentTopic.ctaTo}
                  className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold sm:text-sm"
                >
                  <PrinterIcon className="h-4 w-4" />
                  <span>{currentTopic.ctaLabel}</span>
                </Link>
              ) : currentTopic.ctaScrollTargetId ? (
                <button
                  type="button"
                  onClick={() => handleScrollToGuide(currentTopic.ctaScrollTargetId!)}
                  className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold sm:text-sm"
                >
                  <BookGuideIcon className="h-4 w-4" />
                  <span>{currentTopic.ctaLabel}</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
