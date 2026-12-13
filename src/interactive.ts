import type { ExportRoute, RouteResult } from "./export-job.js";
import { ExaError } from "./contracts.js";

type Session =
  | { type: "connected"; account: string }
  | Extract<RouteResult, { type: "owner" } | { type: "retry" }>
  | { type: "denied" };

/** The trusted host identifies the view and account. A 200 alone cannot
 * distinguish collection data from a sign-in or verification screen. */
export function browserStatus({
  status,
  view,
  account,
  retryAfter,
}: {
  status: number;
  view: "collection" | "verification" | "signed-out" | "denied" | "unknown";
  account?: string;
  retryAfter?: string | null;
}): Session {
  if (status === 403 || view === "denied") return { type: "denied" };
  if (status === 401) return { type: "owner", action: "sign-in" };
  if (status === 429 || status === 503) {
    const value = retryAfter?.trim();
    if (!value) return { type: "retry" };
    const afterMs = /^\d+$/.test(value)
      ? Number(value) * 1000
      : Math.max(0, Date.parse(value) - Date.now());
    if (Number.isNaN(afterMs)) return { type: "retry" };
    if (!Number.isSafeInteger(afterMs)) throw new ExaError("invalid-delay");
    return { type: "retry", afterMs };
  }
  if (Number.isInteger(status) && status >= 200 && status < 300) {
    if (view === "verification")
      return { type: "owner", action: "verify-browser" };
    if (view === "signed-out") return { type: "owner", action: "sign-in" };
    if (view === "collection" && typeof account === "string" && account.trim())
      return { type: "connected", account };
  }
  throw new ExaError("invalid-page");
}

/** The host supplies a dedicated browser or a paired, owner-controlled device.
 * The reader is a preapproved operation for one collection, never a command sent
 * by an LLM. Sign-in screens stay entirely inside the owner session. */
export interface InteractiveSession {
  kind: "browser" | "device";
  status(signal: AbortSignal): Promise<Session>;
  readPage(
    cursor: string | null,
    signal: AbortSignal,
  ): Promise<Omit<Extract<RouteResult, { type: "page" }>, "type" | "account">>;
  release(): void;
}

export function interactiveRoute(session: InteractiveSession): ExportRoute {
  async function observe(signal: AbortSignal) {
    signal.throwIfAborted();
    try {
      const status = await session.status(signal);
      // A malformed JS adapter must never inject a page via status() or
      // initiate an unapproved fallback without the verified read.
      switch (status.type) {
        case "connected":
        case "owner":
        case "retry":
        case "denied":
          return status;
        default:
          throw new ExaError("invalid-page");
      }
    } catch {
      throw new ExaError("invalid-page");
    }
  }
  return {
    kind: session.kind,
    async read({ cursor, signal, verifyAccount }) {
      const before = await observe(signal);
      if (before.type !== "connected") return before;
      signal.throwIfAborted();
      verifyAccount(before.account);
      let page;
      try {
        page = await session.readPage(cursor, signal);
      } catch {
        // Navigation to a challenge can interrupt a read. Recheck the
        // session before classifying the failure. Discard provider details.
      }
      const after = await observe(signal);
      signal.throwIfAborted();
      if (after.type !== "connected") return after;
      verifyAccount(after.account);
      if (!page) throw new ExaError("invalid-page");
      return { ...page, type: "page", account: after.account };
    },
    close() {
      return session.release();
    },
  };
}
