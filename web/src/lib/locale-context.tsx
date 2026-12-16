import * as React from 'react';

import { getWebCopy, LOCALE_COOKIE_NAME, type WebCopy, type WebLocale } from './i18n';

// Locale resolved server-side in the root loader from the
// `spendsense_locale` cookie and provided here only for rendering;
// the cookie itself stays the single source of truth across SSR.
interface LocaleContextValue {
  locale: WebLocale;
  copy: WebCopy;
}

const LocaleContext = React.createContext<LocaleContextValue>({
  locale: 'en',
  copy: getWebCopy('en')
});

export function LocaleProvider({
  locale,
  children
}: {
  locale: WebLocale;
  children: React.ReactNode;
}) {
  const value = React.useMemo<LocaleContextValue>(
    () => ({ locale, copy: getWebCopy(locale) }),
    [locale]
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocaleCopy(): LocaleContextValue {
  return React.useContext(LocaleContext);
}

// Client half of the locale cookie (mirrors the active-theme cookie
// writer): set the cookie, then reload so the root loader re-reads
// it on the server and every string re-renders in the new locale.
export function setLocaleCookie(locale: WebLocale): void {
  if (typeof window === 'undefined') {
    return;
  }
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=31536000; SameSite=Lax; ${window.location.protocol === 'https:' ? 'Secure;' : ''}`;
  window.location.reload();
}
