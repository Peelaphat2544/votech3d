import type { SVGProps } from 'react';

function mergeClass(base: string, extra?: string) {
  return extra ? `${base} ${extra}` : base;
}

/**
 * VotechLogo — Kubai Layered Style Brand Emblem
 * Sculpted low-poly origami wings forming a dynamic "V" with a precision 3D nozzle tip
 * and extruded filament wave (zero generic cube shapes).
 */
export function VotechLogo({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <defs>
        <linearGradient id="votech-bg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF6FF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id="votech-wing-l" x1="6" y1="9" x2="20" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="votech-wing-r" x1="34" y1="9" x2="20" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* Soft rounded emblem backdrop */}
      <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#votech-bg)" stroke="#BFDBFE" strokeWidth="1.25" />

      {/* Layered low-poly bird wings forming V */}
      <g className="kubai-part kubai-wing">
        {/* Left wing facets */}
        <path d="M7.5 11.5L17.5 16L20 27.5L11.5 20.5L7.5 11.5Z" fill="url(#votech-wing-l)" />
        <path d="M7.5 11.5L14.8 11.2L17.5 16L7.5 11.5Z" fill="#93C5FD" />
        {/* Right wing facets */}
        <path d="M32.5 11.5L22.5 16L20 27.5L28.5 20.5L32.5 11.5Z" fill="url(#votech-wing-r)" />
        <path d="M32.5 11.5L25.2 11.2L22.5 16L32.5 11.5Z" fill="#BFDBFE" />
        {/* Central precision nozzle / beak crest */}
        <path d="M17.5 16L20 12.2L22.5 16L20 27.5L17.5 16Z" fill="#1E40AF" />
      </g>

      {/* Extruded 3D filament wave line under nozzle */}
      <path
        d="M11 31.2C14 29.4 17 32.6 20 30.8C23 29 26 32.4 29 30.6"
        stroke="#2563EB"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="kubai-part kubai-slide-x"
      />
    </svg>
  );
}

/**
 * PrinterIcon — Kubai 24x24 Line-Duotone Open-Frame 3D Printer Gantry & Sliding Extruder Nozzle
 */
export function PrinterIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      {/* Gantry frame */}
      <path d="M4.5 19.5V6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v13" />
      <path d="M3 19.5h18" />
      {/* X-axis rail */}
      <path d="M4.5 9.5h15" strokeOpacity="0.45" />
      {/* Moving extruder head + nozzle */}
      <g className="kubai-part kubai-slide-x">
        <path
          d="M9.5 7.5h5a1 1 0 0 1 1 1v2.2a1 1 0 0 1-.4.8L12 13.8l-3.1-2.3a1 1 0 0 1-.4-.8V8.5a1 1 0 0 1 1-1Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
      </g>
      {/* Printed contour arc on build bed */}
      <path d="M8.5 19.5c.6-2 1.9-3 3.5-3s2.9 1 3.5 3" fill="currentColor" fillOpacity="0.12" />
    </svg>
  );
}

export const PrinterNozzleIcon = PrinterIcon;

/**
 * TierFastIcon — Kubai 24x24 Line-Duotone Swift Print Badge (<= 2h)
 */
export function TierFastIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M13.2 3.5 6.5 13h5l-1 7.5L17.5 11h-5l.7-7.5Z"
        fill="currentColor"
        fillOpacity="0.14"
        className="kubai-part kubai-lift"
      />
    </svg>
  );
}

/**
 * TierMidIcon — Kubai 24x24 Line-Duotone Precision Gear Module (2-5h)
 */
export function TierMidIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <g className="kubai-part kubai-spin">
        <path
          d="M12 4.2v2M12 17.8v2M4.2 12h2M17.8 12h2M6.5 6.5l1.4 1.4M16.1 16.1l1.4 1.4M17.5 6.5l-1.4 1.4M7.9 16.1l-1.4 1.4"
        />
        <circle cx="12" cy="12" r="5" fill="currentColor" fillOpacity="0.14" />
        <circle cx="12" cy="12" r="1.8" />
      </g>
    </svg>
  );
}

/**
 * TierLongIcon — Kubai 24x24 Line-Duotone Sculpted Origami Wing Crest (> 5h)
 */
export function TierLongIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <g className="kubai-part kubai-wing">
        <path
          d="M4 15.5 11.5 6l4.5 5 4-4.5-2.5 11.5-6-3-7.5.5Z"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path d="M11.5 6 11.5 15" strokeOpacity="0.6" />
      </g>
    </svg>
  );
}

/**
 * FilamentSpoolIcon — Kubai 24x24 Line-Duotone 3D Filament Spool
 */
export function FilamentSpoolIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <g className="kubai-part kubai-spin">
        <circle cx="11" cy="12" r="7.5" fill="currentColor" fillOpacity="0.12" />
        <circle cx="11" cy="12" r="2.6" />
        <path d="M11 6.8v2.6M15.5 14.5l-2.2-1.3M6.5 14.5l2.2-1.3" strokeOpacity="0.55" />
      </g>
      {/* Feeding filament strand */}
      <path d="M16.4 17.2c1.2 1.5 2.4 2.3 4.1 2.3" />
    </svg>
  );
}

/**
 * UploadModelIcon (alias UploadCloudIcon) — Kubai 24x24 Line-Duotone Cloud & Floating Arrow (zero cube)
 */
export function UploadModelIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M7.5 17.5h-1a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 16.7 8a3.8 3.8 0 0 1 1.3 7.37"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <g className="kubai-part kubai-lift">
        <path d="M12 19.5v-8.5" />
        <path d="M8.8 14l3.2-3.2 3.2 3.2" />
      </g>
    </svg>
  );
}

export const UploadCloudIcon = UploadModelIcon;

/**
 * SlicerLayersIcon — Kubai 24x24 Line-Duotone Curved Topographic 3D Print Layers (no boxes)
 */
export function SlicerLayersIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M4 9.2c2.5-2.6 5.5-2.6 8 0s5.5 2.6 8 0"
        className="kubai-part kubai-lift"
      />
      <path
        d="M4 13.5c2.5-2.6 5.5-2.6 8 0s5.5 2.6 8 0"
        strokeOpacity="0.75"
      />
      <path
        d="M4 17.8c2.5-2.6 5.5-2.6 8 0s5.5 2.6 8 0"
        strokeOpacity="0.5"
      />
    </svg>
  );
}

/**
 * HomeNavIcon — Kubai 24x24 Line-Duotone Dashboard Home
 */
export function HomeNavIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-7.8Z"
        fill="currentColor"
        fillOpacity="0.12"
        className="kubai-part kubai-pop"
      />
      <path d="M9.8 20.5v-5.2a1.2 1.2 0 0 1 1.2-1.2h2a1.2 1.2 0 0 1 1.2 1.2v5.2" />
    </svg>
  );
}

/**
 * ClockIcon — Kubai 24x24 Line-Duotone Clock with Ticking Hand
 */
export function ClockIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.12" />
      <path d="M12 7.5V12l3 1.8" className="kubai-part kubai-tick" />
    </svg>
  );
}

/**
 * CalendarIcon — Kubai 24x24 Line-Duotone Academic Term Calendar
 */
export function CalendarIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M4.5 9.2h15V7.5a2 2 0 0 0-2-2h-11a2 2 0 0 0-2 2v1.7Z"
        fill="currentColor"
        fillOpacity="0.15"
      />
      <rect x="4.5" y="5.5" width="15" height="14" rx="2.5" />
      <path d="M8.5 3.5v3M15.5 3.5v3M4.5 9.5h15" />
      <circle cx="12" cy="14.5" r="1.3" fill="currentColor" stroke="none" className="kubai-part kubai-pop" />
    </svg>
  );
}

/**
 * CsvExportIcon — Kubai 24x24 Line-Duotone Report Sheet Export
 */
export function CsvExportIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.5L14 3.5Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M14 3.5V8.5h4.5" />
      <g className="kubai-part kubai-dip">
        <path d="M12 11.5v5.5" />
        <path d="M9.5 14.8 12 17.3l2.5-2.5" />
      </g>
    </svg>
  );
}

/**
 * DownloadIcon — Kubai 24x24 Line-Duotone File Download
 */
export function DownloadIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <g className="kubai-part kubai-dip">
        <path d="M12 4.5v10.5" />
        <path d="M8.2 11.5 12 15.3l3.8-3.8" />
      </g>
      <path d="M4.5 16.5v1.8a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1.8" />
    </svg>
  );
}

/**
 * CheckCircleIcon — Kubai 24x24 Line-Duotone Approval Badge
 */
export function CheckCircleIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.14" />
      <path d="M8.5 12.2l2.3 2.3 4.8-5" className="kubai-part kubai-pop" />
    </svg>
  );
}

/**
 * XCircleIcon — Kubai 24x24 Line-Duotone Reject Badge
 */
export function XCircleIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.14" />
      <path d="M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4" className="kubai-part kubai-pop" />
    </svg>
  );
}

/**
 * UserAdminIcon — Kubai 24x24 Line-Duotone User & Admin Shield
 */
export function UserAdminIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <circle cx="10" cy="8" r="3.5" fill="currentColor" fillOpacity="0.14" />
      <path d="M4 19.2c.8-3 3-4.7 6-4.7 1.1 0 2.1.2 3 .7" />
      <path
        d="M17.2 12.8 20.5 14v2.6c0 2-1.4 3.4-3.3 4-1.9-.6-3.3-2-3.3-4V14l3.3-1.2Z"
        fill="currentColor"
        fillOpacity="0.16"
        className="kubai-part kubai-pop"
      />
    </svg>
  );
}

/**
 * TrashIcon — Kubai 24x24 Line-Duotone Delete with Hinged Lid
 */
export function TrashIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <g className="kubai-part kubai-lid">
        <path d="M4.5 7h15" />
        <path d="M9.2 7V5.2a1.2 1.2 0 0 1 1.2-1.2h3.2a1.2 1.2 0 0 1 1.2 1.2V7" />
      </g>
      <path
        d="M6.5 7l.9 11.4a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8L17.5 7"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M10.2 11.2v5M13.8 11.2v5" strokeOpacity="0.65" />
    </svg>
  );
}

/**
 * LockIcon — Kubai 24x24 Line-Duotone Padlock
 */
export function LockIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path d="M8.2 10.8V7.6a3.8 3.8 0 0 1 7.6 0v3.2" className="kubai-part kubai-lift" />
      <rect x="5" y="10.8" width="14" height="9.2" rx="2.8" fill="currentColor" fillOpacity="0.14" />
      <circle cx="12" cy="15.3" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * ImagePreviewIcon — Kubai 24x24 Line-Duotone Slicer Preview Frame
 */
export function ImagePreviewIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <rect x="3.5" y="5" width="17" height="14" rx="2.8" fill="currentColor" fillOpacity="0.1" />
      <circle cx="9" cy="9.5" r="1.3" fill="currentColor" stroke="none" className="kubai-part kubai-pop" />
      <path d="M4.5 16.8 9.2 12.4a1.2 1.2 0 0 1 1.7.1l2.4 2.5 2-1.8a1.2 1.2 0 0 1 1.6 0l2.6 2.5" />
    </svg>
  );
}

/**
 * MaintenanceWrenchIcon — Kubai 24x24 Line-Duotone Printer Maintenance Indicator
 */
export function MaintenanceWrenchIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M14.7 6.3a4.2 4.2 0 0 0-5.4 5.4l-4.5 4.5a1.8 1.8 0 0 0 2.5 2.5l4.5-4.5a4.2 4.2 0 0 0 5.4-5.4l-2.1 2.1-2.5-2.5 2.1-2.1Z"
        fill="currentColor"
        fillOpacity="0.14"
        className="kubai-part kubai-pop"
      />
    </svg>
  );
}

/**
 * CopyIcon — Kubai 24x24 Line-Duotone Clipboard Copy
 */
export function CopyIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <rect x="9" y="8.5" width="10.5" height="11.5" rx="2.5" fill="currentColor" fillOpacity="0.14" className="kubai-part kubai-pop" />
      <path d="M15.5 8.5V6.5a2.5 2.5 0 0 0-2.5-2.5H7a2.5 2.5 0 0 0-2.5 2.5v8.5a2.5 2.5 0 0 0 2.5 2.5h2" />
    </svg>
  );
}

/**
 * TicketCodeIcon — Kubai 24x24 Line-Duotone Pickup Confirmation Ticket
 */
export function TicketCodeIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M4.5 7.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v2.4a2.1 2.1 0 0 0 0 4.2v2.4a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-2.4a2.1 2.1 0 0 0 0-4.2V7.5Z"
        fill="currentColor"
        fillOpacity="0.12"
        className="kubai-part kubai-pop"
      />
      <path d="M9.5 9.5h5M9.5 14.5h3.5" />
    </svg>
  );
}

/**
 * MailCheckIcon — Kubai 24x24 Line-Duotone Confirmation Email Envelope
 */
export function MailCheckIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="currentColor" fillOpacity="0.12" />
      <path d="M4.5 7.5 12 12.8l7.5-5.3" className="kubai-part kubai-lift" />
    </svg>
  );
}

/**
 * AlertTriangleIcon — Kubai 24x24 Line-Duotone Warning Badge
 */
export function AlertTriangleIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M10.3 4.8 3.6 16.5a2 2 0 0 0 1.7 3h13.4a2 2 0 0 0 1.7-3L13.7 4.8a2 2 0 0 0-3.4 0Z"
        fill="currentColor"
        fillOpacity="0.14"
        className="kubai-part kubai-pop"
      />
      <path d="M12 9.5v4.2" />
      <circle cx="12" cy="16.6" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * SpinnerIcon — Lightweight 24x24 Inline SVG Loading Indicator
 */
export function SpinnerIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={mergeClass('animate-spin', className)}
      {...props}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeOpacity="0.25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * BookGuideIcon — Kubai 24x24 Line-Duotone Open Handbook Guide
 */
export function BookGuideIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M4 6.5A2.5 2.5 0 0 1 6.5 4H12v15.5H6.5A2.5 2.5 0 0 0 4 22V6.5Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M20 6.5A2.5 2.5 0 0 0 17.5 4H12v15.5h5.5A2.5 2.5 0 0 1 20 22V6.5Z"
        fill="currentColor"
        fillOpacity="0.08"
        className="kubai-part kubai-lift"
      />
      <path d="M12 4v15.5" />
    </svg>
  );
}

/**
 * SparkleChatIcon — Kubai 24x24 Line-Duotone Interactive Guide Bubble
 */
export function SparkleChatIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path
        d="M5 6.5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V16H7.5A2.5 2.5 0 0 1 5 13.5v-7Z"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M12 7.4l.75 1.85L14.6 10l-1.85.75L12 12.6l-.75-1.85L9.4 10l1.85-.75L12 7.4Z"
        fill="currentColor"
        stroke="none"
        className="kubai-part kubai-pop"
      />
    </svg>
  );
}

/**
 * EyeOffIcon — Kubai 24x24 Line-Duotone Hide History Icon
 */
export function EyeOffIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

/**
 * MailSendIcon — Kubai 24x24 Line-Duotone Envelope Notification Icon
 */
export function MailSendIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={mergeClass('kubai-icon', className)}
      {...props}
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.1"
      />
      <path d="m3.5 6.5 8.5 6 8.5-6" />
    </svg>
  );
}
