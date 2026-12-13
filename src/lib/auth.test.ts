import { describe, expect, it } from 'vitest';
import {
  canAccessAdminUi,
  isAdminRole,
  isAllowedSchoolEmail,
  isOwnerRole,
  isStaffSchoolEmail,
  resolveEffectiveRole,
} from './auth';

describe('isAllowedSchoolEmail & isStaffSchoolEmail (@psuwit.ac.th)', () => {
  it('allows only @psuwit.ac.th emails', () => {
    expect(isAllowedSchoolEmail('65123@psuwit.ac.th')).toBe(true);
    expect(isAllowedSchoolEmail('Somchai@PSUWIT.AC.TH')).toBe(true);
    expect(isAllowedSchoolEmail('student@gmail.com')).toBe(false);
    expect(isAllowedSchoolEmail('')).toBe(false);
    expect(isAllowedSchoolEmail(null)).toBe(false);
  });

  it('permits only non-numeric staff @psuwit.ac.th emails for Admin/Owner assignment', () => {
    expect(isStaffSchoolEmail('peelaphat@psuwit.ac.th')).toBe(true);
    expect(isStaffSchoolEmail('teacher.a@psuwit.ac.th')).toBe(true);
    expect(isStaffSchoolEmail('Admin01@PSUWIT.AC.TH')).toBe(true);
    // Reject numeric-only student IDs
    expect(isStaffSchoolEmail('6019@psuwit.ac.th')).toBe(false);
    expect(isStaffSchoolEmail('65123@psuwit.ac.th')).toBe(false);
    // Reject non-school & malformed emails
    expect(isStaffSchoolEmail('teacher@gmail.com')).toBe(false);
    expect(isStaffSchoolEmail('@psuwit.ac.th')).toBe(false);
    expect(isStaffSchoolEmail('bad email@psuwit.ac.th')).toBe(false);
    expect(isStaffSchoolEmail(undefined)).toBe(false);
  });
});

describe('resolveEffectiveRole, isAdminRole, isOwnerRole & canAccessAdminUi', () => {
  it('strictly honors database allowlist roles and never auto-promotes unlisted staff', () => {
    expect(resolveEffectiveRole('owner')).toBe('owner');
    expect(resolveEffectiveRole('admin')).toBe('admin');
    expect(resolveEffectiveRole('student')).toBe('student');
    expect(resolveEffectiveRole(undefined)).toBe('student');
    expect(resolveEffectiveRole(null)).toBe('student');
  });

  it('distinguishes owner vs admin vs student cleanly', () => {
    expect(isOwnerRole('owner')).toBe(true);
    expect(isOwnerRole('admin')).toBe(false);
    expect(isOwnerRole('student')).toBe(false);

    expect(isAdminRole('owner')).toBe(true);
    expect(isAdminRole('admin')).toBe(true);
    expect(isAdminRole('student')).toBe(false);
    expect(isAdminRole(null)).toBe(false);
  });

  it('shows admin UI strictly to hydrated owner and admin accounts only', () => {
    expect(canAccessAdminUi(true, false, 'owner')).toBe(true);
    expect(canAccessAdminUi(true, false, 'admin')).toBe(true);
    expect(canAccessAdminUi(true, false, 'student')).toBe(false);
    expect(canAccessAdminUi(true, true, 'owner')).toBe(false);
    expect(canAccessAdminUi(true, true, 'admin')).toBe(false);
    expect(canAccessAdminUi(false, false, 'owner')).toBe(false);
    expect(canAccessAdminUi(true, false, null)).toBe(false);
  });
});
