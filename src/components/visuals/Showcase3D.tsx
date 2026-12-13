/**
 * LowPolyBirdHeroVisual
 * Multi-layered animated 3D showcase for HeroBanner:
 * - Sculpted 3D Low-Poly Kingfisher Bird levitating with subtle wing flex & 3D layer-scan sweep
 * - Circular heated print bed with blueprint radial rings
 * - Companion 3D-printed electronic sensor module with pulsing circuit traces & interlocking gears
 */
export function LowPolyBirdHeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[470px] select-none">
      <svg
        viewBox="0 0 460 320"
        fill="none"
        role="img"
        aria-label="ภาพประกอบชิ้นงานพิมพ์ 3 มิติ นก Low-Poly และอุปกรณ์อิเล็กทรอนิกส์"
        className="h-auto w-full drop-shadow-[0_14px_28px_rgba(37,99,235,0.12)]"
      >
        <defs>
          <radialGradient id="hero-bed-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.4" />
            <stop offset="65%" stopColor="#DBEAFE" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hero-bed-plate" x1="80" y1="220" x2="340" y2="285" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id="hero-scan-beam" x1="120" y1="0" x2="310" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
            <stop offset="25%" stopColor="#38BDF8" stopOpacity="0.75" />
            <stop offset="50%" stopColor="#2563EB" stopOpacity="0.95" />
            <stop offset="75%" stopColor="#38BDF8" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hero-scan-cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hero-device-shell" x1="315" y1="170" x2="432" y2="255" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id="hero-visor" x1="335" y1="196" x2="405" y2="224" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <pattern id="hero-layer-lines" width="8" height="4" patternUnits="userSpaceOnUse">
            <line x1="0" y1="2" x2="8" y2="2" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="0.7" />
          </pattern>
        </defs>

        {/* Subtle CAD background orbit rings */}
        <circle cx="215" cy="158" r="134" stroke="#CBD5E1" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx="215" cy="158" r="102" stroke="#93C5FD" strokeOpacity="0.4" strokeWidth="1" />

        {/* Ambient glow on build platform */}
        <ellipse cx="212" cy="252" rx="145" ry="44" fill="url(#hero-bed-glow)" />

        {/* Circular 3D Printer Heated Build Plate */}
        <g>
          {/* Base thickness */}
          <ellipse cx="212" cy="256" rx="122" ry="34" fill="#CBD5E1" />
          <ellipse cx="212" cy="250" rx="122" ry="34" fill="url(#hero-bed-plate)" stroke="#94A3B8" strokeWidth="1.2" />
          {/* Inner calibration rings */}
          <ellipse cx="212" cy="250" rx="96" ry="26" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="3 4" />
          <ellipse cx="212" cy="250" rx="64" ry="17" stroke="#93C5FD" strokeWidth="1.2" />
          <line x1="110" y1="250" x2="314" y2="250" stroke="#CBD5E1" strokeWidth="0.9" strokeOpacity="0.8" />
          <line x1="212" y1="222" x2="212" y2="278" stroke="#CBD5E1" strokeWidth="0.9" strokeOpacity="0.8" />
        </g>

        {/* Soft shadow cast by levitating low-poly bird */}
        <ellipse cx="206" cy="248" rx="48" ry="11" fill="#1E3A8A" fillOpacity="0.1" />

        {/* Overhead slim 3D laser/nozzle projection rail */}
        <g>
          <path d="M98 42H324" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          <g className="anim-nozzle-sweep">
            <rect x="200" y="34" width="24" height="14" rx="4" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
            <path d="M207 48H217L214.5 55H209.5L207 48Z" fill="#2563EB" />
            <circle cx="212" cy="56.5" r="3" fill="#38BDF8" className="anim-nozzle-glow" />
          </g>
        </g>

        {/* Sculpted 3D Low-Poly Kingfisher Bird */}
        <g className="anim-bird-float">
          {/* Far/Right Wing — faceted origami geometry */}
          <g className="anim-wing-right">
            <polygon points="214,132 288,68 262,126" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="214,132 262,126 242,154" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="288,68 312,92 262,126" fill="#BFDBFE" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="262,126 300,118 242,154" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
          </g>

          {/* Tail Feathers — layered low-poly wedge */}
          <g>
            <polygon points="154,180 102,216 138,208" fill="#1E40AF" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="154,180 138,208 172,196" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="102,216 122,226 138,208" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
          </g>

          {/* Main Sculpted Torso & Warm Kingfisher Breast Facets */}
          <g>
            {/* Upper dorsal back */}
            <polygon points="168,142 222,126 210,164" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="154,180 168,142 210,164" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Mid flank */}
            <polygon points="222,126 248,148 210,164" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Lower belly — clean pearl light facet */}
            <polygon points="154,180 210,164 198,196" fill="#DBEAFE" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="154,180 198,196 172,196" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Kingfisher warm amber chest highlight facets */}
            <polygon points="210,164 248,148 234,184" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="210,164 234,184 198,196" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="248,148 258,168 234,184" fill="#D97706" stroke="#FFFFFF" strokeWidth="0.8" />
          </g>

          {/* Faceted Head, Crest & Sleek Beak */}
          <g>
            {/* Crown & neck */}
            <polygon points="222,126 246,102 264,120" fill="#1E40AF" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="222,126 264,120 248,148" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="246,102 272,110 264,120" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Cheek pearl patch */}
            <polygon points="248,148 264,120 272,136" fill="#EFF6FF" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Sleek tapered beak */}
            <polygon points="272,110 318,118 264,120" fill="#334155" stroke="#FFFFFF" strokeWidth="0.7" />
            <polygon points="264,120 318,118 272,128" fill="#64748B" stroke="#FFFFFF" strokeWidth="0.7" />
            {/* Eye */}
            <circle cx="258" cy="116" r="3" fill="#0F172A" />
            <circle cx="259" cy="115" r="1" fill="#FFFFFF" />
          </g>

          {/* Front/Left Wing — sweeping layered origami facets */}
          <g className="anim-wing-left">
            <polygon points="186,148 118,86 158,136" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="118,86 96,112 158,136" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="186,148 158,136 146,164" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="158,136 112,134 146,164" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="118,86 154,96 186,148" fill="#EFF6FF" fillOpacity="0.9" stroke="#FFFFFF" strokeWidth="0.8" />
          </g>

          {/* Subtle 3D print layer texture overlay on torso */}
          <polygon points="168,142 222,126 248,148 234,184 198,196 154,180" fill="url(#hero-layer-lines)" />
        </g>

        {/* Animated 3D Printing Layer-Scanlight Plane */}
        <g className="anim-layer-scan">
          <ellipse cx="212" cy="148" rx="92" ry="14" fill="url(#hero-scan-cone)" />
          <line x1="120" y1="148" x2="304" y2="148" stroke="url(#hero-scan-beam)" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="152" cy="148" r="2.2" fill="#38BDF8" />
          <circle cx="272" cy="148" r="2.2" fill="#2563EB" />
        </g>

        {/* Companion 3D-Printed Electronic Prototype & Interlocking Gears (Bottom Right) */}
        <g>
          {/* Animated PCB trace connector from build bed to electronic device */}
          <path
            d="M284 252 H316 L330 238 H346"
            stroke="#93C5FD"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M284 252 H316 L330 238 H346"
            stroke="#2563EB"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="anim-trace-flow"
          />

          {/* Large Precision 3D Gear behind module */}
          <g className="anim-gear-spin">
            <g transform="translate(396, 178)">
              <circle cx="0" cy="0" r="21" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="2" />
              <circle cx="0" cy="0" r="9" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.8" />
              <path
                d="M0-26v5M0 21v5M-26 0h5M21 0h5M-18-18l3.5 3.5M14.5 14.5L18 18M18-18l-3.5 3.5M-14.5 14.5L-18 18"
                stroke="#3B82F6"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* Secondary Interlocking Mini Gear */}
          <g className="anim-gear-reverse">
            <g transform="translate(425, 210)">
              <circle cx="0" cy="0" r="12" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.6" />
              <circle cx="0" cy="0" r="4.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.4" />
              <path
                d="M0-16v4M0 12v4M-16 0h4M12 0h4M-11-11l2.8 2.8M8.2 8.2L11 11M11-11l-2.8 2.8M-8.2 8.2L-11 11"
                stroke="#60A5FA"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* 3D-Printed Ergonomic Smart Robotic Sensor Enclosure */}
          <g>
            {/* Soft drop shadow */}
            <ellipse cx="372" cy="264" rx="46" ry="10" fill="#0F172A" fillOpacity="0.08" />
            {/* Curved chamfered shell */}
            <rect
              x="326"
              y="184"
              width="92"
              height="74"
              rx="22"
              fill="url(#hero-device-shell)"
              stroke="#94A3B8"
              strokeWidth="1.5"
            />
            {/* Top sensor dome ridge */}
            <path d="M350 184C354 174 390 174 394 184" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="1.3" />
            {/* Dark-blue optical visor */}
            <rect x="339" y="198" width="66" height="28" rx="14" fill="url(#hero-visor)" />
            {/* Dual optical sensor lenses */}
            <circle cx="358" cy="212" r="7" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.6" />
            <circle cx="358" cy="212" r="3" fill="#38BDF8" className="anim-circuit-pulse" />
            <circle cx="386" cy="212" r="7" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.6" />
            <circle cx="386" cy="212" r="3" fill="#38BDF8" className="anim-circuit-pulse" />
            {/* Vented 3D-printed cooling slots & LED bar */}
            <line x1="348" y1="238" x2="372" y2="238" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="348" y1="245" x2="366" y2="245" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="386" cy="241" r="3.5" fill="#10B981" className="anim-circuit-pulse" />
            <circle cx="397" cy="241" r="3.5" fill="#3B82F6" />
          </g>
        </g>

        {/* Left decorative floating low-poly geometric feather/accent */}
        <g className="anim-bird-float" style={{ animationDelay: '-1.8s' }}>
          <g transform="translate(46, 174)">
            <circle cx="24" cy="24" r="24" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
            <circle cx="24" cy="24" r="16" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1" />
            <path d="M16 28L24 12L32 24L24 34L16 28Z" fill="#2563EB" />
            <path d="M24 12L32 24L24 22V12Z" fill="#93C5FD" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/**
 * ElectronicDeviceLoginVisual
 * Showcase graphic for LoginPage:
 * - Detailed 3D-printed smart robotic/IoT sensor prototype with glowing PCB traces & spinning turbine gear
 * - Companion miniature 3D Low-Poly Origami Bird floating under an animated 3D nozzle beam
 */
export function ElectronicDeviceLoginVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[360px] select-none">
      <svg
        viewBox="0 0 380 310"
        fill="none"
        role="img"
        aria-label="ต้นแบบอุปกรณ์อิเล็กทรอนิกส์และนก Low-Poly จากเครื่องพิมพ์ 3 มิติ"
        className="h-auto w-full"
      >
        <defs>
          <linearGradient id="login-device-body" x1="66" y1="145" x2="262" y2="275" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id="login-visor-grad" x1="92" y1="168" x2="226" y2="218" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="55%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
          <radialGradient id="login-plate-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft architectural CAD arcs */}
        <circle cx="190" cy="160" r="126" stroke="#BFDBFE" strokeWidth="1.2" strokeDasharray="5 6" />
        <circle cx="190" cy="160" r="88" stroke="#DBEAFE" strokeWidth="1" />
        <ellipse cx="188" cy="268" rx="136" ry="26" fill="url(#login-plate-glow)" />

        {/* Overhead 3D extruder rail */}
        <path d="M74 34H306" stroke="#CBD5E1" strokeWidth="2.4" strokeLinecap="round" />
        <g className="anim-nozzle-sweep">
          <rect x="178" y="26" width="24" height="14" rx="4" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
          <path d="M185 40H195L192.5 47H187.5L185 40Z" fill="#2563EB" />
          <circle cx="190" cy="49" r="3" fill="#38BDF8" className="anim-nozzle-glow" />
        </g>

        {/* Floating Sculpted 3D Low-Poly Origami Bird (Upper Right) */}
        <g className="anim-bird-float">
          <g transform="translate(202, 54)">
            {/* Far wing */}
            <g className="anim-wing-right">
              <polygon points="56,42 98,10 82,42" fill="#93C5FD" stroke="#FFFFFF" strokeWidth="0.8" />
              <polygon points="56,42 82,42 70,56" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="0.8" />
            </g>
            {/* Body */}
            <polygon points="26,64 60,40 76,56 54,74" fill="#2563EB" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="26,64 54,74 36,78" fill="#1E40AF" stroke="#FFFFFF" strokeWidth="0.8" />
            <polygon points="60,40 84,36 76,56" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Warm amber accent */}
            <polygon points="54,74 76,56 70,74" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="0.8" />
            {/* Beak */}
            <polygon points="84,36 108,42 80,46" fill="#334155" stroke="#FFFFFF" strokeWidth="0.7" />
            <circle cx="77" cy="41" r="2" fill="#0F172A" />
            {/* Near wing */}
            <g className="anim-wing-left">
              <polygon points="48,50 12,18 36,48" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="0.8" />
              <polygon points="12,18 4,34 36,48" fill="#BFDBFE" stroke="#FFFFFF" strokeWidth="0.8" />
              <polygon points="48,50 36,48 28,62" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="0.8" />
            </g>
          </g>
        </g>

        {/* Illuminated PCB Circuit Traces connecting prototype to background */}
        <g>
          <path d="M52 214 H84 M52 232 H76 L88 220" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M52 214 H84 M52 232 H76 L88 220"
            stroke="#3B82F6"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="anim-trace-flow"
          />
          <circle cx="48" cy="214" r="3.5" fill="#2563EB" className="anim-circuit-pulse" />
          <circle cx="48" cy="232" r="3" fill="#60A5FA" />

          <path d="M254 206 H292 L308 190 H328" stroke="#CBD5E1" strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M254 206 H292 L308 190 H328"
            stroke="#2563EB"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="anim-trace-flow"
          />
          <circle cx="332" cy="190" r="3.5" fill="#38BDF8" className="anim-circuit-pulse" />
        </g>

        {/* Rotating Mechanical Gear beside Electronic Device */}
        <g className="anim-gear-spin">
          <g transform="translate(274, 240)">
            <circle cx="0" cy="0" r="22" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="2" />
            <circle cx="0" cy="0" r="8.5" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.8" />
            <path
              d="M0-27v5M0 22v5M-27 0h5M22 0h5M-19-19l3.5 3.5M15.5 15.5L19 19M19-19l-3.5 3.5M-15.5 15.5L-19 19"
              stroke="#3B82F6"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Main 3D-Printed Smart Electronic / Robotic Sensor Prototype */}
        <g>
          {/* Base shadow */}
          <ellipse cx="164" cy="268" rx="88" ry="14" fill="#0F172A" fillOpacity="0.09" />

          {/* Antenna / sensor beacon */}
          <line x1="164" y1="126" x2="164" y2="148" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="164" cy="122" r="5" fill="#3B82F6" className="anim-circuit-pulse" />

          {/* Chamfered ergonomic 3D-printed housing */}
          <rect
            x="78"
            y="146"
            width="172"
            height="114"
            rx="32"
            fill="url(#login-device-body)"
            stroke="#94A3B8"
            strokeWidth="1.6"
          />

          {/* Subtle horizontal print ridge accents */}
          <line x1="94" y1="154" x2="234" y2="154" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />

          {/* Brass heat-set insert rivets */}
          <circle cx="96" cy="164" r="2.6" fill="#F59E0B" />
          <circle cx="232" cy="164" r="2.6" fill="#F59E0B" />

          {/* Curved optical visor */}
          <rect x="98" y="168" width="132" height="46" rx="23" fill="url(#login-visor-grad)" />
          {/* Visor reflection */}
          <path d="M118 176H166" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="2.4" strokeLinecap="round" />

          {/* Dual Ultrasonic / Optical Sensor Lenses */}
          <circle cx="136" cy="191" r="13" fill="#0F172A" stroke="#60A5FA" strokeWidth="2" />
          <circle cx="136" cy="191" r="6" fill="#38BDF8" className="anim-circuit-pulse" />
          <circle cx="133" cy="188" r="2" fill="#FFFFFF" />

          <circle cx="192" cy="191" r="13" fill="#0F172A" stroke="#60A5FA" strokeWidth="2" />
          <circle cx="192" cy="191" r="6" fill="#38BDF8" className="anim-circuit-pulse" />
          <circle cx="189" cy="188" r="2" fill="#FFFFFF" />

          {/* Lower telemetry LEDs & printed ventilation grille */}
          <rect x="108" y="228" width="54" height="5" rx="2.5" fill="#CBD5E1" />
          <rect x="108" y="238" width="40" height="5" rx="2.5" fill="#E2E8F0" />
          <circle cx="186" cy="235" r="4.5" fill="#10B981" className="anim-circuit-pulse" />
          <circle cx="201" cy="235" r="4.5" fill="#3B82F6" />
          <circle cx="216" cy="235" r="4.5" fill="#93C5FD" />
        </g>
      </svg>
    </div>
  );
}
