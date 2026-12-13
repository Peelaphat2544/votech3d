import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { clearBookingDraft } from './bookingDraft';
import type { UserRole } from '../types/database';

export const ALLOWED_DOMAIN = 'psuwit.ac.th';
const SCHOOL_EMAIL_FORMAT_RE = /^[a-z0-9._%+-]+@psuwit\.ac\.th$/i;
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
 * Staff @psuwit.ac.th email check (valid format and NOT a numeric-only student ID).
 * Used when the Owner adds a staff Admin or transfers Ownership.
 */
export function isStaffSchoolEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return SCHOOL_EMAIL_FORMAT_RE.test(normalized) && !STUDENT_NUMERIC_EMAIL_RE.test(normalized);
}

export function isAdminRole(role?: UserRole | null): boolean {
  return role === 'owner' || role === 'admin';
}

export function isOwnerRole(role?: UserRole | null): boolean {
  return role === 'owner';
}

/**
 * Authoritative role resolution (strict database allowlist):
 * - Honors explicit database role ('owner' | 'admin' | 'student').
 * - Unlisted accounts ALWAYS default to 'student' (no automatic staff promotion).
 */
export function resolveEffectiveRole(dbRole?: UserRole | null): UserRole {
  if (dbRole === 'owner' || dbRole === 'admin' || dbRole === 'student') {
    return dbRole;
  }
  return 'student';
}

/**
 * Strictly determine whether the Admin menu/UI should be rendered.
 */
export function canAccessAdminUi(
  hasUser: boolean,
  loading: boolean,
  role: UserRole | null | undefined
): boolean {
  return Boolean(hasUser && !loading && isAdminRole(role));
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
