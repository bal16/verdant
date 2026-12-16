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

  it('rejects multi-layer encoded separators at every decode layer', () => {
    for (const raw of [
      // double-encoded slash: /%252f… decodes to /%2f… then //…
      '/%252fevil.example/phish',
      // triple-encoded slash
      '/%25252fevil.example/phish',
      // mixed-case encodings
      '/%252Fevil.example/phish',
      '/%2Fevil.example/phish',
      // double-encoded backslash
      '/%255cevil.example/phish',
      '/%255Cevil.example/phish',
      // encoded tab separator (single- and double-encoded)
      '/%09/evil.example/phish',
      '/%2509/evil.example/phish',
      '/dashboard%09/overview',
      // encoded newline / NUL after decoding
      '/dashboard%0a/overview',
      '/dashboard%00/overview'
    ]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects malformed percent-encoding', () => {
    for (const raw of ['/dashboard/%zz', '/dashboard/100%off', '/dashboard/%E0%A4%A']) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects post-sign-in targets inside the auth area (self-loop)', () => {
    for (const raw of [
      '/auth',
      '/auth/',
      '/auth/sign-in',
      '/auth/sign-in?redirect=/dashboard/overview',
      '/auth/sign-in?error=EMAIL_NOT_INVITED',
      '/auth?redirect=/dashboard/overview',
      '/auth#section',
      // encoded spelling of the auth area decodes into it
      '/%61uth/sign-in'
    ]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('rejects dot-segment spellings that normalize into the auth area (or anywhere)', () => {
    for (const raw of [
      // URL parsing collapses these to /auth/sign-in downstream
      '/./auth/sign-in',
      '/dashboard/../auth/sign-in',
      // encoded dots: single layer decodes to a '.' segment…
      '/%2e/auth/sign-in',
      '/%2E/auth/sign-in',
      // …double layer needs two decode steps to expose it
      '/%252e/auth/sign-in',
      // dot segments anywhere else are rejected too (no app route uses them)
      '/dashboard/./transactions',
      '/../dashboard/overview',
      '/dashboard/..',
      '/.'
    ]) {
      expect(resolvePostSignInRedirect(raw)).toBe(DEFAULT_POST_SIGN_IN_REDIRECT);
    }
  });

  it('still accepts encoded spaces and lookalike non-auth paths verbatim', () => {
    expect(resolvePostSignInRedirect('/dashboard/my%20report')).toBe('/dashboard/my%20report');
    expect(resolvePostSignInRedirect('/dashboard/search?q=hello%20world')).toBe(
      '/dashboard/search?q=hello%20world'
    );
    expect(resolvePostSignInRedirect('/authentication')).toBe('/authentication');
    // A dot INSIDE a segment name is not a dot-segment
    expect(resolvePostSignInRedirect('/dashboard/my.report')).toBe('/dashboard/my.report');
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
