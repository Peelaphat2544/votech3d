import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  BookGuideIcon,
  CalendarIcon,
  PrinterIcon,
  SlicerLayersIcon,
  SparkleChatIcon,
  TicketCodeIcon,
  UserAdminIcon,
} from '../icons/SvgIcons';

type MascotTopicId = 'welcome' | 'modes' | 'pickup' | 'rules' | 'admin';

interface MascotTopic {
  id: MascotTopicId;
  chipLabel: string;
  headline: string;
  message: string;
  highlights: string[];
  badgeText: string;
  ctaLabel: string;
  ctaTo?: string;
  ctaScrollTargetId?: string;
}

const TAP_REACTIONS = [
  'น้องโวเทคพร้อมช่วยแนะนำทุกขั้นตอนเลย!',
  'แบบ A ต้องมาพิมพ์เองตามวันเวลาที่จองนะ',
  'แบบ B เลือกให้ครูพิมพ์ให้ได้ แต่ไม่การันตีเวลาเสร็จตามนัด',
  'อย่าลืมเก็บรหัสยืนยัน 6 หลักไว้ตอนมารับชิ้นงานนะ',
  'เปิดจองวันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.',
] as const;

export function MascotGuideCard() {
  const { profile, isAdmin, isOwner } = useAuth();
  const [activeTopic, setActiveTopic] = useState<MascotTopicId>('welcome');
  const [waveTick, setWaveTick] = useState(0);
  const [reactionIndex, setReactionIndex] = useState(0);
  const [showReactionPill, setShowReactionPill] = useState(false);

  const firstName = profile.fullName?.trim().split(/\s+/)[0] || '';

  const topics: MascotTopic[] = [
    {
      id: 'welcome',
      chipLabel: 'เริ่มต้นใช้งาน',
      headline: firstName
        ? `สวัสดีคุณ${firstName} น้องโวเทคยินดีต้อนรับ`
        : 'สวัสดี น้องโวเทคยินดีต้อนรับสู่ Votech 3D',
      message:
        'เช็กเครื่องว่างจากหน้านี้ เลือกวันเวลาที่สะดวกในปฏิทิน แล้วกดจองคิวพิมพ์ 3 มิติได้ทันที',
      highlights: [
        'เปิดรับจองวันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.',
        'ติดตามสถานะเครื่องพิมพ์ทั้ง 4 เครื่องแบบเรียลไทม์',
        'แตะที่ตัวน้องโวเทคหรือเลือกหัวข้อด้านบนเพื่อดูคำแนะนำเพิ่มเติม',
      ],
      badgeText: 'ผู้ช่วยแนะนำ Votech 3D',
      ctaLabel: 'เริ่มจองคิวพิมพ์',
      ctaTo: '/book',
    },
    {
      id: 'modes',
      chipLabel: 'แบบ A กับ แบบ B',
      headline: 'เลือกแบบการจองและรูปแบบการพิมพ์ให้เหมาะกับงาน',
      message:
        'ทั้งแบบ A และแบบ B มีเงื่อนไขการใช้งานเครื่องพิมพ์ต่างกัน เลือกให้ตรงกับความพร้อมของคุณได้เลย',
      highlights: [
        'แบบ A แนบภาพ Slicer กรอกเวลาและช่วงเวลาตามค่าที่คำนวณจากโปรแกรม ไม่ต้องส่งไฟล์ .stl และต้องมาใช้เครื่องด้วยตนเองตามนัด',
        'แบบ B แนบไฟล์ .stl โดยไม่ต้องระบุช่วงเวลา ครูจะประเมินเวลาพิมพ์ให้ และเลือกได้ว่าจะมาพิมพ์เองหรือให้ครูพิมพ์ให้',
        'กรณีเลือกให้ครูพิมพ์ให้ จะไม่การันตีว่าจะได้รับชิ้นงานตรงตามวันเวลาที่กำหนด',
      ],
      badgeText: 'เงื่อนไขการพิมพ์',
      ctaLabel: 'ไปหน้ากรอกจองคิว',
      ctaTo: '/book',
    },
    {
      id: 'pickup',
      chipLabel: 'วิธีมารับชิ้นงาน',
      headline: 'เตรียมรหัส 6 หลักให้พร้อมก่อนมารับชิ้นงาน',
      message:
        'เมื่อครูอนุมัติและพิมพ์เสร็จแล้ว ให้นำรหัสยืนยันรับชิ้นงานมาแสดงต่อครูเพื่อปิดงานและรับชิ้นงานกลับ',
      highlights: [
        'ดูรหัสยืนยัน 6 หลักได้จากหน้างานของฉัน หรืออีเมลโรงเรียน',
        'ติดต่อห้องพิมพ์ 3 มิติ วันจันทร์–ศุกร์ เวลา 09:00 – 18:00 น.',
        'แจ้งรหัสให้ครูกรอกปิดงานและตรวจความเรียบร้อยของชิ้นงานก่อนนำกลับ',
      ],
      badgeText: 'ขั้นตอนรับชิ้นงาน',
      ctaLabel: 'อ่านคู่มือรับชิ้นงานด้านล่าง',
      ctaScrollTargetId: 'pickup-guide',
    },
    {
      id: 'rules',
      chipLabel: 'เวลาและการยกเลิก',
      headline: 'ข้อตกลงการจองและการยกเลิกคิว',
      message:
        'เพื่อแบ่งปันเครื่องพิมพ์ให้เพื่อนทุกคนใช้งานได้อย่างคุ้มค่า กรุณาตรวจสอบกติกาเบื้องต้น',
      highlights: [
        'ปิดรับจองวันเสาร์และวันอาทิตย์ เลือกจองได้เฉพาะวันจันทร์–ศุกร์',
        'หากเปลี่ยนใจสามารถกดยกเลิกคิวเองได้ในหน้างานของฉันขณะที่ยังรออนุมัติ',
        'เมื่อยกเลิกหรือปิดงานแล้ว ระบบจะลบไฟล์ใน Google Drive ให้อัตโนมัติ',
      ],
      badgeText: 'กติกาห้องพิมพ์',
      ctaLabel: 'เปิดหน้างานของฉัน',
      ctaTo: '/my-bookings',
    },
  ];

  if (isAdmin) {
    topics.push({
      id: 'admin',
      chipLabel: 'คู่มือผู้ดูแล',
      headline: isOwner
        ? 'โหมดเจ้าของระบบ • จัดการคิวและทีมผู้ดูแล'
        : 'โหมดผู้ดูแลระบบ • อนุมัติคิวและปิดงาน',
      message:
        'ตรวจสอบป้ายมาพิมพ์เองหรือให้ครูพิมพ์ให้ จัดเครื่อง 1–4 และกรอกรหัส 6 หลักเพื่อปิดงานได้ในหน้าผู้ดูแล',
      highlights: [
        'อนุมัติคิว ปฏิเสธพร้อมเหตุผล และสลับดูตารางพิมพ์แบบปฏิทินได้ทันที',
        'กดปิดงานด้วยรหัส 6 หลักจากนักเรียน ระบบจะลบไฟล์ใน Google Drive ให้อัตโนมัติ',
        'อ่านคู่มือการใช้งานฉบับเต็มสำหรับผู้ดูแลได้ที่แท็บคู่มือผู้ดูแลในหน้าผู้ดูแลระบบ',
      ],
      badgeText: isOwner ? 'ทางลัดเจ้าของระบบ' : 'ทางลัดผู้ดูแลระบบ',
      ctaLabel: 'เปิดคู่มือผู้ดูแลระบบ',
      ctaTo: '/admin?tab=guide',
    });
  }

  const currentTopic = topics.find((t) => t.id === activeTopic) ?? topics[0];

  function handleMascotTap() {
    setWaveTick((prev) => prev + 1);
    setReactionIndex((prev) => (prev + 1) % TAP_REACTIONS.length);
    setShowReactionPill(true);

    const currentIdx = topics.findIndex((t) => t.id === activeTopic);
    const nextTopic = topics[(currentIdx + 1) % topics.length];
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
        className="pointer-events-none absolute -right-16 -bottom-16 h-52 w-52 rounded-full bg-sky-100/70 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-12 -top-12 h-40 w-40 rounded-full bg-blue-100/55 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative grid grid-cols-1 items-center gap-5 md:grid-cols-12 md:gap-6">
        {/* Interactive Mascot Stage */}
        <div className="flex flex-col items-center md:col-span-4 lg:col-span-3">
          <button
            type="button"
            onClick={handleMascotTap}
            aria-label="แตะน้องโวเทคเพื่อเปลี่ยนคำแนะนำการใช้งาน"
            className="group relative flex flex-col items-center focus:outline-none"
          >
            <div className="relative">
              <div
                className="pointer-events-none absolute inset-1 rounded-full bg-gradient-to-tr from-blue-400/25 via-sky-300/20 to-indigo-300/25 blur-xl transition group-hover:scale-110"
                aria-hidden="true"
              />
              <div
                key={waveTick}
                className={`relative h-32 w-32 overflow-hidden rounded-3xl border-2 border-white bg-white p-1.5 shadow-md ring-1 ring-blue-200/80 transition group-hover:ring-blue-400 sm:h-36 sm:w-36 ${
                  waveTick > 0 ? 'anim-mascot-wave' : 'anim-mascot-float'
                }`}
              >
                <img
                  src="/votech3d-mascot.jpg"
                  alt="มาสคอตน้องโวเทค ผู้ช่วยแนะนำการใช้งานระบบ Votech 3D"
                  className="h-full w-full rounded-2xl object-contain"
                />
              </div>

              <span className="absolute -right-1.5 -bottom-1.5 inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[10px] font-bold text-blue-700 shadow-xs">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                <span>น้องโวเทค</span>
              </span>
            </div>

            <span className="mt-3 inline-flex min-h-[32px] items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50/90 px-3 py-1 text-[11px] font-semibold text-blue-700 transition group-hover:bg-blue-100">
              <SparkleChatIcon className="h-3.5 w-3.5" />
              <span>แตะน้องโวเทคเพื่อเปลี่ยนหัวข้อ</span>
            </span>
          </button>

          {showReactionPill && (
            <p
              key={reactionIndex}
              className="animate-tab-fade mt-2 max-w-[230px] rounded-xl border border-sky-200/80 bg-sky-50/90 px-3 py-1.5 text-center text-[11px] font-medium text-sky-900"
            >
              {TAP_REACTIONS[reactionIndex]}
            </p>
          )}
        </div>

        {/* Interactive Topic Selector + Dynamic Speech Bubble */}
        <div className="space-y-3.5 md:col-span-8 lg:col-span-9">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="หัวข้อแนะนำการใช้งาน">
            {topics.map((topic) => {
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
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? topic.id === 'admin'
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-blue-600 bg-blue-600 text-white shadow-xs'
                      : 'border-slate-200/90 bg-white/90 text-slate-600 hover:border-blue-300 hover:text-blue-700'
                  }`}
                >
                  {topic.id === 'welcome' && <SparkleChatIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'modes' && <SlicerLayersIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'pickup' && <TicketCodeIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'rules' && <CalendarIcon className="h-3.5 w-3.5" />}
                  {topic.id === 'admin' && <UserAdminIcon className="h-3.5 w-3.5" />}
                  <span>{topic.chipLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            key={currentTopic.id}
            role="tabpanel"
            className="animate-tab-fade relative rounded-2xl border border-blue-200/80 bg-gradient-to-br from-white via-white to-blue-50/60 p-4 shadow-2xs sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
                <BookGuideIcon className="h-3.5 w-3.5" />
                <span>{currentTopic.badgeText}</span>
              </span>
              <span className="num-tabular text-[11px] font-medium text-slate-400">
                {topics.findIndex((t) => t.id === currentTopic.id) + 1} / {topics.length}
              </span>
            </div>

            <h2
              id="mascot-guide-heading"
              className="font-display-tight mt-2 text-base font-bold text-slate-900 sm:text-lg"
            >
              {currentTopic.headline}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {currentTopic.message}
            </p>

            <ul className="mt-3 space-y-1.5">
              {currentTopic.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/75 pt-3.5">
              {currentTopic.ctaTo ? (
                <Link
                  to={currentTopic.ctaTo}
                  className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  {currentTopic.id === 'admin' ? (
                    <UserAdminIcon className="h-4 w-4" />
                  ) : (
                    <PrinterIcon className="h-4 w-4" />
                  )}
                  <span>{currentTopic.ctaLabel}</span>
                </Link>
              ) : currentTopic.ctaScrollTargetId ? (
                <button
                  type="button"
                  onClick={() => handleScrollToGuide(currentTopic.ctaScrollTargetId!)}
                  className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <BookGuideIcon className="h-4 w-4" />
                  <span>{currentTopic.ctaLabel}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleMascotTap}
                className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                หัวข้อถัดไป
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
