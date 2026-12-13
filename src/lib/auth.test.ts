import { describe, expect, it } from 'vitest';
import { inferRoleFromEmail, isAllowedSchoolEmail } from './auth';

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
