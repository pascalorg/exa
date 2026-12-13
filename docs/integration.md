# Integration guide

For a connected account, start with [owner sign-in and resumable jobs](accounts.md). For schema and unit conversions, see [conversion profiles and agent skills](conversion.md). This page covers the lower-level capture and destination primitives.

## A source you can replace

Start with one account and one collection. The host owns authentication, scope verification, allowed endpoints, request budgets and session expiry. The following example runs from this checkout after setup. Replace the in-memory responses with an authorized adapter that returns the same shape.

```js
import { capture, inspect, preview, apply } from "@pascal-app/exa-tools";

const source = "team42.contacts";
const archive = await capture({
  source,
  expected: 2,
  recipe: { id: "key", required: ["name"], references: ["manager"] },
  read: async cursor => ({
    scope: source,
    format: "json",
    body: cursor === null
      ? '[{"key":"a","name":"Ana"}]'
      : '[{"key":"b","name":"Bo","manager":"a"}]',
    next: cursor === null ? "page-2" : null
  })
});

const { summary } = inspect(archive);
const target = "crm.team42.contacts.v1";
const map = { key: "externalId", manager: "managerExternalId" };
const plan = preview(archive, target, map);
console.log(summary, plan.outputSchema);
```

For a real service, derive each response's scope from the authenticated account and selected collection. A constant is appropriate only for a fixture. Use the documented end signal for `next: null`. Do not infer completion from a short page. Never follow a URL supplied by a record. Validate status, content type and page shape, including login pages returned with success status. Bound request sizes before reading entire bodies.

A trusted host can throw `new ExaError("reauthorize")`, `"expired-cursor"` or `"rate-limited"` from its async reader. EXA stops. Handle reauthentication and provider-directed waiting outside the parser. Restart with a fresh archive if a stable snapshot cannot be recovered. A scope change must end the job.

## Preservation and replay

The plain JSON v1 archive stores source, recipe, expected count, ordered pages and an overall SHA-256 digest. Each page contains format, digest of the supplied UTF-8 text and parsed rows. Parsing preserves JSON values and tabular text. It does not preserve original bytes, HTML markup, numeric formatting or linked files. Keep original files separately when that matters. A digest detects accidental changes. It does not establish authorship.

- Aliases normalize known headers for inspection and writing. Original headers stay in the page rows. Top-level field types are discovered from the observed values. Unknown layouts, duplicate headers and lossy JSON numbers can stop a run.
- IDs must be stable, nonblank strings or safe integers. String and numeric IDs are distinct. Use the same representation across refreshes and references. Reusing the same source namespace for different collections can merge unrelated IDs.
- Identical repeats collapse in the write plan. Conflicting copies remain in the archive and block import. Required fields reject missing, null and blank values. Reference fields can hold an ID or array of IDs within this collection. A missing, null or empty-string reference is optional. Combine with a required field for mandatory links.
- To resume a paged read, supply `checkpoint: async state => store.save(jobId, state)` and later `resume: await store.load(jobId)`. The host must durably bind that state to the authenticated user and job. Keep it encrypted and integrity protected. It contains records and a potentially sensitive cursor. EXA checks the source, recipe and expected count binding. Clear the checkpoint after saving the final archive. Cursors and browser state stay out of the archive unless the source itself includes them in fields.
- The same archive and mapping regenerate a plan offline. Live source changes can produce different results. Persist summaries and receipts with job ID, actor and timestamps in your audit log. EXA supplies these results to the caller. It has no hosted audit store.

## Import with a profile

Use `prepareImport` to move a file or verified EXA archive straight into a service. Give each tenant and source collection its own stable namespace. Bind the target to the destination account and schema version. The sample uses an in-memory store to demonstrate the interface.

```js
import { prepareImport, DeliveryError } from "@pascal-app/exa-tools";

const target = "tenant42.ledger.v1";
const plan = await prepareImport({
  source: "tenant42.bank1", target,
  format: "csv", profile: "bank-statement", strict: true,
  body: "id,amount,currency,posted\n001,-12.34,USD,2026-01-15"
});
const rows = new Map();
const destination = {
  target,
  async put({ key, revision, data }) {
    const prior = rows.get(key);
    if (prior?.revision === revision) return "unchanged";
    rows.set(key, { revision, data });
    return prior ? "updated" : "created";
  }
};

// Call from the authenticated approval handler for this owner and plan.
async function commit(approvedDigest) {
  try {
    return await plan.commit(destination, approvedDigest);
  } catch (error) {
    if (error instanceof DeliveryError) {
      console.log(error.code, error.record, error.confirmed);
    }
    throw error;
  }
}
```

Read `plan.report.summary` for counts. Keep `plan.details`, the selected target and the approval value in the private host. A blocked plan has no approval. File approval cannot authorize service writes. The SDK uses JSON Lines internally, hashes each row and supplies a stable key per source and converted ID. In production, use atomic writes against that unique key and check conflicts against the destination's current state.

Keep each adapter private to a job. EXA checks the target and handler before each record. A changed adapter stops the batch. `DeliveryError.record` is one-based and `confirmed` counts acknowledged operations. The interrupted row may have committed before a timeout. Retry the same approved plan against the same idempotent destination. EXA cannot undo earlier writes or detect changes to credentials inside an adapter.

## Import behind a user action

Render the plan in the trusted application. Show the destination account, mapping, coverage, counts, unsupported fields and any proposed updates. Treat strings as escaped text. Block partial plans. On a partial archive, `preview` returns `approval: null`. Narrow this value before passing an approved digest to `apply`. Keep the archive, mapping, target and approval digest on the server. Record a separate authenticated approval for the exact reviewed plan and check it in the write handler.

```js
// Continuing the example. Call only from the host's authorized handler.
async function commit(approvedDigest, contacts) {
  return apply(archive, {
    target,
    async put({ key, revision, data }) {
      return contacts.putByExternalKey(key, revision, data);
    }
  }, approvedDigest, map);
}
```

Implement an atomic unique key per tenant, destination and EXA key. Return `created`, `updated` or `unchanged`. A failed batch may already have committed individual records. Retry only with idempotent writes or an enclosing transaction. The [SQLite example](../examples/onboarding.mjs) rejects changed revisions and rolls back a failed transaction. Another application can preview conflicts against its current state and enforce conditional writes. For cyclic links, insert all entities first, then resolve links by external ID in the same transaction.

A hash identifies content. Anyone with the plan can compute it. It cannot authenticate a user or prevent replay. Never let a model choose both the destination and the approval. The local CLI assumes a trusted operator and private directories. Shell access to that CLI grants write capability.

## Isolation

The default parser uses a fresh Docker container per page, no network, no host mounts, a read-only root, private temporary memory, a non-root user and one CPU. Defaults are 256 MiB and 15 seconds per page. Use `docker({ memoryMiB: 512, seconds: 30 })` as the capture option `sandbox` to adjust limits. The parser output limit is 8 MiB per page, with a 16 MiB archive limit. A missing sandbox fails closed.

An explicit `docker({ context: "trusted-worker" })` selects a provisioned Docker context. Use `exa setup --context trusted-worker` and `exa doctor --context trusted-worker` to provision and check the pinned image. This sends source data to that daemon. Use only approved infrastructure with an authenticated encrypted transport. Remote execution has not been validated here. A custom provider implements `Sandbox.parse(format, body)` and must enforce equivalent isolation.

The host process and Docker daemon are trusted. Never give an agent or application tenant the Docker socket. Run external browsers in separate disposable environments with tenant-specific sessions and independently enforced network restrictions. The [table reader](../examples/table.mjs) is a helper for an existing Playwright locator. It cannot isolate a browser or detect hidden records on its own. No component bypasses access controls. Keep credentials out of page data, URLs, traces, recipes and logs. Treat all records as potentially sensitive and malicious. EXA has no general secret detector.

## Agents

For an MCP client, configure a stdio process with a fixed archive path chosen by the host.

```json
{
  "mcpServers": {
    "exa": {
      "command": "node",
      "args": ["/absolute/path/to/exa/dist/cli.js", "mcp", "/private/team42.exa.json"]
    }
  }
}
```

The archive server’s single [MCP tool](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) `exa_report` returns counts, coverage, digest and issue codes. It takes no paths. Restart with a new archive to update the report. Omit broader shell and filesystem capabilities from the agent if this boundary matters.

For an active export, use the separate [job server](accounts.md#agents) for status and read progress.

The [skill](../skills/export-anything/SKILL.md) describes the same workflow for [OpenClaw](https://docs.openclaw.ai/tools/skills), [Hermes](https://hermesagent.com/docs/user-guide/features/skills), [Claude Code](https://code.claude.com/docs/en/skills) and [Codex](https://developers.openai.com/codex/skills/). Run `exa skills NAME --path` to find a trusted local skill directory. Register that whole directory, including its references, with the host. Set the CLI path explicitly if the agent starts outside your app. For a custom host, `skills()` returns the catalog and `skills(name)` loads one procedure and its references from the installed package. Scope tools separately. Installing a skill never grants access to accounts or the shell. Those hosts have not been individually tested.

For the [Vercel AI SDK](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling), expose the summary from a server-selected archive. Keep collection on a separate worker where Docker is available. Custom frameworks can call the same closure.

```ts
import { tool } from "ai";
import { z } from "zod";
import { inspect, type Archive } from "@pascal-app/exa-tools";

export function reportTool(archive: Archive) {
  const { source, ...report } = inspect(archive).summary;
  return tool({
    description: "Check the selected archive for coverage gaps",
    inputSchema: z.object({}).strict(),
    execute: async () => report
  });
}
```
