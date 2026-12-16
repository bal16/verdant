/**
 * The only module allowed to call `console.*` (repo convention). Server and
 * client code log through here so call sites stay free of raw console calls.
 */
export function createLogger(scope: string) {
  return {
    error: (message: string, detail?: unknown) => {
      console.error(`[${scope}] ${message}`, detail ?? '');
    },
    warn: (message: string, detail?: unknown) => {
      console.warn(`[${scope}] ${message}`, detail ?? '');
    }
  };
}
