import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { googleContacts } from "@pascal-app/exa-tools";

const owner = { tenant: "saas", user: "customer" };
const session = "synthetic-session";
const config = {
  owner,
  clientId: "public-id",
  clientSecret: "private-app-secret",
  redirectUri: "https://saas.example/oauth/google",
  sandbox: {
    async parse(_, body) {
      return JSON.parse(body);
    },
  },
};
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
function install(t, options = {}) {
  const calls = [];
  const job = googleContacts({ ...config, account: options.account });
  let auth;
  let subject = "a";
  let reads = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = new URL(url);
    calls.push(target.hostname);
    if (target.hostname === "oauth2.googleapis.com") {
      assert.equal(init.redirect, "manual");
      const verifier = new URLSearchParams(init.body).get("code_verifier");
      assert.equal(
        createHash("sha256").update(verifier).digest("base64url"),
        auth.searchParams.get("code_challenge"),
      );
      const time = Math.floor(Date.now() / 1000);
      const payload = encode({
        iss: "https://accounts.google.com",
        sub: subject,
        aud: config.clientId,
        iat: time,
        exp: time + 600,
        nonce: auth.searchParams.get("nonce"),
        ...options.claims,
      });
      const data = encode({ kid: "demo", alg: "RS256" }) + "." + payload;
      const jwt =
        data +
        "." +
        sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url");
      return Response.json({
        id_token: options.badSignature ? jwt.slice(0, -8) + "AAAAAAAA" : jwt,
        access_token: "canary-credential",
        token_type: "Bearer",
        expires_in: 3600,
        scope: options.scope ?? auth.searchParams.get("scope"),
      });
    }
    if (target.hostname === "www.googleapis.com")
      return Response.json({
        keys: [
          { ...publicKey.export({ format: "jwk" }), kid: "demo", alg: "RS256" },
        ],
      });
    assert.equal(target.origin, "https://people.googleapis.com");
    assert.equal(target.pathname, "/v1/people/me/connections");
    assert.equal(init.headers.Authorization, "Bearer canary-credential");
    assert.equal(init.redirect, "manual");
    reads++;
    if (options.response) return options.response();
    if (reads === 1)
      return Response.json({
        connections: [{ resourceName: "people/1" }],
        nextPageToken: "opaque&token",
        totalItems: 2,
      });
    assert.equal(target.searchParams.get("pageToken"), "opaque&token");
    if (reads === 2) return new Response(null, { status: 401 });
    return Response.json({
      connections: [{ resourceName: "people/2" }],
      totalItems: 2,
    });
  });
  async function begin(sub = "a") {
    subject = sub;
    auth = await job.authorize(owner, session);
    assert.equal(auth.origin, "https://accounts.google.com");
    assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
    assert.equal(
      auth.searchParams.get("scope"),
      "openid https://www.googleapis.com/auth/contacts.readonly",
    );
    assert.ok(!auth.href.includes(config.clientSecret));
    const url = new URL(config.redirectUri);
    url.searchParams.set("state", auth.searchParams.get("state"));
    url.searchParams.set("code", "one-time-code");
    return url;
  }
  return {
    job,
    calls,
    begin,
    finish: (url) => job.callback(owner, session, url),
  };
}

test("OAuth callback is single-use, session-bound and resumes after Google requests another sign-in", async (t) => {
  const { job, calls, begin, finish } = install(t);
  assert.equal((await job.agent.advance()).action, "sign-in");
  const url = await begin();
  await assert.rejects(
    job.callback({ ...owner, tenant: "other" }, session, url),
    { code: "wrong-owner" },
  );
  await assert.rejects(job.callback(owner, "other-session", url), {
    code: "invalid-callback",
  });
  await assert.rejects(finish(new URL(url.href + "&state=second")), {
    code: "invalid-callback",
  });
  await assert.rejects(
    finish(new URL(url.href.replace("saas.example", "other.example"))),
    { code: "invalid-callback" },
  );
  assert.equal(calls.length, 0);
  const paused = await finish(url);
  assert.equal(paused.action, "sign-in");
  assert.equal(paused.pages, 1);
  await assert.rejects(finish(url), { code: "invalid-callback" });
  const done = await finish(await begin());
  assert.equal(done.phase, "review");
  assert.equal(done.records, 2);
  assert.equal(done.coverage, "count-matched");
  assert.equal(calls.filter((x) => x === "people.googleapis.com").length, 3);
  assert.doesNotMatch(
    JSON.stringify([paused, done, job.archive(owner)]),
    /canary|one-time|opaque|private-app/,
  );
});

test("Google account switch cannot read another page or publish an archive", async (t) => {
  const { job, begin, finish, calls } = install(t);
  await job.agent.advance();
  await finish(await begin());
  assert.equal((await finish(await begin("b"))).reason, "scope-changed");
  assert.equal(calls.filter((x) => x === "people.googleapis.com").length, 2);
  assert.throws(() => job.archive(owner), { code: "archive-unavailable" });
});

for (const [label, opts] of [
  ["wrong nonce", { claims: { nonce: "wrong" } }],
  ["invalid signature", { badSignature: true }],
  ["wrong audience", { claims: { aud: "another" } }],
]) {
  test("rejects " + label + " before reading data", async (t) => {
    const { job, begin, finish, calls } = install(t, opts);
    await job.agent.advance();
    await assert.rejects(finish(await begin()), {
      code: "authorization-failed",
    });
    assert.ok(!calls.includes("people.googleapis.com"));
  });
}
test("partial grants and explicit denial do not escalate", async (t) => {
  const { job, begin, finish, calls } = install(t, { scope: "openid" });
  await job.agent.advance();
  assert.equal((await finish(await begin())).reason, "denied");
  assert.ok(!calls.includes("people.googleapis.com"));
  const second = googleContacts(config);
  await second.agent.advance();
  const state = (await second.authorize(owner, session)).searchParams.get(
    "state",
  );
  const url = new URL(
    config.redirectUri + "?error=access_denied&state=" + state,
  );
  assert.equal((await second.callback(owner, session, url)).reason, "denied");
});

test("People API redirects fail closed", async (t) => {
  const { job, begin, finish, calls } = install(t, {
    response: () => Response.redirect("https://elsewhere.invalid"),
  });
  await job.agent.advance();
  assert.equal((await finish(await begin())).phase, "blocked");
  assert.equal(calls.at(-1), "people.googleapis.com");
});
test("People API rate limits carry a deadline", async (t) => {
  const { job, begin, finish, calls } = install(t, {
    response: () =>
      new Response(null, { status: 429, headers: { "Retry-After": "120" } }),
  });
  await job.agent.advance();
  const start = Date.now();
  const waiting = await finish(await begin());
  assert.ok(waiting.retryAt >= start + 120000);
  await job.agent.advance();
  assert.equal(calls.filter((x) => x === "people.googleapis.com").length, 1);
});
test("expired sign-in links cannot authorize a job", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { job, begin, finish, calls } = install(t);
  await job.agent.advance();
  const url = await begin();
  t.mock.timers.tick(601000);
  await assert.rejects(finish(url), { code: "invalid-callback" });
  assert.equal(calls.length, 0);
  assert.equal((await finish(await begin())).action, "sign-in");
});
