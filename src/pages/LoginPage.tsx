import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { signInWithGooglePsuwit } from '../lib/auth';
import { FilamentSpoolIcon, PrinterIcon, SlicerLayersIcon, VotechLogo } from '../components/icons/SvgIcons';
import { ElectronicDeviceLoginVisual } from '../components/visuals/Showcase3D';

export function LoginPage() {
  const { user, loading, domainError } = useAuth();

  if (!loading && user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="mx-auto my-2 max-w-4xl sm:my-10">
      <div className="lab-hero-glass animate-stagger grid grid-cols-1 overflow-hidden rounded-3xl md:grid-cols-12">
        {/* Left: Animated 3D Electronic Prototype & Low-Poly Bird Showcase */}
        <div className="relative flex flex-col justify-between gap-5 border-b border-slate-200/80 bg-gradient-to-br from-sky-50/90 via-white/70 to-indigo-50/75 p-5 sm:p-8 md:col-span-6 md:border-b-0 md:border-r">
          <div className="animate-stagger stage-3d-tilt mx-auto w-full rounded-2xl">
            <ElectronicDeviceLoginVisual />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-white/90 bg-white/80 px-2 py-2.5 shadow-2xs backdrop-blur-sm">
              <PrinterIcon className="mx-auto mb-1 h-4 w-4 text-blue-600" />
              <p className="num-tabular text-[11px] font-semibold text-slate-700">4 เครื่องพิมพ์</p>
            </div>
            <div className="rounded-xl border border-white/90 bg-white/80 px-2 py-2.5 shadow-2xs backdrop-blur-sm">
              <FilamentSpoolIcon className="mx-auto mb-1 h-4 w-4 text-blue-600" />
              <p className="text-[11px] font-semibold text-slate-700">ส่งไฟล์ง่าย</p>
            </div>
            <div className="rounded-xl border border-white/90 bg-white/80 px-2 py-2.5 shadow-2xs backdrop-blur-sm">
              <SlicerLayersIcon className="mx-auto mb-1 h-4 w-4 text-blue-600" />
              <p className="text-[11px] font-semibold text-slate-700">คิวเรียลไทม์</p>
            </div>
          </div>
        </div>

        {/* Right: Clean Frosted Login Card */}
        <div className="flex flex-col justify-center space-y-6 bg-white/90 p-6 text-center backdrop-blur-md sm:p-10 md:col-span-6 md:text-left">
          <VotechLogo className="mx-auto h-14 w-14 md:mx-0" />

          <div>
            <h1 className="font-display-tight text-2xl font-bold text-slate-900 sm:text-[1.7rem]">
              เข้าสู่ระบบ Votech <span className="text-blue-600">3D</span>
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              กรุณาเข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน
            </p>
          </div>

          {domainError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {domainError}
            </div>
          )}

          <button
            type="button"
            onClick={() => signInWithGooglePsuwit()}
            className="lab-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-xl py-3.5 text-sm font-bold"
          >
            เข้าสู่ระบบด้วย Google
          </button>
        </div>
      </div>
    </div>
  );
}
