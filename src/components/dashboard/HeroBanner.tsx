import { Link } from 'react-router-dom';
import type { AcademicTerm } from '../../types/database';
import { CalendarIcon, PrinterIcon, SlicerLayersIcon } from '../icons/SvgIcons';
import { LowPolyBirdHeroVisual } from '../visuals/Showcase3D';

interface HeroBannerProps {
  activeTerm: AcademicTerm | null;
}

export function HeroBanner({ activeTerm }: HeroBannerProps) {
  return (
    <section className="lab-hero-glass animate-stagger relative overflow-hidden rounded-3xl p-5 sm:p-8 lg:p-10">
      {/* Soft luminous ambient sky-blue & indigo mesh accents */}
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-sky-200/50 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-indigo-100/55 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-4 sm:space-y-5 lg:col-span-6">
          <div className="group inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 backdrop-blur-sm">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="num-tabular truncate">
              {activeTerm ? `${activeTerm.name} • เปิดรับจองวันจันทร์–ศุกร์` : 'เปิดรับจองวันจันทร์–ศุกร์'}
            </span>
          </div>

          <h1 className="font-display-tight text-[1.9rem] leading-[1.14] font-bold text-slate-900 sm:text-4xl lg:text-[2.7rem] xl:text-5xl">
            ระบบจองคิว
            <br />
            <span className="bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent">
              เครื่องพิมพ์ 3 มิติ
            </span>
          </h1>

          <p className="max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base">
            เช็กสถานะเครื่องพิมพ์แบบเรียลไทม์ อัปโหลดไฟล์ และจองคิวได้ทันที
          </p>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <Link
              to="/book"
              className="lab-btn-primary group inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold sm:w-auto"
            >
              <PrinterIcon className="h-4 w-4" />
              <span>จองคิวพิมพ์</span>
            </Link>
            <Link
              to="/my-bookings"
              className="lab-btn-secondary group inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold sm:w-auto"
            >
              <SlicerLayersIcon className="h-4 w-4 text-slate-500 group-hover:text-blue-600" />
              <span>งานของฉัน</span>
            </Link>
          </div>
        </div>

        {/* Flagship Animated 3D Creations Showcase */}
        <div className="lg:col-span-6">
          <div className="animate-stagger stage-3d-tilt mx-auto w-full rounded-2xl">
            <LowPolyBirdHeroVisual />
          </div>
        </div>
      </div>
    </section>
  );
}
