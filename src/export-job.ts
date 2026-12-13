import timers from "node:timers/promises";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  capture,
  inspect,
  sealArchive,
  type Archive,
  type Checkpoint,
} from "./archive.js";
import {
  ensure,
  ExaError,
  fingerprint,
  count,
  recipeSchema,
  sourceName,
  validate,
  type Recipe,
  type Format,
} from "./contracts.js";
import type { Sandbox } from "./sandbox.js";

export interface Owner {
  tenant: string;
  user: string;
}
export function ownerKey(owner: Owner) {
  ensure(
    [owner?.tenant, owner?.user].every(
      (s) => typeof s === "string" && s.trim(),
    ),
    "invalid-owner",
  );
  return fingerprint([owner.tenant, owner.user]);
}

const order = ["archive", "api", "browser", "device"] as const;
type Method = (typeof order)[number];
const prompts = {
  "verify-browser":
    "Complete verification in the provider’s open browser. Return here to resume the saved page.",
  "sign-in":
    "Sign in with the provider in the host app. Complete any verification there.",
  mfa: "Approve the provider’s verification request on your own device.",
  "unlock-device": "Unlock your phone and open the requested app.",
  "share-file":
    "Use the app’s share or export action, then choose the saved file.",
} as const;
type Action = keyof typeof prompts;
export type RouteResult =
  | {
      type: "page";
      account: string;
      format: Format;
      body: string;
      next: string | null;
      total?: number;
    }
  | { type: "owner"; action: Action }
  | { type: "retry"; afterMs?: number }
  | { type: "unavailable" | "denied" | "expired-cursor" };
export interface ExportRoute {
  kind: Method;
  read(context: {
    cursor: string | null;
    signal: AbortSignal;
    verifyAccount: (account: string) => void;
  }): Promise<RouteResult>;
  close?(): void;
}

export interface Recovery {
  /** Unique within the tenant. Never reuse for a new job. */
  jobId: string;
  key: Uint8Array;
  saved?: string;
  save: (sealed: string) => Promise<void>;
}

export interface ExportOptions {
  owner: Owner;
  source: string;
  account?: string;
  routes: ExportRoute[];
  recipe?: Recipe;
  expected?: number;
  sandbox?: Sandbox;
  recovery?: Recovery;
}

type Phase =
  | "ready"
  | "reading"
  | "needs-owner"
  | "waiting"
  | "review"
  | "partial"
  | "blocked"
  | "cancelled";
export type ExportStatus = {
  phase: Phase;
  method: Method;
  pages: number;
  action?: Action;
  instruction?: string;
  retryAt?: number;
  reason?: string;
  records?: number;
  coverage?: string;
  issues?: Record<string, number>;
};
type Closed = { closed: true };
type Progress = {
  index: number;
  accountHash?: string;
  total?: number;
  checkpoint?: Checkpoint;
  restarted: boolean;
  attempts: number;
  // A checkpoint binds the original capture count, even if a page
  // later supplies an independent total.
  captureExpected?: number | null;
  ownerAction?: Action;
  browserAction?: Action; // read older browser-only checkpoints
  retryAt?: number;
};

// Keep credentials in the connector. The host persists only an authenticated,
// encrypted page checkpoint. The job ID and immutable plan are associated data.
function recoveryStore(recovery: Recovery, binding: string) {
  ensure(
    recovery.key.byteLength === 32 && recovery.jobId?.trim(),
    "invalid-recovery",
  );
  const key = Buffer.from(recovery.key);
  const aad = Buffer.from(fingerprint([binding, recovery.jobId]));
  // Freeze each snapshot before enqueueing it. A cancellation can arrive
  // during an earlier save. The terminal marker must always be written last.
  let writes = Promise.resolve();
  return {
    load(): Progress | undefined {
      if (recovery.saved === undefined) return;
      let state: Progress | Closed;
      try {
        const bytes = Buffer.from(recovery.saved, "base64url");
        const cipher = createDecipheriv(
          "aes-256-gcm",
          key,
          bytes.subarray(0, 12),
        );
        cipher.setAAD(aad);
        cipher.setAuthTag(bytes.subarray(12, 28));
        state = JSON.parse(
          Buffer.concat([
            cipher.update(bytes.subarray(28)),
            cipher.final(),
          ]).toString(),
        );
      } catch {
        throw new ExaError("checkpoint-mismatch");
      }
      ensure(!("closed" in state), "job-closed");
      return state;
    },
    async save(progress: Progress | Closed) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(aad);
      const bytes = Buffer.concat([
        cipher.update(JSON.stringify(progress)),
        cipher.final(),
      ]);
      const sealed = Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString(
        "base64url",
      );
      const pending = writes.then(() => recovery.save(sealed));
      // Let closure proceed after an earlier failure. Its caller still
      // observes the original rejection.
      writes = pending.catch(() => {});
      await pending;
    },
  };
}

export function createExport(options: ExportOptions) {
  const owner = ownerKey(options.owner);
  const sandbox = options.sandbox;
  const source = validate(sourceName, options.source, "invalid-source");
  const recipe = validate(recipeSchema, options.recipe ?? {}, "invalid-recipe");
  const expected =
    options.expected === undefined
      ? undefined
      : validate(count, options.expected, "invalid-count");
  const routes = options.routes
    .map((route) => ({
      kind: route.kind,
      read: route.read.bind(route),
      close: route.close?.bind(route),
    }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const kinds = routes.map((r) => r.kind);
  ensure(
    kinds.length &&
      kinds.every((k) => order.includes(k)) &&
      new Set(kinds).size === kinds.length,
    "invalid-routes",
  );
  const accountHash =
    options.account === undefined ? undefined : fingerprint(options.account);
  const recovery =
    options.recovery &&
    recoveryStore(
      options.recovery,
      fingerprint({
        v: 1,
        owner,
        source,
        recipe,
        expected,
        kinds,
        accountHash,
      }),
    );
  const progress: Progress = recovery?.load() ?? {
    index: 0,
    restarted: false,
    accountHash,
    attempts: 0,
  };
  const controller = new AbortController();
  const current = () => routes[progress.index]!;
  let status: ExportStatus = {
    phase: progress.retryAt ? "waiting" : "ready",
    method: current().kind,
    pages: progress.checkpoint?.pages.length ?? 0,
    retryAt: progress.retryAt,
  };
  let archive: Archive | undefined;
  const report = () => structuredClone(status);
  const checkOwner = (actor: Owner) =>
    ensure(ownerKey(actor) === owner, "wrong-owner");
  function update(phase: Phase, details: Partial<ExportStatus> = {}) {
    status = {
      phase,
      method: current().kind,
      pages: progress.checkpoint?.pages.length ?? 0,
      ...details,
    };
  }
  const action = progress.ownerAction ?? progress.browserAction;
  if (action) {
    update("needs-owner", { action, instruction: prompts[action] });
  }
  const closed = Promise.withResolvers<void>();
  async function whenClosed() {
    await closed.promise;
    return report();
  }
  async function finish(phase: Phase, details: Partial<ExportStatus> = {}) {
    const pages = status.pages;
    if (phase === "cancelled") update("cancelled");
    controller.abort();
    delete progress.checkpoint;
    for (const route of routes) {
      try {
        void Promise.resolve(route.close?.()).catch(() => {});
      } catch {
        /* Never relay a provider exception. */
      }
    }
    // Withhold the result until the final save succeeds. Cancellation
    // during the save takes precedence over a successful export.
    try {
      if (recovery) await recovery.save({ closed: true });
      if (status.phase !== "cancelled") update(phase, { pages, ...details });
    } catch {
      archive = undefined;
      update("blocked", { pages, reason: "recovery-failed" });
    } finally {
      closed.resolve();
    }
    return report();
  }
  const persist = async () => {
    controller.signal.throwIfAborted();
    try {
      await recovery?.save(progress);
    } catch {
      throw new ExaError("recovery-failed");
    }
    controller.signal.throwIfAborted();
  };

  async function execute(): Promise<ExportStatus> {
    update("reading");
    try {
      for (;;) {
        const route = current();
        let interruption: Exclude<RouteResult, { type: "page" }> | undefined;
        // An adapter may catch and translate a failed identity check into a
        // fallback or retry. Never accept its result once identity failed.
        let accountRejected = false;
        function verifyAccount(account: string) {
          const verified =
            typeof account === "string" && account.trim()
              ? fingerprint(account)
              : undefined;
          if (
            !verified ||
            (progress.accountHash && progress.accountHash !== verified)
          ) {
            accountRejected = true;
            throw new ExaError("scope-changed");
          }
          progress.accountHash = verified;
          return verified;
        }
        async function read(cursor: string | null) {
          controller.signal.throwIfAborted();
          const result = await route.read({
            cursor,
            signal: controller.signal,
            verifyAccount,
          });
          controller.signal.throwIfAborted();
          ensure(!accountRejected, "scope-changed");
          if (result.type !== "page") {
            interruption = result;
            throw new ExaError("interrupted");
          }
          const verified = verifyAccount(result.account);
          if (result.total !== undefined) {
            const total = validate(count, result.total, "invalid-count");
            ensure(
              (progress.total === undefined || total === progress.total) &&
                (expected === undefined || total === expected),
              "total-changed",
            );
            progress.total = total;
          }
          return {
            scope: "exa-" + fingerprint([owner, source, verified]),
            format: result.format,
            body: result.body,
            next: result.next,
          };
        }
        try {
          const first = await read(progress.checkpoint?.cursor ?? null);
          let pending = true;
          let pageFailure: unknown;
          const captureExpected =
            progress.captureExpected === undefined
              ? (expected ?? progress.total)
              : (progress.captureExpected ?? undefined);
          let captured = await capture({
            source: first.scope,
            recipe,
            expected: captureExpected,
            sandbox,
            resume: progress.checkpoint,
            read: async (cursor) => {
              if (pending) {
                pending = false;
                return first;
              }
              try {
                return await read(cursor);
              } catch (error) {
                pageFailure = error;
                throw error;
              }
            },
            checkpoint: async (checkpoint) => {
              controller.signal.throwIfAborted();
              progress.checkpoint = checkpoint;
              progress.captureExpected = captureExpected ?? null;
              progress.attempts = 0;
              update("reading");
              await persist();
            },
          }).catch((error) => {
            throw pageFailure ?? error;
          });
          controller.signal.throwIfAborted();
          if (captured.expected === null && progress.total !== undefined) {
            const { sha256: _, ...content } = captured;
            captured = sealArchive({ ...content, expected: progress.total });
          }
          const { summary } = inspect(captured);
          archive = captured;
          return finish(summary.coverage === "partial" ? "partial" : "review", {
            pages: summary.pages,
            records: summary.records,
            coverage: summary.coverage,
            issues: summary.issues,
          });
        } catch (error) {
          controller.signal.throwIfAborted();
          if (!interruption) throw error;
          switch (interruption.type) {
            case "owner": {
              const action = interruption.action;
              ensure(
                typeof action === "string" && Object.hasOwn(prompts, action),
                "invalid-handoff",
              );
              // Preserve the verified account even before page one. Restored
              // jobs must still wait for the authenticated owner's callback.
              if (recovery) {
                progress.ownerAction = action;
                await persist();
              }
              update("needs-owner", { action, instruction: prompts[action] });
              return report();
            }
            case "unavailable":
              if (
                progress.checkpoint ||
                progress.restarted ||
                progress.index + 1 === routes.length
              )
                return finish("blocked", { reason: "unavailable" });
              progress.index++;
              progress.attempts = 0;
              await persist();
              update("reading");
              continue;
            case "denied":
              return finish("blocked", { reason: "denied" });
            case "expired-cursor":
              if (!progress.checkpoint || progress.restarted)
                return finish("blocked", { reason: "expired-cursor" });
              delete progress.checkpoint;
              delete progress.captureExpected;
              progress.attempts = 0;
              progress.restarted = true;
              await persist();
              update("reading");
              continue;
            case "retry": {
              if (++progress.attempts > 4)
                return finish("blocked", { reason: "retry-limit" });
              const delay = interruption.afterMs ?? 0;
              ensure(
                Number.isSafeInteger(delay) &&
                  delay >= 0 &&
                  Number.isSafeInteger(Date.now() + delay),
                "invalid-delay",
              );
              progress.retryAt =
                Date.now() +
                Math.max(delay, 1000 * 2 ** (progress.attempts - 1));
              await persist();
              update("waiting", { retryAt: progress.retryAt });
              return report();
            }
            default:
              throw new ExaError("invalid-result");
          }
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return whenClosed();
      const safe = [
        "scope-changed",
        "recovery-failed",
        "total-changed",
        "invalid-count",
        "invalid-id",
        "invalid-page",
        "empty-page",
        "cursor-cycle",
        "page-limit",
        "row-limit",
        "capture-limit",
        "sandbox-unavailable",
        "sandbox-limit",
        "field-collision",
      ];
      return finish("blocked", {
        reason:
          error instanceof ExaError && safe.includes(error.code)
            ? error.code
            : "source-failed",
      });
    }
  }
  function advance() {
    if (controller.signal.aborted) return whenClosed();
    if (status.phase === "waiting" && Date.now() >= progress.retryAt!) {
      delete progress.retryAt;
      return execute();
    }
    return status.phase === "ready" ? execute() : Promise.resolve(report());
  }
  return {
    agent: Object.freeze({ advance, status: report }),
    /** In-process scheduler for short jobs. A durable queue can instead drive
     * agent.advance() using retryAt. Both stop at any owner action. */
    async run() {
      let result = await advance();
      while (result.phase === "waiting") {
        const ms = Math.min(2147483647, result.retryAt! - Date.now());
        if (ms > 0) {
          try {
            await timers.setTimeout(ms, undefined, {
              signal: controller.signal,
            });
          } catch (error) {
            if (controller.signal.aborted) return whenClosed();
            throw error;
          }
        }
        result = await advance();
      }
      return result;
    },
    resume(actor: Owner) {
      checkOwner(actor);
      ensure(status.phase === "needs-owner", "not-awaiting-owner");
      delete progress.ownerAction;
      delete progress.browserAction;
      return execute();
    },
    /** Cancellation takes effect immediately. Await whenClosed() before
     * shutting down a recovery worker or reporting durable cancellation. */
    cancel(actor: Owner) {
      checkOwner(actor);
      archive = undefined;
      if (!controller.signal.aborted) void finish("cancelled");
      else if (status.reason !== "recovery-failed") update("cancelled");
      return report();
    },
    whenClosed,
    archive(actor: Owner) {
      checkOwner(actor);
      ensure(
        archive && (status.phase === "review" || status.phase === "partial"),
        "archive-unavailable",
      );
      return structuredClone(archive);
    },
  };
}
export type ExportAgent = ReturnType<typeof createExport>["agent"];
