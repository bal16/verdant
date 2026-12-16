import { describe, expect, it } from 'vitest';

import { getUserInitials } from './user-initials';

describe('getUserInitials', () => {
  it('takes first letters of the first two name words', () => {
    expect(getUserInitials('Budi Santoso', 'budi@example.com')).toBe('BS');
    expect(getUserInitials('Anne Marie Lee', null)).toBe('AM');
  });

  it('takes the single letter for a one-word name', () => {
    expect(getUserInitials('budi', 'budi@example.com')).toBe('B');
  });

  it('ignores surrounding whitespace and extra inner spaces', () => {
    expect(getUserInitials('  Budi   Santoso  ', null)).toBe('BS');
  });

  it('falls back to the first alphanumeric of the email local part', () => {
    expect(getUserInitials('', 'budi.santoso@example.com')).toBe('B');
    expect(getUserInitials(null, '9lives@example.com')).toBe('9');
    expect(getUserInitials('  ', '_budi@example.com')).toBe('B');
  });

  it('returns null when neither source yields a character', () => {
    expect(getUserInitials(null, null)).toBeNull();
    expect(getUserInitials('', '')).toBeNull();
    expect(getUserInitials(undefined, undefined)).toBeNull();
    expect(getUserInitials(null, '@example.com')).toBeNull();
  });
});
