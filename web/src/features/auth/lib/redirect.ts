// WHY this exists: the `redirect` search param round-trips through the
// dashboard guard and becomes the Google sign-in `callbackURL`. Without
// same-origin validation it is an open-redirect vector (`//evil.example`,
// `https://evil.example`, backslash or encoded-separator tricks that
// browsers/routers normalize into a cross-origin URL).

export const DEFAULT_POST_SIGN_IN_REDIRECT = '/dashboard/overview';

// Raw whitespace and C0/DEL control characters never appear in a legitimate
// internal path (spaces belong in %20 form), so their presence means the
// value is crafted rather than produced by the dashboard guard.
const hasControlOrSpace = (value: string): boolean => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
};

export const resolvePostSignInRedirect = (raw: unknown): string => {
  if (typeof raw !== 'string' || raw.length === 0) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  // Single leading slash only: rejects absolute URLs, scheme-relative
  // `//host` values, and relative paths.
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  const lower = raw.toLowerCase();
  // Backslashes anywhere (browsers normalize them to `/` for special
  // schemes) and percent-encoded separators (decoding downstream could
  // turn `/%2fevil.example` into a protocol-relative URL).
  if (raw.includes('\\') || lower.includes('%2f') || lower.includes('%5c')) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  if (hasControlOrSpace(raw)) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  return raw;
};
