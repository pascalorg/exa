import test from "node:test";
import assert from "node:assert/strict";
import { browserStatus, createExport, interactiveRoute } from "@pascal-app/exa-tools";

const owner = { tenant: "team", user: "owner" };
const account = "verified-account";

test("only a verified collection is readable, even on HTTP 200", () => {
  assert.deepEqual(
    browserStatus({ status: 200, view: "collection", account }),
    { type: "connected", account },
  );
  for (const input of [
    { status: 200, view: "unknown", account },
    { status: 200, view: "collection", account: " " },
    { status: 302, view: "collection", account },
  ]) {
    assert.throws(() => browserStatus(input), { code: "invalid-page" });
  }
  for (const input of [
    { status: 200, view: "signed-out" },
    { status: 401, view: "collection", account },
  ]) {
    assert.deepEqual(browserStatus(input), {
      type: "owner",
      action: "sign-in",
    });
  }
});

test("rate limits honor both Retry-After forms", (t) => {
  const now = Date.UTC(2026, 3, 8);
  t.mock.timers.enable({ apis: ["Date"], now });
  for (const [status, retryAfter] of [
    [429, " 15 "],
    [503, new Date(now + 15000).toUTCString()],
  ]) {
    assert.deepEqual(browserStatus({ status, view: "unknown", retryAfter }), {
      type: "retry",
      afterMs: 15000,
    });
  }
  assert.deepEqual(
    browserStatus({ status: 503, view: "unknown", retryAfter: "bad date" }),
    { type: "retry" },
  );
});

for (const failed of [true, false]) {
  test(
    "verification resumes the saved cursor after " +
      (failed ? "a failed read" : "a stale snapshot"),
    async () => {
      let view = "collection";
      const calls = [],
        parsed = [];
      const route = interactiveRoute({
        kind: "browser",
        release() {},
        async status() {
          return browserStatus({ status: 200, view, account });
        },
        async readPage(cursor) {
          calls.push(cursor);
          if (calls.length === 2) {
            view = "verification";
            if (failed) throw new Error("private-diagnostic");
            return { format: "json", body: "private-interstitial", next: null };
          }
          return {
            format: "json",
            body: JSON.stringify([{ id: cursor ? 2 : 1 }]),
            next: cursor ? null : "page-2",
          };
        },
      });
      const job = createExport({
        owner,
        source: "people",
        expected: 2,
        routes: [route],
        sandbox: {
          async parse(_, body) {
            parsed.push(body);
            return JSON.parse(body);
          },
        },
      });
      const paused = await job.agent.advance();
      assert.equal(paused.phase, "needs-owner");
      assert.equal(paused.action, "verify-browser");
      assert.equal(paused.pages, 1);
      assert.doesNotMatch(JSON.stringify(paused), /private-|page-2/);
      assert.equal(parsed.length, 1);
      view = "collection";
      assert.deepEqual(await job.agent.advance(), paused);
      assert.deepEqual(calls, [null, "page-2"]);
      const done = await job.resume(owner);
      assert.equal(done.phase, "review");
      assert.equal(done.records, 2);
      assert.deepEqual(calls, [null, "page-2", "page-2"]);
      assert.equal(parsed.length, 2);
    },
  );
}

test("denied browser access never tries a heavier route", async () => {
  for (const input of [
    { status: 403, view: "verification" },
    { status: 200, view: "denied" },
  ]) {
    let reads = 0;
    const browser = interactiveRoute({
      kind: "browser",
      async status() {
        return browserStatus(input);
      },
      async readPage() {
        reads++;
      },
      release() {},
    });
    const job = createExport({
      owner,
      source: "people",
      routes: [
        browser,
        {
          kind: "device",
          async read() {
            reads++;
          },
        },
      ],
    });
    assert.equal((await job.agent.advance()).reason, "denied");
    assert.equal(reads, 0);
  }
});

test("unchanged sessions hide provider errors", async () => {
  const route = interactiveRoute({
    kind: "browser",
    async status() {
      return browserStatus({ status: 200, view: "collection", account });
    },
    async readPage() {
      throw Error("private-diagnostic");
    },
    release() {},
  });
  await assert.rejects(
    route.read({
      signal: new AbortController().signal,
      verifyAccount() {},
      cursor: null,
    }),
    { code: "invalid-page", message: "invalid-page" },
  );
});

test("verification on the first page survives a worker restart with the original account bound", async () => {
  let saved,
    reads = 0,
    view = "collection",
    identity = account;
  const recovery = {
    key: Buffer.alloc(32, 17),
    jobId: "job",
    async save(text) {
      saved = text;
    },
  };
  const restart = () =>
    createExport({
      owner,
      source: "records",
      recovery: { ...recovery, saved },
      routes: [
        interactiveRoute({
          kind: "browser",
          release() {},
          async status() {
            return browserStatus({ status: 200, view, account: identity });
          },
          async readPage() {
            reads++;
            view = "verification";
            throw Error("interstitial");
          },
        }),
      ],
    });
  const paused = await restart().agent.advance();
  assert.equal(paused.action, "verify-browser");
  assert.equal(typeof saved, "string");
  assert.ok(!saved.includes(account));
  identity = "other-account";
  view = "collection";
  const restored = restart();
  assert.deepEqual(await restored.agent.advance(), paused);
  assert.throws(() => restored.resume({ ...owner, user: "someone-else" }), {
    code: "wrong-owner",
  });
  assert.equal((await restored.resume(owner)).reason, "scope-changed");
  assert.equal(reads, 1);
});

test("host scheduler honors backoff automatically, stops at verification and cancels long sleeps", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  let reads = 0;
  function make() {
    return createExport({
      owner,
      source: "records",
      routes: [
        interactiveRoute({
          kind: "browser",
          release() {},
          async status() {
            reads++;
            return reads === 2
              ? browserStatus({ status: 200, view: "verification" })
              : browserStatus({
                  status: 429,
                  view: "unknown",
                  retryAfter: "12",
                });
          },
          async readPage() {
            throw Error("no reads expected");
          },
        }),
      ],
    });
  }
  const job = make();
  const pending = job.run();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(job.agent.status().retryAt, 13000);
  t.mock.timers.tick(11999);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads, 1);
  t.mock.timers.tick(1);
  assert.equal((await pending).action, "verify-browser");
  assert.equal((await job.run()).phase, "needs-owner");
  assert.equal(reads, 2);
  const other = make();
  const waiting = other.run();
  await new Promise((resolve) => setImmediate(resolve));
  other.cancel(owner);
  assert.equal((await waiting).phase, "cancelled");
  assert.equal(reads, 3);
});

test("invalid status cannot substitute a page or request a fallback", async () => {
  for (const state of [
    { type: "page", account, format: "json", body: '[{"id":1}]', next: null },
    { type: "unavailable" },
  ]) {
    let calls = 0;
    const job = createExport({
      owner,
      source: "records",
      routes: [
        interactiveRoute({
          kind: "browser",
          async status() {
            return state;
          },
          async readPage() {
            calls++;
          },
          release() {},
        }),
        {
          kind: "device",
          async read() {
            calls++;
            return { type: "denied" };
          },
        },
      ],
      sandbox: {
        async parse() {
          calls++;
          return [{ id: "wrong" }];
        },
      },
    });
    assert.equal((await job.agent.advance()).reason, "invalid-page");
    assert.equal(calls, 0);
  }
});
