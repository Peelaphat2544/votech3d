import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { signInWithGooglePsuwit } from '../lib/auth';
import { VotechLogo } from '../components/icons/SvgIcons';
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
        <div className="relative flex flex-col items-center justify-center border-b border-slate-200/80 bg-gradient-to-br from-sky-50/90 via-white/70 to-indigo-50/75 p-5 sm:p-8 md:col-span-6 md:border-b-0 md:border-r">
          <div className="animate-stagger stage-3d-tilt mx-auto w-full rounded-2xl">
            <ElectronicDeviceLoginVisual />
          </div>
        </div>

        {/* Right: Clean Frosted Login Card */}
        <div className="flex flex-col justify-center space-y-6 bg-white/90 p-6 text-center backdrop-blur-md sm:p-10 md:col-span-6 md:text-left">
          <VotechLogo className="mx-auto h-14 w-14 md:mx-0" />

          <div>
            <h1 className="font-display-tight text-2xl font-bold text-slate-900 sm:text-3xl lg:text-[2rem]">
              เข้าสู่ระบบ Votech <span className="text-blue-600">3D</span>
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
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
