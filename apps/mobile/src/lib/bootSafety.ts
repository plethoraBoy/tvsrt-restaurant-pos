/**
 * Boot-time guards for failures that happen outside React's render tree.
 * Errors are reported loudly, never swallowed, so a release APK cannot appear
 * to "just close" without a diagnostic trail.
 */

type RejectionEvent = {
  reason?: unknown;
  promise?: Promise<unknown>;
};

type GlobalWithRejectionHooks = typeof globalThis & {
  addEventListener?: (type: "unhandledrejection", listener: (event: RejectionEvent) => void) => void;
  removeEventListener?: (type: "unhandledrejection", listener: (event: RejectionEvent) => void) => void;
  onunhandledrejection?: ((event: RejectionEvent) => void) | null;
};

export function describeFailure(scope: string, reason: unknown): string {
  if (reason instanceof Error) return `${scope}: ${reason.message}`;
  if (typeof reason === "string") return `${scope}: ${reason}`;
  try {
    return `${scope}: ${JSON.stringify(reason)}`;
  } catch {
    return `${scope}: ${String(reason)}`;
  }
}

export function reportBootFailure(scope: string, reason: unknown): void {
  console.error("Skyview POS boot failure", describeFailure(scope, reason), reason);
}

/** Report (but do not hide) promise rejections that escape component code. */
export function installUnhandledRejectionReporter(
  report: (scope: string, reason: unknown) => void = reportBootFailure,
): () => void {
  const target = globalThis as GlobalWithRejectionHooks;
  const listener = (event: RejectionEvent): void => {
    report("unhandled promise rejection", event.reason ?? event.promise);
  };

  if (typeof target.addEventListener === "function" && typeof target.removeEventListener === "function") {
    target.addEventListener("unhandledrejection", listener);
    return () => target.removeEventListener?.("unhandledrejection", listener);
  }

  const previous = target.onunhandledrejection ?? null;
  target.onunhandledrejection = (event: RejectionEvent): void => {
    listener(event);
    previous?.(event);
  };
  return () => {
    target.onunhandledrejection = previous;
  };
}
