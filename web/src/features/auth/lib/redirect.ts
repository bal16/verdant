// WHY this exists: the `redirect` search param round-trips through the
// dashboard guard and becomes the Google sign-in `callbackURL`. Without
// same-origin validation it is an open-redirect vector (`//evil.example`,
// `https://evil.example`, backslash or encoded-separator tricks that
// browsers/routers normalize into a cross-origin URL). Two review minors
// hardened it further: multi-layer percent-encoding (`/%252fevil.example`
// decodes downstream, layer by layer, into `//evil.example`) is now
// rejected at every decode layer, and targets inside the auth area itself
// are rejected so a signed-in bounce can never dead-loop on the sign-in
// page (`/auth/sign-in?redirect=/auth/sign-in`).

export const DEFAULT_POST_SIGN_IN_REDIRECT = '/dashboard/overview';

// Repeated decoding stops after this many changing layers; a value still
// changing at the bound is rejected outright (over-rejecting exotic
// encodings to the safe default is acceptable — app routes are simple).
const MAX_DECODE_ITERATIONS = 5;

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

// Decoded layers: C0/DEL controls (incl. tab/newline produced by %09/%0a)
// stay forbidden, but a space produced by %20 is legitimate path data.
const hasDecodedControl = (value: string): boolean => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
};

// Separator checks applied at every decode layer: protocol-relative
// starts, backslashes (browsers normalize them to `/` for special
// schemes), and still-encoded separators (`%2f`/`%5c` at THIS layer decode
// downstream into a separator).
const hasForbiddenSeparator = (layer: string): boolean => {
  const lower = layer.toLowerCase();
  return (
    layer.startsWith('//') || layer.includes('\\') || lower.includes('%2f') || lower.includes('%5c')
  );
};

// Targets inside the auth area would bounce a signed-in user straight
// back to the sign-in page forever; the query/fragment forms are unwrapped
// by the caller (only the path portion is checked).
const isAuthAreaPath = (path: string): boolean => path === '/auth' || path.startsWith('/auth/');

// Dot segments (`/./`, `/../`) are collapsed by URL parsing downstream
// (browsers, routers, better-auth's callbackURL handling), so a string
// check for the auth area alone misses `/./auth/sign-in` or
// `/dashboard/../auth/sign-in` — both normalize to `/auth/sign-in` and
// would re-enter the auth layout bounce. Rejecting any whole `.`/`..`
// segment at every decode layer closes the class; no app route uses dot
// segments, so over-rejecting them to the default is acceptable. A dot
// inside a segment name (`/dashboard/my.report`) is not a dot-segment.
const hasDotSegment = (path: string): boolean =>
  path.split('/').some((segment) => segment === '.' || segment === '..');

export const resolvePostSignInRedirect = (raw: unknown): string => {
  if (typeof raw !== 'string' || raw.length === 0) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  // Single leading slash only: rejects absolute URLs, scheme-relative
  // `//host` values, and relative paths.
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  if (raw.includes('\\') || hasControlOrSpace(raw)) {
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }

  // Decode-check the path portion only (before `?`/`#`); query and
  // fragment ride along verbatim once the path itself is safe.
  let pathEnd = raw.length;
  for (const marker of ['?', '#']) {
    const index = raw.indexOf(marker);
    if (index !== -1) {
      pathEnd = Math.min(pathEnd, index);
    }
  }
  let layer = raw.slice(0, pathEnd);

  let stable = false;
  for (let iteration = 0; iteration < MAX_DECODE_ITERATIONS; iteration++) {
    if (
      hasForbiddenSeparator(layer) ||
      hasDecodedControl(layer) ||
      isAuthAreaPath(layer) ||
      hasDotSegment(layer)
    ) {
      return DEFAULT_POST_SIGN_IN_REDIRECT;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(layer);
    } catch {
      // Malformed percent-encoding (lone `%`, bad hex, broken UTF-8).
      return DEFAULT_POST_SIGN_IN_REDIRECT;
    }
    if (decoded === layer) {
      stable = true;
      break;
    }
    layer = decoded;
  }
  if (!stable) {
    // Still changing after the bounded iterations: deeper encoding than
    // we are willing to unwind — reject rather than guess.
    return DEFAULT_POST_SIGN_IN_REDIRECT;
  }
  return raw;
};
