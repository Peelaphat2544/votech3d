import { useId, type SVGProps } from 'react';
import type { PrinterStatus } from '../../types/database';

export interface Printer3DSvgProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  status?: PrinterStatus;
  variant?: 'card' | 'showcase';
  ariaLabel?: string;
}

/**
 * Printer3DSvg
 * Reusable status-aware React SVG component faithfully wrapping the vector geometry
 * of `3d-printer-svgrepo-com.svg` (while keeping the original root SVG file untouched).
 *
 * - `printing` / `showcase`: smooth extruder carriage sweep, glowing nozzle tip, and
 *   clipped build-layer shimmer across the printed model.
 * - `available`: calm, crisp full-color resting state with hover lift.
 * - `maintenance`: muted/desaturated resting state with animations disabled.
 */
export function Printer3DSvg({
  status = 'available',
  variant = 'card',
  ariaLabel,
  className,
  ...props
}: Printer3DSvgProps) {
  const uid = useId().replace(/:/g, '');
  const nozzleGlowId = `printer-nozzle-glow-${uid}`;
  const layerShimmerId = `printer-layer-shimmer-${uid}`;
  const modelClipId = `printer-model-clip-${uid}`;

  const isActive = status === 'printing' || variant === 'showcase';
  const isMaintenance = status === 'maintenance';

  const statusClass =
    variant === 'showcase'
      ? 'printer-svg-printing'
      : status === 'printing'
        ? 'printer-svg-printing'
        : isMaintenance
          ? 'printer-svg-maintenance'
          : 'printer-svg-available';

  const mergedClass = className ? `${statusClass} ${className}` : statusClass;

  return (
    <svg
      viewBox="0 0 396.007 396.007"
      preserveAspectRatio="xMidYMid meet"
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      className={mergedClass}
      {...props}
    >
      <defs>
        <radialGradient id={nozzleGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#3B82F6" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={layerShimmerId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFF7ED" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <clipPath id={modelClipId}>
          <polygon points="305.994,265.572 89.994,265.572 115.954,229.242 280.024,229.242" />
        </clipPath>
      </defs>

      <g>
        {/* Top right gantry supports & interior left backdrop */}
        <rect x="258.454" y="67.511" fill="#638591" width="80.667" height="33.333" />
        <rect x="339.121" y="67.511" fill="#99B5C4" width="22.126" height="33.333" />
        <rect x="15.004" y="67.512" fill="#4D4D4D" width="167.99" height="221.99" />

        {/* Dual curved filament feed tubes */}
        <path
          fill="#EF7954"
          d="M247.454,128.242h-7v-7.296c0-8.659-7.045-15.704-15.704-15.704h-35.592
          c-12.52,0-22.704-10.185-22.704-22.704V67.511h7v15.027c0,8.659,7.045,15.704,15.704,15.704h35.592
          c12.52,0,22.704,10.185,22.704,22.704V128.242z"
        />
        <path
          fill="#F9ED82"
          d="M264.454,128.242h-7v-21.296c0-8.659-7.045-15.704-15.704-15.704h-2.176
          c-12.52,0-22.704-10.185-22.704-22.704V53.511h7v15.027c0,8.659,7.045,15.704,15.704,15.704h2.176
          c12.52,0,22.704,10.185,22.704,22.704V128.242z"
        />

        {/* Right vertical bracket & horizontal gantry rod */}
        <rect x="321.913" y="100.844" fill="#808080" width="13.333" height="59.333" />
        <rect x="275.662" y="100.844" fill="#666666" width="46.251" height="59.333" />
        <path
          fill="#CCCCCC"
          d="M298.787,148.908h-195c-3.13,0-5.667-2.537-5.667-5.667v0c0-3.13,2.537-5.667,5.667-5.667h195
          c3.13,0,5.667,2.537,5.667,5.667v0C304.454,146.371,301.917,148.908,298.787,148.908z"
        />

        {/* Printer base, 3 structural feet, and heated build plate */}
        <rect x="0" y="304.498" fill="#808080" width="395.98" height="23.143" />
        <rect x="197.99" y="304.498" fill="#999999" width="197.99" height="23.143" />
        <polygon fill="#808080" points="55.497,327.642 0,327.642 11.587,368.995 43.91,368.995" />
        <polygon fill="#808080" points="223.86,327.642 168.362,327.642 179.95,368.995 212.272,368.995" />
        <polygon fill="#808080" points="396.007,327.642 340.51,327.642 352.097,368.995 384.42,368.995" />
        <rect x="52.657" y="265.575" fill="#E6E6E6" width="290.667" height="23.923" />
        <rect x="52.657" y="265.575" fill="#B3B3B3" width="136.797" height="23.923" />
        <polygon fill="#999999" points="197.99,327.642 197.99,368.995 212.272,368.995 223.886,327.642" />
        <polygon fill="#666666" points="29.601,327.642 29.601,368.995 43.883,368.995 55.497,327.642" />
        <polygon fill="#999999" points="370.111,327.642 370.111,368.995 384.393,368.995 396.007,327.642" />

        {/* Top left gantry supports */}
        <rect x="58.662" y="67.511" fill="#638591" width="80.667" height="33.333" />
        <rect x="122.121" y="100.844" fill="#808080" width="13.333" height="59.333" />
        <rect x="75.87" y="100.844" fill="#666666" width="46.251" height="59.333" />
        <rect x="139.328" y="67.511" fill="#99B5C4" width="22.126" height="33.333" />

        {/* Printed 3D model resting on build plate */}
        <polygon fill="#EF7954" points="305.994,265.572 89.994,265.572 115.954,229.242 280.024,229.242" />
        <polygon fill="#D3674A" points="197.994,229.242 197.994,265.572 89.994,265.572 115.954,229.242" />

        {/* Clipped build-layer shimmer highlight on active printing models */}
        {isActive && (
          <g clipPath={`url(#${modelClipId})`}>
            <rect
              x="160"
              y="226"
              width="76"
              height="44"
              fill={`url(#${layerShimmerId})`}
              className="anim-printer-layer-shimmer"
            />
          </g>
        )}

        {/* Extruder carriage, hotend, nozzle, and active extruded filament bead */}
        <g className={isActive ? 'anim-printer-head' : undefined}>
          <rect x="245.454" y="128.242" fill="#999999" width="40.667" height="36.667" />
          <rect x="228.787" y="128.242" fill="#808080" width="20.333" height="36.667" />
          <path
            fill="#CCCCCC"
            d="M237.454,148.908h-12.333c-3.13,0-5.667-2.537-5.667-5.667v0c0-3.13,2.537-5.667,5.667-5.667h12.333
            c3.13,0,5.667,2.537,5.667,5.667v0C243.121,146.371,240.584,148.908,237.454,148.908z"
          />
          <g>
            <rect x="239.954" y="164.908" fill="#99B5C4" width="35.5" height="28.833" />
            <rect x="239.954" y="164.908" fill="#638591" width="15" height="28.833" />
          </g>
          <rect x="251.704" y="193.742" fill="#99B5C4" width="12" height="10" />
          <path
            fill="#EF7954"
            d="M241.379,232.742h-43.385v-7h43.385c6.75,0,12.242-5.492,12.242-12.242v-9.758h7v9.758
            C260.621,224.11,251.989,232.742,241.379,232.742z"
          />

          {/* Subtle glowing thermal pulse at nozzle tip when printing */}
          {isActive && (
            <g className="anim-nozzle-glow">
              <circle cx="257.7" cy="204" r="19" fill={`url(#${nozzleGlowId})`} />
              <circle cx="257.7" cy="204" r="4.5" fill="#E0F2FE" />
            </g>
          )}
        </g>

        {/* Outer front enclosure frame walls */}
        <path
          fill="#999999"
          d="M197.99,27.012v277.486h197.99V27.012H197.99z M380.98,289.498H212.99V67.511h167.99V289.498z"
        />
        <path
          fill="#808080"
          d="M0,27.012v277.486h197.99V27.012H0z M182.99,289.498H15V67.511h167.99V289.498z"
        />

        {/* Left glass door diagonal reflections */}
        <g>
          <polygon opacity="0.49" fill="#F2F2F2" points="15.004,67.512 15.004,170.922 118.414,67.512" />
          <polygon opacity="0.49" fill="#F2F2F2" points="93.124,289.502 182.994,289.502 182.994,199.632" />
          <polygon
            opacity="0.49"
            fill="#F2F2F2"
            points="15.004,274.622 15.004,289.502 46.274,289.502 182.994,152.782 182.994,106.632"
          />
        </g>
      </g>
    </svg>
  );
}
