import { useEffect, useId, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangleIcon } from '../icons/SvgIcons';

export interface PrintingProgressModalProps {
  isOpen: boolean;
  progress: number;
  statusText: string;
  transferDetail?: string;
  projectTitle?: string;
  errorMessage?: string | null;
  onCloseError?: () => void;
  errorActionLabel?: string;
  onErrorAction?: () => void;
}

interface ProgressStep {
  id: string;
  label: string;
  minProgress: number;
  doneAt: number;
}

const PROGRESS_STEPS: readonly ProgressStep[] = [
  { id: 'prepare', label: 'เตรียมไฟล์', minProgress: 0, doneAt: 15 },
  { id: 'upload', label: 'อัปโหลด', minProgress: 15, doneAt: 88 },
  { id: 'save', label: 'บันทึกคิว', minProgress: 88, doneAt: 100 },
  { id: 'done', label: 'สำเร็จ', minProgress: 100, doneAt: 100 },
];

const TRACK_START_X = 40;
const TRACK_WIDTH = 280;

export function PrintingProgressModal({
  isOpen,
  progress,
  statusText,
  transferDetail,
  projectTitle,
  errorMessage,
  onCloseError,
  errorActionLabel,
  onErrorAction,
}: PrintingProgressModalProps) {
  const uid = useId().replace(/:/g, '');
  const titleId = `printing-progress-title-${uid}`;
  const statusId = `printing-progress-status-${uid}`;
  const hasError = Boolean(errorMessage);

  // Lock page scrolling while upload/submission modal is active
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Allow Esc dismissal only when displaying an error state
  useEffect(() => {
    if (!isOpen || !hasError || !onCloseError) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseError?.();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, hasError, onCloseError]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && hasError && onCloseError) {
      onCloseError();
    }
  }

  const clamped = Math.max(0, Math.min(100, Number.isFinite(progress) ? progress : 0));
  const isComplete = !hasError && clamped >= 100;
  const roundedPercent = isComplete ? 100 : Math.min(99, Math.round(clamped));

  const fillWidth = (clamped / 100) * TRACK_WIDTH;
  const fillRadius = Math.min(7.5, fillWidth / 2);
  const nozzleX = TRACK_START_X + fillWidth;
  const nozzleLiftY = isComplete || hasError ? -4 : 0;

  const completedStepsCount = PROGRESS_STEPS.filter((step) =>
    step.id === 'done' ? isComplete : clamped >= step.doneAt
  ).length;
  const connectorRatio = Math.min(1, completedStepsCount / (PROGRESS_STEPS.length - 1));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={statusId}
      onClick={handleBackdropClick}
      className="animate-backdrop-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-md"
    >
      <div
        className={`lab-card animate-modal-pop max-h-[92dvh] w-full max-w-md space-y-5 overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-7 ${
          hasError ? 'border border-rose-200/90' : 'border border-blue-200/85'
        }`}
      >
        {/* Header: live badge + tabular percentage */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                hasError
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : isComplete
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-blue-200/90 bg-blue-50/90 text-blue-700'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  hasError
                    ? 'bg-rose-500'
                    : isComplete
                      ? 'bg-emerald-500'
                      : 'animate-pulse bg-blue-500'
                }`}
              />
              <span>
                {hasError
                  ? 'ส่งคำขอจองไม่สำเร็จ'
                  : isComplete
                    ? 'ดำเนินการเสร็จสิ้น'
                    : 'กำลังส่งคำขอจองคิว'}
              </span>
            </div>

            <h3
              id={titleId}
              className="font-display-tight truncate pt-0.5 text-base font-bold text-slate-900 sm:text-lg"
            >
              {projectTitle?.trim() || 'ชิ้นงานพิมพ์ 3 มิติ'}
            </h3>
          </div>

          <div className="shrink-0 text-right">
            <p
              className={`font-display-tight num-tabular text-3xl font-extrabold leading-none tracking-tight sm:text-4xl ${
                hasError
                  ? 'text-rose-600'
                  : isComplete
                    ? 'text-emerald-600'
                    : 'text-blue-600'
              }`}
            >
              {roundedPercent}%
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-400">ความคืบหน้า</p>
          </div>
        </div>

        {/* Programmatic SVG 3D Printer Printing Progress Bar */}
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={roundedPercent}
          aria-valuetext={statusText}
          className="relative overflow-hidden rounded-2xl border border-blue-100/90 bg-gradient-to-b from-blue-50/75 via-white/95 to-slate-50/95 px-3 py-3.5 shadow-inner sm:px-4 sm:py-4"
        >
          <svg
            viewBox="0 0 360 124"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-auto w-full select-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`frame-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#CBD5E1" />
                <stop offset="50%" stopColor="#E2E8F0" />
                <stop offset="100%" stopColor="#CBD5E1" />
              </linearGradient>
              <linearGradient id={`rail-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E2E8F0" />
                <stop offset="45%" stopColor="#F8FAFC" />
                <stop offset="100%" stopColor="#94A3B8" />
              </linearGradient>
              <linearGradient id={`carriage-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#EFF6FF" />
              </linearGradient>
              <linearGradient id={`heater-${uid}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
              <linearGradient id={`nozzle-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#60A5FA" />
                <stop offset="100%" stopColor="#1E40AF" />
              </linearGradient>
              <linearGradient id={`filament-top-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={isComplete ? '#10B981' : '#3B82F6'} />
                <stop offset="65%" stopColor={isComplete ? '#34D399' : '#2563EB'} />
                <stop offset="100%" stopColor={isComplete ? '#6EE7B7' : '#38BDF8'} />
              </linearGradient>
              <linearGradient id={`filament-mid-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={isComplete ? '#059669' : '#2563EB'} />
                <stop offset="100%" stopColor={isComplete ? '#10B981' : '#3B82F6'} />
              </linearGradient>
              <linearGradient id={`sheen-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <radialGradient id={`tip-glow-${uid}`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isComplete ? '#34D399' : '#38BDF8'} stopOpacity="0.95" />
                <stop offset="55%" stopColor={isComplete ? '#10B981' : '#3B82F6'} stopOpacity="0.38" />
                <stop offset="100%" stopColor={isComplete ? '#10B981' : '#2563EB'} stopOpacity="0" />
              </radialGradient>
              <clipPath id={`fill-clip-${uid}`}>
                <rect
                  x={TRACK_START_X}
                  y={86}
                  width={fillWidth}
                  height={15}
                  rx={fillRadius}
                  style={{ width: `${fillWidth}px` }}
                  className="printer-progress-fill"
                />
              </clipPath>
            </defs>

            {/* Subtle background grid dots */}
            <g opacity="0.35">
              <circle cx="84" cy="60" r="1.2" fill="#94A3B8" />
              <circle cx="132" cy="60" r="1.2" fill="#94A3B8" />
              <circle cx="180" cy="60" r="1.2" fill="#94A3B8" />
              <circle cx="228" cy="60" r="1.2" fill="#94A3B8" />
              <circle cx="276" cy="60" r="1.2" fill="#94A3B8" />
              <circle cx="108" cy="74" r="1.2" fill="#94A3B8" />
              <circle cx="180" cy="74" r="1.2" fill="#94A3B8" />
              <circle cx="252" cy="74" r="1.2" fill="#94A3B8" />
            </g>

            {/* Top gantry crossbar */}
            <rect x="14" y="14" width="332" height="7" rx="3.5" fill={`url(#frame-${uid})`} stroke="#CBD5E1" strokeWidth="1" />

            {/* Left & right vertical printer gantry posts */}
            <rect x="10" y="14" width="12" height="98" rx="4" fill={`url(#frame-${uid})`} stroke="#CBD5E1" strokeWidth="1" />
            <line x1="16" y1="22" x2="16" y2="104" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2 3" opacity="0.65" />

            <rect x="338" y="14" width="12" height="98" rx="4" fill={`url(#frame-${uid})`} stroke="#CBD5E1" strokeWidth="1" />
            <line x1="344" y1="22" x2="344" y2="104" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2 3" opacity="0.65" />

            {/* Dual horizontal chrome guide rails */}
            <rect x="22" y="31" width="316" height="4.5" rx="2" fill={`url(#rail-${uid})`} stroke="#CBD5E1" strokeWidth="0.6" />
            <rect x="22" y="40" width="316" height="3.2" rx="1.6" fill={`url(#rail-${uid})`} stroke="#CBD5E1" strokeWidth="0.5" />

            {/* Heated build plate base */}
            <rect x="25" y="102" width="310" height="9" rx="4.5" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="1" />
            <rect x="36" y="105.5" width="288" height="2" rx="1" fill="#94A3B8" opacity="0.45" />
            {/* Bed leveling feet */}
            <rect x="46" y="111" width="16" height="4" rx="2" fill="#94A3B8" />
            <rect x="298" y="111" width="16" height="4" rx="2" fill="#94A3B8" />

            {/* Unprinted progress groove track */}
            <rect
              x={TRACK_START_X}
              y={86}
              width={TRACK_WIDTH}
              height={15}
              rx={7.5}
              fill="#E2E8F0"
              stroke="#CBD5E1"
              strokeWidth="1"
            />

            {/* Subtle bed quarter ticks */}
            <g stroke="#CBD5E1" strokeWidth="1" strokeLinecap="round" opacity="0.9">
              <line x1="110" y1="88" x2="110" y2="99" />
              <line x1="180" y1="88" x2="180" y2="99" />
              <line x1="250" y1="88" x2="250" y2="99" />
            </g>

            {/* Extruded 3-layer filament progress bar */}
            {fillWidth > 0 && (
              <g clipPath={`url(#fill-clip-${uid})`}>
                {/* Layer 1 (base) */}
                <rect
                  x={TRACK_START_X}
                  y={95.5}
                  width={TRACK_WIDTH}
                  height={5.5}
                  fill={isComplete ? '#047857' : '#1D4ED8'}
                />
                {/* Layer 2 (mid) */}
                <rect
                  x={TRACK_START_X}
                  y={90.8}
                  width={TRACK_WIDTH}
                  height={5.2}
                  fill={`url(#filament-mid-${uid})`}
                />
                {/* Layer 3 (top glossy bead) */}
                <rect
                  x={TRACK_START_X}
                  y={86}
                  width={TRACK_WIDTH}
                  height={5.4}
                  fill={`url(#filament-top-${uid})`}
                />
                {/* Subtle layer seam ridges */}
                <line x1={TRACK_START_X} y1="91.2" x2={TRACK_START_X + TRACK_WIDTH} y2="91.2" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="0.8" />
                <line x1={TRACK_START_X} y1="95.8" x2={TRACK_START_X + TRACK_WIDTH} y2="95.8" stroke="#0F172A" strokeOpacity="0.16" strokeWidth="0.8" />
                {/* Specular highlight on top filament */}
                <line x1={TRACK_START_X + 6} y1="87.8" x2={TRACK_START_X + TRACK_WIDTH - 6} y2="87.8" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />

                {/* Sweeping sheen while actively printing */}
                {!isComplete && !hasError && (
                  <rect
                    x={TRACK_START_X}
                    y={85}
                    width={96}
                    height={17}
                    fill={`url(#sheen-${uid})`}
                    className="anim-filament-sheen"
                  />
                )}
              </g>
            )}

            {/* Animated gliding print head & glowing nozzle synced to progress */}
            <g
              className="printer-progress-carriage"
              style={{ transform: `translate(${nozzleX}px, ${nozzleLiftY}px)` }}
            >
              {/* Filament bowden feed tube curving into extruder */}
              <path
                d="M 0 27 C 0 18, 9 13, 18 11"
                stroke="#3B82F6"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
                opacity="0.72"
              />

              {/* Linear rail bearing clamps */}
              <rect x="-16" y="29.5" width="32" height="7" rx="3" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="0.8" />

              {/* Main extruder housing */}
              <rect
                x="-14"
                y="27"
                width="28"
                height="31"
                rx="7"
                fill={`url(#carriage-${uid})`}
                stroke="#93C5FD"
                strokeWidth="1.3"
              />

              {/* Cooling heatsink louvers */}
              <line x1="-8" y1="36" x2="8" y2="36" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="-8" y1="41" x2="8" y2="41" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="-8" y1="46" x2="8" y2="46" stroke="#CBD5E1" strokeWidth="1.8" strokeLinecap="round" />

              {/* Extruder status LED */}
              <circle
                cx="0"
                cy="52.5"
                r="2.4"
                fill={hasError ? '#E11D48' : isComplete ? '#10B981' : '#2563EB'}
                className={isComplete || hasError ? '' : 'anim-extrude-glow'}
              />

              {/* Heater block */}
              <rect x="-9" y="58" width="18" height="10.5" rx="2.8" fill={`url(#heater-${uid})`} />
              <rect x="-6" y="61" width="12" height="2" rx="1" fill="#93C5FD" opacity="0.65" />

              {/* Precision tapered nozzle tip */}
              <path d="M -5.5 68.5 L 5.5 68.5 L 2.2 82.5 L -2.2 82.5 Z" fill={`url(#nozzle-${uid})`} />
              <path d="M -2.2 82.5 L 2.2 82.5 L 0 85.8 Z" fill={hasError ? '#F43F5E' : isComplete ? '#10B981' : '#38BDF8'} />

              {/* Active glowing extrusion tip + upward build-layer lines */}
              {!isComplete && !hasError && (
                <>
                  <circle
                    cx="0"
                    cy="86"
                    r="11"
                    fill={`url(#tip-glow-${uid})`}
                    className="anim-extrude-glow"
                  />
                  <circle cx="0" cy="86" r="2.6" fill="#38BDF8" />
                  <circle cx="0" cy="86" r="1.2" fill="#FFFFFF" />

                  {/* Subtle upward layer-build heat wisps trailing the nozzle */}
                  {clamped > 4 && (
                    <g stroke="#3B82F6" strokeLinecap="round" fill="none">
                      <line
                        x1="-9"
                        y1="84"
                        x2="-9"
                        y2="78"
                        strokeWidth="1.4"
                        className="anim-layer-rise"
                      />
                      <line
                        x1="-15"
                        y1="85"
                        x2="-15"
                        y2="80"
                        strokeWidth="1.2"
                        className="anim-layer-rise-delay"
                      />
                    </g>
                  )}
                </>
              )}
            </g>
          </svg>
        </div>

        {/* Error feedback state OR live Thai status text */}
        {hasError ? (
          <div id={statusId} role="alert" className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/95 p-3.5 text-left">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 shadow-xs">
                <AlertTriangleIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-rose-800">ไม่สามารถดำเนินการต่อได้</p>
                <p className="break-words text-xs leading-relaxed font-medium text-rose-700">
                  {errorMessage}
                </p>
              </div>
            </div>

            <p className="text-center text-xs text-slate-500">
              ข้อมูลที่กรอกไว้ทั้งหมดยังอยู่ครบ สามารถลองดำเนินการใหม่ได้ทันที
            </p>

            {errorActionLabel && onErrorAction ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onCloseError}
                  className="lab-btn-secondary inline-flex min-h-[46px] w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  ปิดหน้าต่าง
                </button>
                <button
                  type="button"
                  onClick={onErrorAction}
                  className="lab-btn-primary inline-flex min-h-[46px] w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold"
                >
                  {errorActionLabel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onCloseError}
                className="lab-btn-primary inline-flex min-h-[46px] w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold"
              >
                ปิดและลองใหม่
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Live Thai status text + optional byte transfer counter */}
            <div id={statusId} aria-live="polite" className="space-y-1 text-center">
              <p className="text-sm font-semibold text-slate-800">{statusText}</p>
              {transferDetail ? (
                <p className="num-tabular text-xs font-medium text-blue-600">{transferDetail}</p>
              ) : (
                <p className="text-xs text-slate-500">
                  {isComplete
                    ? 'พร้อมแสดงรหัสยืนยันรับชิ้นงานแล้ว'
                    : 'กรุณาอย่าปิดหน้านี้ระหว่างดำเนินการ'}
                </p>
              )}
            </div>

            {/* 4-Stage Step Indicator */}
            <div className="relative pt-1">
              <div
                aria-hidden="true"
                className="absolute left-[12.5%] right-[12.5%] top-[15px] h-0.5 rounded-full bg-slate-200"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isComplete ? 'bg-emerald-500' : 'bg-blue-500'
                  }`}
                  style={{ width: `${connectorRatio * 100}%` }}
                />
              </div>

              <ol className="relative grid grid-cols-4 gap-1">
                {PROGRESS_STEPS.map((step, index) => {
                  const stepDone = step.id === 'done' ? isComplete : clamped >= step.doneAt;
                  const stepActive =
                    !stepDone && clamped >= step.minProgress && clamped < step.doneAt;

                  return (
                    <li key={step.id} className="flex flex-col items-center gap-1.5 text-center">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold transition-colors ${
                          stepDone
                            ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs'
                            : stepActive
                              ? 'border-blue-600 bg-blue-600 text-white ring-4 ring-blue-100'
                              : 'border-slate-200 bg-white text-slate-400'
                        }`}
                      >
                        {stepDone ? (
                          <svg
                            viewBox="0 0 16 16"
                            fill="none"
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          >
                            <path
                              d="M3.5 8.5L6.5 11.5L12.5 5"
                              stroke="currentColor"
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : (
                          <span className="num-tabular">{index + 1}</span>
                        )}
                      </span>
                      <span
                        className={`text-[11px] font-semibold leading-tight ${
                          stepDone
                            ? 'text-emerald-700'
                            : stepActive
                              ? 'text-blue-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
