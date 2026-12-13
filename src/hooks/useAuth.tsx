import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  extractGoogleProfile,
  isAllowedSchoolEmail,
  resolveEffectiveRole,
  signOut,
  type UserProfile,
} from '../lib/auth';
import type { UserRole } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  role: UserRole;
  profile: UserProfile;
  loading: boolean;
  domainError: string | null;
}

const EMPTY_PROFILE: UserProfile = { fullName: '', avatarUrl: null };

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  role: 'student',
  profile: EMPTY_PROFILE,
  loading: true,
  domainError: null,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>('student');
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [domainError, setDomainError] = useState<string | null>(null);
  const syncSeqRef = useRef(0);

  async function syncSession(nextSession: Session | null) {
    const seq = ++syncSeqRef.current;

    if (!nextSession?.user) {
      setSession(null);
      setRole('student');
      setProfile(EMPTY_PROFILE);
      setLoading(false);
      return;
    }

    const email = nextSession.user.email ?? '';
    if (!isAllowedSchoolEmail(email)) {
      setDomainError('อนุญาตเฉพาะบัญชี Google ของโรงเรียนเท่านั้น');
      await signOut();
      if (seq !== syncSeqRef.current) return;
      setSession(null);
      setRole('student');
      setProfile(EMPTY_PROFILE);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDomainError(null);
    setSession(nextSession);

    const googleProfile = extractGoogleProfile(nextSession.user);

    const { data } = await supabase
      .from('users_role')
      .select('role, full_name, avatar_url')
      .eq('email', email.toLowerCase())
      .maybeSingle();

    if (seq !== syncSeqRef.current) return;

    const dbRole = data?.role as UserRole | undefined;
    setRole(resolveEffectiveRole(dbRole, email));
    setProfile({
      fullName: (data?.full_name as string | null)?.trim() || googleProfile.fullName,
      avatarUrl: (data?.avatar_url as string | null)?.trim() || googleProfile.avatarUrl,
    });
    setLoading(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      syncSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      syncSession(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        role,
        profile,
        loading,
        domainError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
