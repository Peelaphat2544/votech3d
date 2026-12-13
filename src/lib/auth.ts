import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { clearBookingDraft } from './bookingDraft';
import type { UserRole } from '../types/database';

export const ALLOWED_DOMAIN = 'psuwit.ac.th';
const STUDENT_NUMERIC_EMAIL_RE = /^[0-9]+@psuwit\.ac\.th$/i;

export interface UserProfile {
  fullName: string;
  avatarUrl: string | null;
}

export function isAllowedSchoolEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${ALLOWED_DOMAIN}`);
}

/**
 * Infer default role from @psuwit.ac.th email pattern:
 * - Numeric-only local part (e.g. 65123@psuwit.ac.th) -> 'student'
 * - Non-numeric / alphabetic local part (e.g. name@psuwit.ac.th) -> 'admin'
 */
export function inferRoleFromEmail(email?: string | null): UserRole {
  if (!isAllowedSchoolEmail(email)) return 'student';
  const normalized = email!.trim().toLowerCase();
  if (STUDENT_NUMERIC_EMAIL_RE.test(normalized)) {
    return 'student';
  }
  return 'admin';
}

/**
 * Authoritative role resolution:
 * - If `users_role` has an explicit role ('admin' | 'student'), honor it.
 * - Otherwise fall back to the @psuwit.ac.th email pattern.
 */
export function resolveEffectiveRole(
  dbRole: UserRole | null | undefined,
  email?: string | null
): UserRole {
  if (dbRole === 'admin' || dbRole === 'student') {
    return dbRole;
  }
  return inferRoleFromEmail(email);
}

/**
 * Strictly determine whether the Admin menu/UI should be rendered.
 */
export function canAccessAdminUi(
  hasUser: boolean,
  loading: boolean,
  role: UserRole | null | undefined
): boolean {
  return Boolean(hasUser && !loading && role === 'admin');
}

export function extractGoogleProfile(user?: User | null): UserProfile {
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    '';
  const rawAvatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    null;

  return {
    fullName: rawName,
    avatarUrl: rawAvatar,
  };
}

export async function signInWithGooglePsuwit() {
  const redirectTo = `${window.location.origin}/`;
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        hd: ALLOWED_DOMAIN,
        prompt: 'select_account',
      },
    },
  });
}

export async function signOut() {
  clearBookingDraft();
  return supabase.auth.signOut();
}
