/**
 * Avatar initials for the sidebar account card. Two letters from the
 * display name when available (first letters of the first two words);
 * otherwise the first alphanumeric character of the email local part.
 * Returns null when neither source yields anything, so callers can
 * fall back to a generic person icon. Pure and locale-independent.
 */
export const getUserInitials = (
  name: string | null | undefined,
  email: string | null | undefined
): string | null => {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].charAt(0).toUpperCase();
  }
  const localPart = (email ?? '').split('@')[0] ?? '';
  const alnum = localPart.match(/[a-z0-9]/i)?.[0];
  return alnum ? alnum.toUpperCase() : null;
};
