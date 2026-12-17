/**
 * Pure validation for the runtime cloud server origin.
 *
 * The server URL is a device-level setting entered by the user, so it
 * must be validated before anything is saved: a bare origin only (no
 * path, query, fragment or credentials) over https, with plain http
 * allowed solely for local development hosts. Kept free of React
 * Native/Expo imports so a plain bun script can exercise every branch
 * without a device or emulator.
 */
export type ServerUrlParseResult =
  | { ok: true; origin: string }
  | { ok: false; reason: "empty" | "invalid" | "not-https" | "has-path" };

/** Dev-only hosts reachable over plain http (Android emulator uses 10.0.2.2). */
const INSECURE_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

/**
 * Parses and validates a user-entered server URL.
 *
 * - `empty`: nothing but whitespace.
 * - `invalid`: not a URL, or not http(s) (credentials are reported as
 *   `has-path`; the UI message covers both).
 * - `has-path`: anything beyond a bare origin (path, query, fragment,
 *   username/password) is rejected rather than silently stripped.
 * - `not-https`: plain http outside the allow-listed local dev hosts
 *   (or when the caller did not opt in, e.g. a production build).
 *
 * The returned origin is URL-normalized (lowercase scheme/host, port
 * kept, no trailing slash).
 */
export const parseServerUrl = (
  raw: string,
  opts?: { allowInsecureLocal?: boolean },
): ServerUrlParseResult => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty" };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname) {
    return { ok: false, reason: "invalid" };
  }
  // Credentials are never part of a server origin; group them with
  // the other "more than an origin" rejections.
  if (url.username || url.password) {
    return { ok: false, reason: "has-path" };
  }
  // A bare trailing "?" or "#" normalizes to an empty search/hash, so
  // test the raw input too: an origin must not carry either delimiter.
  if (url.pathname !== "/" || url.search || url.hash || /[?#]/.test(trimmed)) {
    return { ok: false, reason: "has-path" };
  }
  if (url.protocol === "http:") {
    const allowedLocal =
      opts?.allowInsecureLocal === true && INSECURE_LOCAL_HOSTS.has(url.hostname);
    if (!allowedLocal) {
      return { ok: false, reason: "not-https" };
    }
  }

  return { ok: true, origin: url.origin };
};
