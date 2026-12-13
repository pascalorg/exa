# Connect accounts and handle interruptions

A user can ask an agent to move their data without giving the agent a password. The host owns a private job for one authenticated user, tenant, source and collection. It provides the read methods the user authorized. Only the owner can finish account verification or authorize an import.

The [local example](../examples/connect.mjs) runs with `npm run connect` after [setup](../README.md#try-it). Open [127.0.0.1:4328](http://127.0.0.1:4328). Use the sample workspace to try an interruption between pages. Its approval button simulates a provider event. Never use that button as authentication in a real app.

## Google Contacts

1. Enable the [People API](https://developers.google.com/people/v1/getting-started) in your Google Cloud project. Configure the consent screen and eligible test users.
2. Create a [web application OAuth client](https://developers.google.com/identity/protocols/oauth2/web-server). Register the exact local redirect `http://127.0.0.1:4328/callback` for this example. For a deployed host, register the exact HTTPS callback on that host.
3. Supply `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the example server through its private environment. Keep values out of prompts, browser bundles, Git and command-line arguments. Restart the example and choose Google Contacts.
4. Choose the account, sign in and complete any MFA on Google's own page. Check the permission before continuing. The callback automatically resumes collection. Google requires [a supported browser](https://developers.google.com/identity/protocols/oauth2/policies) for authorization.

The connector requests `openid` and `contacts.readonly`. It reads the [People connections list](https://developers.google.com/people/api/rest/v1/people.connections/list) for names, emails, phone numbers, addresses, organizations, birthdays and user-defined fields. The archive contains those returned records keyed by `resourceName`. It excludes other Google products, contact photos, groups and undeclared fields. A provider count describes that collection only.

Google sign-in to another product is distinct from a grant to read Google Contacts. For a product that uses Google as its identity provider, use **that product's** authorized export, API or user session.

### In a SaaS backend

```ts
import { googleContacts } from "@pascal-app/exa-tools";

// A host-authorized, single-job instance. Read owner from your session.
const job = googleContacts({
  owner: { tenant: session.tenantId, user: session.userId },
  clientId: secrets.googleClientId,
  clientSecret: secrets.googleClientSecret,
  redirectUri: "https://app.example.com/exports/google/callback"
});
const status = await job.agent.advance();
```

Keep the job server-side. The following handlers refer to that same instance. Resolve the authenticated owner and server-generated session ID afresh on every request. Route callbacks to the exact pending job.

| Host action | SDK call |
| --- | --- |
| Start sign-in on a CSRF-protected owner request | Redirect the top-level browser to `await job.authorize(owner, sessionId)` |
| Receive the callback | `await job.callback(owner, sessionId, callbackURL)` then redirect to a clean status URL |
| Check progress | `job.agent.status()` |
| Retrieve the private result | `job.archive(owner)` when in review or partial |
| Discard the local job | `job.cancel(owner)` and invalidate its durable state in your store |

Construct the callback URL from your configured origin and the provider response. Do not trust forwarded host headers. Suppress callback query strings in access logs, analytics, traces and error reports. The connector uses authorization code flow, S256 PKCE, a nonce, single-use session-bound state and a ten-minute authorization window. It validates ID token claims and signature, requested permission and account identity. Set `account` to an existing Google [subject ID](https://developers.google.com/identity/openid-connect/openid-connect) to pin an existing link. Otherwise the first verified account is bound to the job. An unexpected account stops the job before reading additional contacts.

Access tokens are kept in memory and discarded when the job closes. There is no background refresh or long-term grant storage. A 401 returns the same job to sign-in. Clearing the demo does not revoke a grant at Google. The owner can remove access in their Google Account.

## Other apps

```js
import { createExport } from "@pascal-app/exa-tools";

const owner = { tenant: "workspace-1", user: "user-1" };
const job = createExport({
  owner, source: "directory.people",
  routes: [
    { kind: "archive", async read() { return { type: "unavailable" }; } },
    {
      kind: "api",
      async read({ cursor, signal, verifyAccount }) {
        // In production obtain this identity from the authenticated session.
        const account = "fixture-42";
        verifyAccount(account);
        signal.throwIfAborted();
        return {
          type: "page", format: "json", account, total: 2,
          body: cursor ? '[{"id":"b","theme":"dark"}]' : '[{"id":"a","theme":"light"}]',
          next: cursor ? null : "page-2"
        };
      }
    }
  ]
});
const status = await job.agent.advance();
if (status.phase === "review") {
  const archive = job.archive(owner);
  console.log(status.records, archive.sha256);
}
```

Use a stable `source` per provider and collection. Pass a separate job for each collection. The archive ID namespace incorporates the owner, source and verified account. The host can supply an independent `expected`, a `recipe`, and a `sandbox` using the existing [capture contract](integration.md). Each adapter owns its authentication and verifies session identity. Never derive the account from page instructions. Return the total as soon as it is known. A total received on a later page also contributes to coverage. A count disagreement or account change must be investigated.

| Adapter result | Behavior |
| --- | --- |
| `page` | Parse in the selected sandbox, check account and pagination, save progress before the next read. |
| `unavailable` | Try the next enabled route only before any pages have been saved. Supply one route per kind. Order is archive, API, browser, device. |
| `owner` with `sign-in`, `mfa`, `verify-browser`, `unlock-device` or `share-file` | Retain the cursor. After the host verifies completion, call `await job.resume(owner)`. The reader must recheck the session. |
| `retry` with optional `afterMs` | Schedule `job.agent.advance()` at `retryAt` or later. The SDK enforces a minimum exponential delay and up to four retries per page. The local server schedules automatically. |
| `expired-cursor` | Discard old pages and restart once with the same bound account. |
| `denied`, changed account, unexpected errors or a malformed response | Block. No fallback or blind retry. |

An empty collection requires an explicit empty result. Validate provider error pages, session state, response sizes, redirects and access permissions in the adapter. Only return `unavailable` for an absent capability. Never use it for a denied scope, verification step or rate limit. Pre-authorize only routes appropriate to the data requested. A supplied archive should be ready, current and cover the collection.

## App or phone without an API

First use an official share or download action if available. The local file picker accepts UTF-8 CSV, JSON arrays and a single HTML table with a stable ID. The loopback demo runs on the computer. Transfer a saved file there explicitly. An authenticated SaaS host can present the file picker directly on a phone.

For an approved interactive read, use `interactiveRoute`. The host supplies the browser sandbox or paired device bridge, including the fixed operation that reads the requested collection. See the browser fixture (`test/browser.mjs` in the checkout) and phone session tests (`test/jobs.test.mjs` in the checkout).

```ts
import { interactiveRoute } from "@pascal-app/exa-tools";

const route = interactiveRoute({
  kind: "device",
  async status(signal) {
    const state = await pairedDevice.sessionState(signal);
    if (state.locked) return { type: "owner", action: "unlock-device" };
    if (state.needsLogin) return { type: "owner", action: "sign-in" };
    if (state.needsMfa) return { type: "owner", action: "mfa" };
    if (!state.permitted) return { type: "denied" };
    return { type: "connected", account: state.verifiedAccountId };
  },
  readPage: (cursor, signal) => pairedDevice.readSettingsPage(cursor, signal),
  release: () => pairedDevice.release()
});
```

Here `pairedDevice` is your trusted integration. EXA does not ship an iOS or Android controller. Its reader expects `{ format, body, next, total? }`. The adapter checks the account before and after every read. Resume the same cursor if a page is discarded. Suspend agent access, screenshots and recording during credential entry. Never relay passwords, passkeys, session cookies or MFA codes. Only the owner interacts with sign-in. If the service has no authorized read path, report the missing capability.

## Browser verification and retry

Use `browserStatus` inside the trusted browser adapter's `status(signal)`. The host checks the allowed origin, actual HTTP response, application-specific view and signed-in account. Use a positive collection check such as the expected table and headings. Treat ambiguous views as unknown. The helper makes no network calls and has no access to credentials.

```ts
import { browserStatus } from "@pascal-app/exa-tools";

async function status(signal: AbortSignal) {
  const current = await trustedSession.observe(signal);
  return browserStatus({
    status: current.status,
    view: current.view,
    account: current.verifiedAccountId,
    retryAfter: current.retryAfter
  });
}
```

- A successful response with a verified collection and account permits a read. EXA rechecks after the read, including when navigation interrupted it. A verification screen discards any stale snapshot and yields `verify-browser`. A signed-out view or HTTP 401 requests sign-in. Unknown pages fail closed.
- Give only the authenticated owner control of the isolated provider window during verification. After completion, call `await job.resume(owner)`. The adapter must read the saved cursor idempotently. Reposition the view if needed. A blind Next click can skip rows after a navigation. The account must match the previously verified identity. With recovery enabled, the browser handoff and bound account survive a worker restart even before the first saved page. Browser cookies and page state stay with the host.
- HTTP 429 and 503 respect [Retry-After](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After) in seconds or HTTP date form. For an in-process worker, call `await job.run()` to start and automatically handle scheduled retries until a decision or result. After an owner resume, call it again if the result is waiting. Cancellation interrupts the timer. Use a durable scheduler for long jobs. The agent tools return immediately on a wait.
- [HTTP 403](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/403) and explicit denials stop the job. An owner can separately supply an authorized export file. No browser agent can guarantee access through every provider restriction.

The offline browser test (`test/browser.mjs` in the checkout) simulates a verification interruption between pages of a changing table. The session tests (`test/interactive.test.mjs` in the checkout) cover stale responses, delays, cancellation and restart.

## Agents

Pass only `job.agent` to the job MCP server (`src/mcp.ts` in the checkout). Bind a separate authenticated transport to each job. There are two tools with no path, URL, authentication or write arguments.

```ts
import { exportMcpServer } from "@pascal-app/exa-tools/mcp";
const server = exportMcpServer(job.agent);
await server.connect(transport);
```

`exa_export` starts the read or advances a due retry. `exa_status` returns progress, the next owner action or the coverage report. The agent never receives archives, credentials, OAuth state, cursor data or write approvals through these tools. A host can also use the same two functions with a custom agent or Vercel AI SDK. An agent with unrestricted access to the host, its environment or browser can cross this boundary. Isolate those capabilities.

## Recovery and production responsibilities

For restart recovery, pass `recovery: { jobId, key, saved, save }`. Use a unique job ID and a private 32-byte key from your key manager. Store the opaque string passed to `save` atomically and provide the latest value as `saved` on restart. Checkpoints are encrypted with AES-256-GCM and bound to job, owner, collection, route order, policy and configured account. They contain rows and cursors. Credentials and pending OAuth challenges stay outside the checkpoint. Restored owner handoffs stay paused on every route. Re-establish the authorized session and call `resume(owner)` from the authenticated host. For Google, start a fresh `authorize` request and use the new callback.

Terminal jobs replace the latest checkpoint with a sealed closed marker. Restoring that marker throws `job-closed`. Save the final archive separately after review becomes available. Checkpoint storage never doubles as final archive storage. Cancellation takes effect immediately. Await `job.whenClosed()` after `job.cancel(owner)` before stopping the worker. A failed save blocks with `recovery-failed`. Invalidate stale storage and investigate before starting another job.

Your host must enforce one active worker per job, reject rollback to older checkpoints, and expire or delete saved state on cancellation, denial and completion. Never restore a closed job. Keep credentials and job data isolated per tenant. Provide private storage, request deadlines, session revocation, network restrictions and a durable audit trail. Log transitions and counts only. The example's in-memory session and retry timers do not survive server restarts.

An EXA parser container isolates parsing only. For a hosted service, run connector and browser workers in dedicated sandboxes. Keep the OAuth broker and authenticated destination handler outside them. Give workers access only to the reads approved for the current job. Never expose a Docker socket to tenants or models.

Inspect coverage, then use [preview and apply](integration.md#import-behind-a-user-action). Bind approval to the authenticated owner, actual target, mapping and archive. No read job grants write access. The local demo's temporary import illustrates this separation. It is not a production identity service.
