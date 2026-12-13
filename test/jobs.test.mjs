import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createExport, apply, preview } from "@pascal-app/exa-tools";
import { exportMcpServer } from "@pascal-app/exa-tools/mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const owner = { tenant: "example", user: "owner1" };
const other = { tenant: "another", user: "owner1" };
const account = "account-482";
const source = "notes";
const sandbox = {
  async parse(_, body) {
    return JSON.parse(body);
  },
};
const page = (id, next = null) => ({
  type: "page",
  account,
  format: "json",
  body: JSON.stringify([{ id, note: "untrusted text" }]),
  next,
});
function make(routes, options = {}) {
  return createExport({ owner, source, sandbox, routes, ...options });
}

test("uses an available file before API, then only explicitly enabled fallbacks", async () => {
  const calls = [];
  const route = (kind, result) => ({
    kind,
    async read() {
      calls.push(kind);
      return result;
    },
  });
  const routes = [
    route("device", page(1)),
    route("api", { type: "unavailable" }),
    route("browser", page(1)),
    route("archive", page(2)),
  ];
  const job = make(routes);
  assert.equal((await job.agent.advance()).method, "archive");
  assert.deepEqual(calls, ["archive"]);
  const fallback = make(routes.slice(0, 3));
  assert.equal((await fallback.agent.advance()).method, "browser");
  assert.deepEqual(calls, ["archive", "api", "browser"]);
});

test("pre-authorized API continues on the same cursor after owner MFA. No agent or tenant crossover", async () => {
  const cursors = [];
  let approved = false,
    closed = 0;
  const job = make(
    [
      {
        kind: "api",
        close() {
          closed++;
        },
        async read({ cursor }) {
          cursors.push(cursor);
          if (!cursor) return page(1, "cursor-secret");
          if (!approved) return { type: "owner", action: "mfa" };
          return page(2);
        },
      },
    ],
    { expected: 2 },
  );
  const { agent } = job;
  const paused = await agent.advance();
  assert.equal(paused.pages, 1);
  assert.equal(paused.action, "mfa");
  assert.deepEqual(await agent.advance(), paused);
  assert.throws(() => job.resume(other), { code: "wrong-owner" });
  assert.throws(() => job.cancel(other), { code: "wrong-owner" });
  approved = true;
  const complete = await job.resume(owner);
  assert.equal(complete.phase, "review");
  assert.equal(closed, 1);
  assert.deepEqual(cursors, [null, "cursor-secret", "cursor-secret"]);
  assert.throws(() => job.archive(other), { code: "wrong-owner" });
  assert.doesNotMatch(
    JSON.stringify([agent, paused, complete]),
    /cursor-secret|account-482|untrusted/,
  );
  assert.doesNotMatch(
    JSON.stringify(job.archive(owner)),
    /cursor-secret|account-482/,
  );
});

test("encrypted progress resumes across instances only for one owner, job, route and recipe", async () => {
  const key = randomBytes(32);
  let saved;
  const recovery = {
    key,
    jobId: "job-1",
    async save(value) {
      saved = value;
    },
  };
  const routes = [
    {
      kind: "device",
      async read({ cursor }) {
        return cursor
          ? { type: "owner", action: "unlock-device" }
          : page(1, "private-cursor");
      },
    },
  ];
  const original = make(routes, { recovery });
  assert.equal((await original.agent.advance()).action, "unlock-device");
  assert.ok(saved && !/private-cursor|untrusted|account-482/.test(saved));
  const restore = { ...recovery, saved };
  for (const change of [
    { owner: other },
    { source: "other" },
    { recipe: { id: "new" } },
    { routes: [{ ...routes[0], kind: "api" }] },
    { recovery: { ...restore, jobId: "job-2" } },
    { recovery: { ...restore, saved: saved.slice(3) } },
  ]) {
    assert.throws(() => make(routes, { recovery: restore, ...change }), {
      code: "checkpoint-mismatch",
    });
  }
  const calls = [];
  const resumed = make(
    [
      {
        kind: "device",
        async read({ cursor }) {
          calls.push(cursor);
          return page(2);
        },
      },
    ],
    { recovery: restore },
  );
  assert.equal((await resumed.agent.advance()).action, "unlock-device");
  assert.deepEqual(calls, []);
  assert.equal((await resumed.resume(owner)).records, 2);
  assert.deepEqual(calls, ["private-cursor"]);
});

test("denial, account mismatch, malformed data and missing capabilities mid-read never escalate", async () => {
  for (const result of [
    { type: "denied" },
    { ...page(2), account: "wrong" },
    { type: "unavailable" },
    { ...page(2), body: "login required" },
  ]) {
    let opened = false;
    const job = make([
      {
        kind: "browser",
        async read() {
          opened = true;
          return page(3);
        },
      },
      {
        kind: "api",
        async read({ cursor }) {
          return cursor ? result : page(1, "x");
        },
      },
    ]);
    assert.equal((await job.agent.advance()).phase, "blocked");
    assert.equal(opened, false);
    assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
  }
});

test("bounded retries respect provider wait and leave no path to a heavier route", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 50000 });
  let calls = 0;
  const job = make([
    {
      kind: "api",
      async read() {
        calls++;
        return { type: "retry", afterMs: 7000 };
      },
    },
    {
      kind: "device",
      async read() {
        throw Error();
      },
    },
  ]);
  for (let i = 1; i <= 4; i++) {
    const response = await job.agent.advance();
    assert.equal(response.phase, "waiting");
    assert.ok(response.retryAt >= Date.now() + 7000);
    await job.agent.advance();
    assert.equal(calls, i);
    t.mock.timers.tick(10000);
  }
  assert.equal((await job.agent.advance()).reason, "retry-limit");
  assert.equal(calls, 5);
});
test("expired cursors restart once without retaining stale pages", async () => {
  let calls = 0;
  const job = make([
    {
      kind: "api",
      async read({ cursor }) {
        if (cursor) return { type: "expired-cursor" };
        return ++calls === 1 ? page("stale", "expired") : page("fresh");
      },
    },
  ]);
  assert.equal((await job.agent.advance()).records, 1);
  assert.equal(job.archive(owner).pages[0].rows[0].id, "fresh");
});
test("partial data remains recoverable, destination requires separate approval", async () => {
  const job = make([
    {
      kind: "api",
      async read() {
        return { ...page(1), total: 2 };
      },
    },
  ]);
  assert.equal((await job.agent.advance()).phase, "partial");
  const archive = job.archive(owner);
  const plan = preview(archive, "target");
  await assert.rejects(
    apply(
      archive,
      { target: "target", put: async () => assert.fail() },
      plan.approval,
    ),
    { code: "partial-archive" },
  );
});
test("cancel even during in-flight reads. Concurrent starts cannot repeat work", async () => {
  const deferred = Promise.withResolvers();
  let calls = 0,
    signal;
  const job = make([
    {
      kind: "device",
      async read(ctx) {
        calls++;
        signal = ctx.signal;
        return deferred.promise;
      },
    },
  ]);
  const active = job.agent.advance();
  assert.equal((await job.agent.advance()).phase, "reading");
  job.cancel(owner);
  assert.ok(signal.aborted);
  deferred.resolve(page(1));
  assert.equal((await active).phase, "cancelled");
  assert.equal(calls, 1);
  assert.throws(() => job.archive(owner));
});
test("MCP exposes only status and advance. No path, scope, provider error text or secrets escape", async (t) => {
  const job = make([
    {
      kind: "device",
      async read() {
        throw Error("canary-password");
      },
    },
  ]);
  const server = exportMcpServer(job.agent);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "agent", version: "1" });
  await server.connect(a);
  await client.connect(b);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  assert.deepEqual((await client.listTools()).tools.map((x) => x.name).sort(), [
    "exa_export",
    "exa_status",
  ]);
  const reply = await client.callTool({ name: "exa_export", arguments: {} });
  assert.equal(reply.structuredContent.reason, "source-failed");
  assert.doesNotMatch(JSON.stringify(reply), /canary-password/);
});

test("paired phone hands authentication to the owner, and rechecks account before parsing", async () => {
  const { interactiveRoute } = await import("@pascal-app/exa-tools");
  const actions = ["unlock-device", "sign-in", "mfa"];
  let reads = 0,
    parsed = 0,
    releases = 0;
  const route = interactiveRoute({
    kind: "device",
    release() {
      releases++;
    },
    async status() {
      if (actions.length) return { type: "owner", action: actions.shift() };
      return { type: "connected", account: reads ? "different" : "original" };
    },
    async readPage() {
      reads++;
      return page("configuration");
    },
  });
  const job = make([route], {
    sandbox: {
      async parse() {
        parsed++;
        return [];
      },
    },
  });
  assert.equal((await job.agent.advance()).action, "unlock-device");
  assert.equal((await job.resume(owner)).action, "sign-in");
  assert.equal((await job.resume(owner)).action, "mfa");
  assert.equal(reads, 0);
  assert.equal((await job.resume(owner)).reason, "scope-changed");
  assert.equal(parsed, 0);
  assert.equal(releases, 1);
});

test("a provider's returned action cannot smuggle arbitrary text into agent instructions", async () => {
  const job = make([
    {
      kind: "device",
      async read() {
        return { type: "owner", action: "open unsafe link", url: "secret" };
      },
    },
  ]);
  const status = await job.agent.advance();
  assert.equal(status.phase, "blocked");
  assert.doesNotMatch(JSON.stringify(status), /unsafe|secret/);
});

test("restored API sign-in waits for a fresh OAuth handshake", async () => {
  const { googleContacts } = await import("@pascal-app/exa-tools");
  let saved;
  const key = randomBytes(32);
  const restart = () =>
    googleContacts({
      owner,
      clientId: "public",
      clientSecret: "synthetic",
      redirectUri: "https://demo.example/auth",
      recovery: {
        jobId: "api",
        key,
        saved,
        async save(value) {
          saved = value;
        },
      },
    });
  const original = restart();
  const paused = await original.agent.advance();
  const oldUrl = await original.authorize(owner, "session");
  const restored = restart();
  assert.deepEqual(restored.agent.status(), paused);
  const newUrl = await restored.authorize(owner, "session");
  assert.notEqual(
    newUrl.searchParams.get("state"),
    oldUrl.searchParams.get("state"),
  );
});

test("MFA before the first page binds the verified account across restarts", async () => {
  const key = randomBytes(32);
  let saved,
    calls = 0;
  const restart = (identity) =>
    make(
      [
        {
          kind: "api",
          async read({ verifyAccount }) {
            verifyAccount(identity);
            calls++;
            return calls === 1
              ? { type: "owner", action: "mfa" }
              : { ...page(1), account: identity };
          },
        },
      ],
      {
        recovery: {
          jobId: "api",
          key,
          saved,
          async save(value) {
            saved = value;
          },
        },
      },
    );
  const paused = await restart(account).agent.advance();
  const resumed = restart("changed-account");
  assert.deepEqual(await resumed.agent.advance(), paused);
  assert.equal((await resumed.resume(owner)).reason, "scope-changed");
  assert.equal(calls, 1);
});

test("expired cursor restart cannot switch routes after pages were captured", async () => {
  let reads = 0,
    fallback = false;
  const job = make([
    {
      kind: "api",
      async read() {
        if (++reads === 1) return page(1, "expired");
        if (reads === 2) return { type: "expired-cursor" };
        return { type: "unavailable" };
      },
    },
    {
      kind: "device",
      async read() {
        fallback = true;
        return page("other");
      },
    },
  ]);
  assert.equal((await job.agent.advance()).reason, "unavailable");
  assert.equal(fallback, false);
});

test("a total reported on the last page counts toward review and detects missing records", async () => {
  for (const total of [2, 3]) {
    const job = make([
      {
        kind: "api",
        async read({ cursor }) {
          return cursor ? { ...page(2), total } : page(1, "next");
        },
      },
    ]);
    const result = await job.agent.advance();
    assert.equal(result.phase, total === 2 ? "review" : "partial");
    assert.equal(job.archive(owner).expected, total);
  }
});

test("a late provider total survives a checkpoint and resume", async () => {
  let saved;
  const key = randomBytes(32);
  const restart = (approved) =>
    make(
      [
        {
          kind: "api",
          async read({ cursor }) {
            if (!cursor) return page(1, "second");
            if (cursor === "second") return { ...page(2, "third"), total: 3 };
            return approved ? page(3) : { type: "owner", action: "mfa" };
          },
        },
      ],
      {
        recovery: {
          jobId: "pages",
          key,
          saved,
          async save(value) {
            saved = value;
          },
        },
      },
    );
  const paused = await restart(false).agent.advance();
  assert.equal(paused.pages, 2);
  const resumed = restart(true);
  assert.deepEqual(resumed.agent.status(), paused);
  assert.equal((await resumed.resume(owner)).coverage, "count-matched");
  assert.equal(resumed.archive(owner).expected, 3);
});

test("an adapter catching an account mismatch cannot trigger fallback or save a page", async () => {
  let fallback = false;
  for (const response of [
    { type: "unavailable" },
    page(1),
    { type: "retry" },
  ]) {
    const job = make(
      [
        {
          kind: "api",
          async read({ verifyAccount }) {
            try {
              verifyAccount("other");
            } catch {
              return response;
            }
          },
        },
        {
          kind: "browser",
          async read() {
            fallback = true;
            return page(2);
          },
        },
      ],
      { account },
    );
    assert.equal((await job.agent.advance()).reason, "scope-changed");
    assert.equal(fallback, false);
    assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
  }
});

test("both synchronous provider failures and rejected async cleanup stay private", async () => {
  let releases = 0;
  const job = make([
    {
      kind: "api",
      read() {
        throw Error("private provider details");
      },
      async close() {
        releases++;
        throw Error("private close details");
      },
    },
  ]);
  assert.equal((await job.agent.advance()).reason, "source-failed");
  assert.equal(releases, 1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.doesNotMatch(JSON.stringify(job.agent.status()), /private/);
});

function durableJob(read, save = async () => {}) {
  const key = randomBytes(32);
  let saved;
  return () =>
    make([{ kind: "api", read }], {
      recovery: {
        key,
        jobId: "durable",
        saved,
        async save(value) {
          await save(value);
          saved = value;
        },
      },
    });
}

test("terminal results seal a closed marker in place of resumable rows", async () => {
  for (const [response, phase] of [
    [page(2), "review"],
    [{ ...page(2), total: 3 }, "partial"],
    [{ type: "denied" }, "blocked"],
  ]) {
    const writes = [];
    const restart = durableJob(
      async ({ cursor }) => (cursor ? response : page(1, "secret")),
      async (value) => writes.push(value),
    );
    const job = restart();
    assert.equal((await job.agent.advance()).phase, phase);
    assert.throws(() => restart(), { code: "job-closed" });
    assert.equal(writes.length, 2);
    assert.ok(writes[1].length < writes[0].length);
  }
});

test("late saves cannot race or overwrite cancellation", async () => {
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  let writes = 0;
  const restart = durableJob(
    async () => page(1, "secret"),
    async () => {
      if (++writes === 1) {
        started.resolve();
        await pending.promise;
      }
    },
  );
  const job = restart();
  const result = job.run();
  await started.promise;
  assert.equal(job.cancel(owner).phase, "cancelled");
  assert.equal(job.cancel(owner).phase, "cancelled");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(writes, 1);
  pending.resolve();
  assert.equal((await result).phase, "cancelled");
  assert.equal(writes, 2);
  assert.equal((await job.whenClosed()).phase, "cancelled");
  assert.throws(() => restart(), { code: "job-closed" });
});

test("no review or archive is exposed until the close write succeeds", async () => {
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  const restart = durableJob(
    async () => page(1),
    async () => {
      started.resolve();
      await pending.promise;
    },
  );
  const job = restart();
  const result = job.run();
  await Promise.race([result, started.promise]);
  assert.equal(job.agent.status().phase, "reading");
  assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
  pending.resolve();
  assert.equal((await result).phase, "review");
  assert.equal(job.archive(owner).pages.length, 1);
});

test("checkpoint and terminal save errors block without disclosing storage details", async () => {
  for (const next of ["secret", null]) {
    let writes = 0;
    const restart = durableJob(
      async () => page(1, next),
      async () => {
        if (++writes === 1) throw new Error("private diagnostics");
      },
    );
    const job = restart();
    const result = await job.run();
    assert.equal(result.phase, "blocked");
    assert.equal(result.reason, "recovery-failed");
    assert.doesNotMatch(JSON.stringify(result), /private/);
    assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
    if (next) assert.throws(() => restart(), { code: "job-closed" });
  }
});

test("cancel reports a durable failure if its storage is unavailable", async () => {
  const job = durableJob(
    async () => page(1),
    async () => {
      throw new Error("private");
    },
  )();
  assert.equal(job.cancel(owner).phase, "cancelled");
  assert.equal((await job.whenClosed()).reason, "recovery-failed");
  assert.equal(job.cancel(owner).reason, "recovery-failed");
  assert.equal((await job.run()).phase, "blocked");
});

test("cancellation while the final save is pending cannot republish the archive", async () => {
  const started = Promise.withResolvers(),
    pending = Promise.withResolvers();
  let writes = 0;
  const restart = durableJob(
    async () => page(1),
    async () => {
      writes++;
      started.resolve();
      await pending.promise;
    },
  );
  const job = restart();
  const finished = job.whenClosed();
  const result = job.run();
  await started.promise;
  assert.equal(job.cancel(owner).phase, "cancelled");
  pending.resolve();
  assert.equal((await finished).phase, "cancelled");
  assert.equal((await result).phase, "cancelled");
  assert.equal(writes, 1);
  assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
  assert.throws(() => restart(), { code: "job-closed" });
});
