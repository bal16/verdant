import { describe, expect, it } from 'vitest';

import { DEFAULT_POST_SIGN_IN_REDIRECT, resolvePostSignInRedirect } from './redirect';

describe('resolvePostSignInRedirect', () => {
  it('accepts same-origin absolute paths unchanged', () => {
    expect(resolvePostSignInRedirect('/dashboard/overview')).toBe('/dashboard/overview');
    expect(resolvePostSignInRedirect('/dashboard/transactions?month=2026-01')).toBe(
      '/dashboard/transactions?month=2026-01'
    );
    expect(resolvePostSignInRedirect('/dashboard/settings/profile#section')).toBe(
      '/dashboard/settings/profile#section'
    );
    expect(resolvePostSignInRedirect('/')).toBe('/');
  });

  it('defaults to the dashboard overview for missing or non-string input', () => {
    for (const raw of [undefined, null, '', 0, 42, true, {}, [], ['/dashboard/overview']]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
    expect(DEFAULT_POST_SIGN_IN_REDIRECT).toBe('/dashboard/overview');
  });

  it('rejects protocol-relative and absolute URL open redirects', () => {
    for (const raw of [
      '//evil.example/phish',
      '///evil.example/phish',
      'https://evil.example/phish',
      'http://evil.example',
      'javascript:alert(1)',
      'dashboard/overview',
      './dashboard/overview'
    ]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects backslash tricks browsers normalize to slashes', () => {
    for (const raw of ['/\\evil.example', '/dashboard\\overview', '\\\\evil.example']) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects encoded slash/backslash separators', () => {
    for (const raw of ['/%2fevil.example', '/%2Fevil.example', '/%5cevil.example']) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects whitespace and control characters', () => {
    for (const raw of [
      ' /dashboard/overview',
      '/dashboard/overview ',
      '/dash board',
      '/dashboard/\toverview',
      '/dashboard/\noverview',
      '/dashboard/\u0000overview'
    ]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });
});
