import { describe, expect, it } from 'vitest';
import {
  canAccessAdminUi,
  inferRoleFromEmail,
  isAllowedSchoolEmail,
  resolveEffectiveRole,
} from './auth';

describe('isAllowedSchoolEmail & inferRoleFromEmail (@psuwit.ac.th)', () => {
  it('allows only @psuwit.ac.th emails', () => {
    expect(isAllowedSchoolEmail('65123@psuwit.ac.th')).toBe(true);
    expect(isAllowedSchoolEmail('Somchai@PSUWIT.AC.TH')).toBe(true);
    expect(isAllowedSchoolEmail('student@gmail.com')).toBe(false);
    expect(isAllowedSchoolEmail('')).toBe(false);
    expect(isAllowedSchoolEmail(null)).toBe(false);
  });

  it('assigns student role to numeric-only @psuwit.ac.th emails', () => {
    expect(inferRoleFromEmail('65123@psuwit.ac.th')).toBe('student');
    expect(inferRoleFromEmail(' 67001234@psuwit.ac.th ')).toBe('student');
  });

  it('assigns admin role to alphabetic @psuwit.ac.th teacher emails', () => {
    expect(inferRoleFromEmail('somchai@psuwit.ac.th')).toBe('admin');
    expect(inferRoleFromEmail('teacher.a@psuwit.ac.th')).toBe('admin');
    expect(inferRoleFromEmail('Admin01@PSUWIT.AC.TH')).toBe('admin');
  });

  it('defaults to student for non-school emails', () => {
    expect(inferRoleFromEmail('teacher@gmail.com')).toBe('student');
    expect(inferRoleFromEmail(undefined)).toBe('student');
  });
});

describe('resolveEffectiveRole & canAccessAdminUi', () => {
  it('prioritizes explicit database role over email inference', () => {
    expect(resolveEffectiveRole('student', 'somchai@psuwit.ac.th')).toBe('student');
    expect(resolveEffectiveRole('admin', '65123@psuwit.ac.th')).toBe('admin');
    expect(resolveEffectiveRole(undefined, '65123@psuwit.ac.th')).toBe('student');
    expect(resolveEffectiveRole(null, 'somchai@psuwit.ac.th')).toBe('admin');
  });

  it('strictly hides admin UI for students, guests, or while loading', () => {
    expect(canAccessAdminUi(true, false, 'admin')).toBe(true);
    expect(canAccessAdminUi(true, false, 'student')).toBe(false);
    expect(canAccessAdminUi(true, true, 'admin')).toBe(false);
    expect(canAccessAdminUi(false, false, 'admin')).toBe(false);
    expect(canAccessAdminUi(true, false, null)).toBe(false);
  });
});
