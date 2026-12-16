// Minimal web dictionary for the auth strings in this slice (spec §11: a
// small en/id dictionary for web copy; no general i18n system yet). Later
// dashboard pages add their keys here instead of hardcoding copy.
//
// WHY `en` is the active copy: this file is rendered during SSR, so picking
// a locale from `navigator` would flash/hydrate-mismatch. `id` ships
// alongside now; locale selection is wired up with the dashboard pages.

export type WebLocale = 'en' | 'id';

export interface AuthCopy {
  signInTitle: string;
  signInSubtitle: string;
  signInWithGoogle: string;
  signInSigningIn: string;
  signInNotInvited: string;
  signInFailed: string;
  signOut: string;
}

const en: AuthCopy = {
  signInTitle: 'Sign in to SpendSense',
  signInSubtitle: 'Continue with Google to access your cloud dashboard.',
  signInWithGoogle: 'Continue with Google',
  signInSigningIn: 'Redirecting to Google…',
  signInNotInvited: 'This email is not invited yet. Ask an admin for an invite to continue.',
  signInFailed: 'Sign-in failed. Please try again.',
  signOut: 'Sign out'
};

const id: AuthCopy = {
  signInTitle: 'Masuk ke SpendSense',
  signInSubtitle: 'Lanjutkan dengan Google untuk membuka dashboard cloud Anda.',
  signInWithGoogle: 'Lanjutkan dengan Google',
  signInSigningIn: 'Mengalihkan ke Google…',
  signInNotInvited: 'Email ini belum diundang. Minta undangan dari admin untuk melanjutkan.',
  signInFailed: 'Gagal masuk. Silakan coba lagi.',
  signOut: 'Keluar'
};

export const authCopyByLocale: Record<WebLocale, AuthCopy> = { en, id };

export const authCopy: AuthCopy = en;
