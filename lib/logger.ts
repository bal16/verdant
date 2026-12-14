type Level = "debug" | "info" | "warn" | "error";
type LogContext = Record<string, unknown> & { err?: unknown; cause?: unknown };

const ORDER: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

function getLevel(): Level {
  try {
    // @ts-ignore - process may be undefined in Hermes release
    const raw =
      typeof process !== "undefined"
        ? (process as unknown as { env?: Record<string, string> })?.env?.EXPO_PUBLIC_LOG_LEVEL
        : undefined;
    const env = (raw as Level | undefined)?.toLowerCase() as Level | undefined;
    if (env && ORDER[env] !== undefined) return env;
  } catch {}
  // development: debug, preview/production via eas.json env, fallback __DEV__?debug:warn
  return (__DEV__ ? "debug" : "warn") as Level;
}

function shouldLog(level: Level): boolean {
  return ORDER[level] >= ORDER[getLevel()];
}

function formatArgs(level: Level, scope: string, msg: string, ctx?: LogContext): unknown[] {
  const prefix = `[${scope}]`;
  if (ctx?.err) {
    const { err, ...rest } = ctx;
    const hasRest = Object.keys(rest).length > 0;
    return hasRest ? [prefix, msg, { err, ...rest }] : [prefix, msg, err];
  }
  if (ctx && Object.keys(ctx).length > 0) return [prefix, msg, ctx];
  return [prefix, msg];
}

export const createLogger = (scope: string) => {
  return {
    debug: (msg: string, ctx?: LogContext) => {
      if (!shouldLog("debug")) return;
      // debug only in dev/preview info, stripped in production via babel
      console.debug(...formatArgs("debug", scope, msg, ctx));
    },
    info: (msg: string, ctx?: LogContext) => {
      if (!shouldLog("info")) return;
      console.log(...formatArgs("info", scope, msg, ctx));
    },
    warn: (msg: string, ctx?: LogContext) => {
      if (!shouldLog("warn")) return;
      console.warn(...formatArgs("warn", scope, msg, ctx));
    },
    error: (msg: string, ctx?: LogContext) => {
      if (!shouldLog("error")) return;
      console.error(...formatArgs("error", scope, msg, ctx));
    },
  };
};

// Default app logger
export const logger = createLogger("App");
