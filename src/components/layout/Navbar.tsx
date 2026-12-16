import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { canAccessAdminUi, signInWithGooglePsuwit, signOut } from '../../lib/auth';
import {
  HomeNavIcon,
  PrinterIcon,
  SlicerLayersIcon,
  UserAdminIcon,
  VotechLogo,
} from '../icons/SvgIcons';
import { ConfirmModal } from '../ui/ConfirmModal';

export function Navbar() {
  const { user, role, profile, loading } = useAuth();
  const { pathname } = useLocation();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleConfirmSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setConfirmSignOutOpen(false);
    }
  }

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile.avatarUrl]);

  const isAdmin = canAccessAdminUi(Boolean(user), loading, role);

  const navLinks = [
    { to: '/', label: 'หน้าหลัก', icon: HomeNavIcon },
    { to: '/book', label: 'จองคิวพิมพ์', icon: PrinterIcon },
    { to: '/my-bookings', label: 'งานของฉัน', icon: SlicerLayersIcon },
    ...(isAdmin
      ? [
          { to: '/monitor', label: 'Monitor', icon: PrinterIcon },
          { to: '/admin', label: 'ผู้ดูแลระบบ', icon: UserAdminIcon },
        ]
      : []),
  ];

  const dockGridClass = navLinks.length >= 5 ? 'grid-cols-5' : navLinks.length === 4 ? 'grid-cols-4' : 'grid-cols-3';

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/75 bg-white/78 shadow-[0_1px_14px_rgba(15,23,42,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3 lg:px-8">
          <Link to="/" className="group flex min-h-[44px] items-center gap-2.5 sm:gap-3">
            <VotechLogo className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
            <div className="min-w-0">
              <span className="font-display-tight block text-base font-bold text-slate-900 sm:text-lg">
                Votech <span className="text-blue-600">3D</span>
              </span>
              <p className="truncate text-[11px] font-medium text-slate-500">ระบบจองคิวพิมพ์ 3 มิติ</p>
            </div>
          </Link>

          {/* Desktop & Tablet Inline Segmented Navigation */}
          {user && (
            <nav
              aria-label="เมนูหลัก"
              className="hidden items-center gap-1 rounded-2xl border border-slate-200/75 bg-slate-100/70 p-1 md:flex"
            >
              {navLinks.map((item) => {
                const active = pathname === item.to;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`group inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      active
                        ? 'border border-blue-200/80 bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-700'}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {user ? (
              <>
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/85 px-2 py-1.5 lg:px-3">
                  {profile.avatarUrl && !avatarFailed ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.fullName || user.email || 'โปรไฟล์ผู้ใช้'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-blue-100"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                      <UserAdminIcon className="h-4 w-4" />
                    </div>
                  )}
                  <div className="hidden text-right lg:block">
                    <p className="max-w-[180px] truncate text-xs font-semibold text-slate-800">
                      {profile.fullName || user.email}
                    </p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        role === 'owner'
                          ? 'bg-amber-100 text-amber-800'
                          : isAdmin
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {role === 'owner' ? 'เจ้าของระบบ' : isAdmin ? 'ผู้ดูแลระบบ' : 'นักเรียน'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmSignOutOpen(true)}
                  className="lab-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  ออกจากระบบ
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGooglePsuwit()}
                className="lab-btn-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold sm:text-sm"
              >
                เข้าสู่ระบบด้วย Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Thumb-Friendly Mobile Floating Frosted-Glass Bottom Navigation */}
      {user && (
        <nav
          aria-label="แถบนำทางมือถือ"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden"
        >
          <div className={`lab-glass-dock pointer-events-auto mx-auto grid max-w-md gap-1 rounded-2xl p-1.5 ${dockGridClass}`}>
            {navLinks.map((item) => {
              const active = pathname === item.to;
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-center transition ${
                    active
                      ? 'border border-blue-200/80 bg-blue-50/95 text-blue-700 shadow-xs'
                      : 'text-slate-600 active:bg-slate-100/80'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`}
                  />
                  <span className="max-w-full truncate text-[11px] leading-tight font-semibold">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      <ConfirmModal
        isOpen={confirmSignOutOpen}
        title="ยืนยันออกจากระบบ"
        message="ต้องการออกจากระบบ Votech 3D ใช่หรือไม่"
        confirmLabel="ออกจากระบบ"
        variant="danger"
        isLoading={signingOut}
        onConfirm={handleConfirmSignOut}
        onCancel={() => setConfirmSignOutOpen(false)}
      />
    </>
  );
}
