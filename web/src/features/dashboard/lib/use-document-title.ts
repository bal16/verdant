import * as React from 'react';

// Localized tab title for dashboard pages. The route `head()` title
// is the static SSR fallback (the tree's head options cannot read
// the locale cookie), so the page updates document.title from its
// locale copy after mount — no hydration mismatch, only the tab
// label changes in the selected locale.
export function useDocumentTitle(title: string): void {
  React.useEffect(() => {
    document.title = title;
  }, [title]);
}
