import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  extractGoogleProfile,
  isAdminRole,
  isAllowedSchoolEmail,
  isOwnerRole,
  resolveEffectiveRole,
  signOut,
  type UserProfile,
} from '../lib/auth';
import { clearBookingDraft } from '../lib/bookingDraft';
import type { UserRole } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  role: UserRole;
  isAdmin: boolean;
  isOwner: boolean;
  profile: UserProfile;
  loading: boolean;
  domainError: string | null;
  refreshRole: () => Promise<void>;
}

const EMPTY_PROFILE: UserProfile = { fullName: '', avatarUrl: null };

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  role: 'student',
  isAdmin: false,
  isOwner: false,
  profile: EMPTY_PROFILE,
  loading: true,
  domainError: null,
  refreshRole: async () => {},
});

function mergeSessionSilently(prev: Session | null, next: Session): Session {
  if (
    prev &&
    prev.user.id === next.user.id &&
    prev.access_token === next.access_token &&
    prev.expires_at === next.expires_at
  ) {
    return prev;
  }
  return next;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [domainError, setDomainError] = useState<string | null>(null);

  const syncSeqRef = useRef(0);
  const hasHydratedRef = useRef(false);
  const hydratedUserIdRef = useRef<string | null>(null);
  const inFlightUserIdRef = useRef<string | null>(null);

  async function syncSession(nextSession: Session | null, event?: AuthChangeEvent) {
    if (!nextSession?.user) {
      syncSeqRef.current += 1;
      hydratedUserIdRef.current = null;
      inFlightUserIdRef.current = null;
      hasHydratedRef.current = true;
      if (event === 'SIGNED_OUT') {
        clearBookingDraft();
      }
      setSession(null);
      setRole('student');
      setProfile(EMPTY_PROFILE);
      setLoading(false);
      return;
    }

    const nextUserId = nextSession.user.id;
    const email = nextSession.user.email ?? '';

    if (!isAllowedSchoolEmail(email)) {
      const seq = ++syncSeqRef.current;
      hydratedUserIdRef.current = null;
      inFlightUserIdRef.current = null;
      setDomainError('อนุญาตเฉพาะบัญชี Google ของโรงเรียนเท่านั้น');
      await signOut();
      if (seq !== syncSeqRef.current) return;
      hasHydratedRef.current = true;
      setSession(null);
      setRole('student');
      setProfile(EMPTY_PROFILE);
      setLoading(false);
      return;
    }

    // Background token refresh or tab-focus SIGNED_IN for the SAME hydrated user:
    // never flip loading=true or reset state, so open forms / file pickers never unmount.
    if (hasHydratedRef.current && hydratedUserIdRef.current === nextUserId) {
      setDomainError(null);
      setSession((prev) => mergeSessionSilently(prev, nextSession));
      return;
    }

    // Same user is already mid-hydration (e.g. getSession + INITIAL_SESSION arriving together):
    // refresh session silently and let the in-flight profile/role fetch complete.
    if (inFlightUserIdRef.current === nextUserId) {
      setSession((prev) => mergeSessionSilently(prev, nextSession));
      return;
    }

    const seq = ++syncSeqRef.current;
    inFlightUserIdRef.current = nextUserId;

    // Only keep loading=true on very first mount before initial auth hydration completes.
    if (!hasHydratedRef.current) {
      setLoading(true);
    } else {
      // Different account signed in after hydration: clear prior admin privilege immediately.
      setRole('student');
    }

    setDomainError(null);
    setSession((prev) => mergeSessionSilently(prev, nextSession));

    const googleProfile = extractGoogleProfile(nextSession.user);

    const { data } = await supabase
      .from('users_role')
      .select('role, full_name, avatar_url')
      .eq('email', email.toLowerCase())
      .maybeSingle();

    if (seq !== syncSeqRef.current) return;

    const dbRole = data?.role as UserRole | undefined;
    hydratedUserIdRef.current = nextUserId;
    inFlightUserIdRef.current = null;
    hasHydratedRef.current = true;

    setRole(resolveEffectiveRole(dbRole));
    setProfile({
      fullName: (data?.full_name as string | null)?.trim() || googleProfile.fullName,
      avatarUrl: (data?.avatar_url as string | null)?.trim() || googleProfile.avatarUrl,
    });
    setLoading(false);
  }

  async function refreshRole() {
    const email = session?.user?.email?.trim().toLowerCase();
    if (!email) return;
    const { data } = await supabase
      .from('users_role')
      .select('role, full_name, avatar_url')
      .eq('email', email)
      .maybeSingle();

    const dbRole = data?.role as UserRole | undefined;
    setRole(resolveEffectiveRole(dbRole));
    if (data) {
      setProfile((prev) => ({
        fullName: (data.full_name as string | null)?.trim() || prev.fullName,
        avatarUrl: (data.avatar_url as string | null)?.trim() || prev.avatarUrl,
      }));
    }
  }

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      void syncSession(data.session, 'INITIAL_SESSION');
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      void syncSession(nextSession, event);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        role,
        isAdmin: isAdminRole(role),
        isOwner: isOwnerRole(role),
        profile,
        loading,
        domainError,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
