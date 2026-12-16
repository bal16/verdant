import * as React from 'react';

import { getBrowserTimeZone } from '@/lib/format';

const subscribe = () => () => {};
const getServerSnapshot = () => null;

// The browser IANA zone (spec decision #15: every date bucket uses
// the zone the browser reports). `useSyncExternalStore` with a null
// server snapshot: SSR renders the skeleton (there is no trustworthy
// client zone during SSR), hydration then re-reads the real client
// zone and pages query with it instead of bucketing server-side.
// (A useState initializer would keep the server-rendered null
// through hydration and never fire the query.)
export function useBrowserTimeZone(): string | null {
  return React.useSyncExternalStore(subscribe, getBrowserTimeZone, getServerSnapshot);
}
