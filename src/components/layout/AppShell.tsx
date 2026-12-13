import type { ReactNode } from 'react';
import { Navbar } from './Navbar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="lab-canvas relative min-h-screen overflow-x-clip text-slate-900">
      {/* Luminous low-glare ambient mesh orbs */}
      <div
        className="pointer-events-none fixed -left-24 top-16 z-0 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl sm:h-96 sm:w-96"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -right-24 top-8 z-0 h-80 w-80 rounded-full bg-indigo-200/25 blur-3xl sm:h-[420px] sm:w-[420px]"
        aria-hidden="true"
      />

      {/* Subtle light CAD circuit & orbital background accent */}
      <svg
        className="pointer-events-none fixed right-0 top-12 z-0 h-[340px] w-[340px] opacity-40 sm:h-[420px] sm:w-[420px]"
        viewBox="0 0 420 420"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="310" cy="110" r="165" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="5 7" />
        <circle cx="310" cy="110" r="110" stroke="#BFDBFE" strokeWidth="1" />
        <path
          d="M110 72H186L214 100H268M160 198H232L264 166H330"
          stroke="#CBD5E1"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle cx="110" cy="72" r="3.5" fill="#93C5FD" />
        <circle cx="268" cy="100" r="3.5" fill="#60A5FA" />
        <circle cx="160" cy="198" r="3" fill="#CBD5E1" />
      </svg>

      <Navbar />
      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-16 lg:px-8">
        {children}
      </main>
    </div>
  );
}
