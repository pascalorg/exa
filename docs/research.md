# What the first experiment established

**Can one destination accept two ways of reading the same unfamiliar CRM without silently losing records?** Yes for a bounded contact collection with known identity rules and a reviewed mapping. The result depends on what the source exposes. A simulated list capped at 200 looked perfectly valid without the independent total of 237.

This finding shaped EXA's first release. Preserve the source fields, keep acquisition separate from mapping, and make coverage explicit. If a source has neither stable identifiers nor independent evidence of coverage, honest reporting is more useful than an automatic migration.

## What changed in REA

I reviewed the [history](https://github.com/morluto/rea/commits) through the local snapshot [8f0476e](https://github.com/morluto/rea/commit/8f0476e3f1c5060156bf9df56f7bf8a37af5f96c), starting at the root. The timeline below samples pivotal changes from 14,154 reachable commits. Dates use the upstream records. The runtime comparison used published packages, separately from the source review.

| Milestone | Primary evidence | Consequence for EXA |
| --- | --- | --- |
| April 14, first working design | [Original README](https://github.com/morluto/rea/blob/729d3e927cbcf17224e6b988eebcfae0d215c876/README.md), [server](https://github.com/morluto/rea/blob/729d3e927cbcf17224e6b988eebcfae0d215c876/server.py), [mock tests](https://github.com/morluto/rea/blob/729d3e927cbcf17224e6b988eebcfae0d215c876/tests/test_server.py) | The Python wrapper registered 39 tools. With Hopper already open, an agent could get a document overview in one call. The wrapper gathered four lists and computed counts. The small composition was useful before setup automation or a separate skill existed. Mocked subprocess tests did not establish live coverage. |
| July 12, replacement and onboarding | [Python removal](https://github.com/morluto/rea/commit/fbce15f990), [shared runtime](https://github.com/morluto/rea/commit/97541d8dad), [0.2 instructions](https://github.com/morluto/rea/blob/rea-0.2.0/README.md), [0.3 skill](https://github.com/morluto/rea/blob/rea-agents-0.3.0/skills/rea-analysis/SKILL.md) | TypeScript, a different bridge and explicit document lifecycle replaced the original proxy. CLI and MCP shared behavior. The skill handled intent and consent, including treating Notes as an example. In EXA, adapters call one core and validation runs even if an agent ignores prose. |
| July 15, repeat runs | [PR 235](https://github.com/morluto/rea/pull/235) | Fixes covered first-backup preservation, explicit reinstall, structured stdout and process-test timeouts. EXA tests replay, protects existing files and separates JSON output from diagnostics. |
| October, 4.1 and 6.1 | [Issue 660](https://github.com/morluto/rea/issues/660), [PR 682](https://github.com/morluto/rea/pull/682), [4.1 release](https://github.com/morluto/rea/releases/tag/rea-agents-4.1.0), [issue 1076](https://github.com/morluto/rea/issues/1076), [PR 1086](https://github.com/morluto/rea/pull/1086), [6.1 release](https://github.com/morluto/rea/releases/tag/rea-agents-6.1.0) | A second installation path replaced a managed skill with an incomplete copy. REA disabled it and tested the isolated home. Later, recurring conflicts in derived metadata led to build-generated catalogs. EXA reads the packaged skill descriptions and references on demand. Installation stays with the host. |
| December 9, 7.1 | [User report 17236](https://github.com/morluto/rea/issues/17236), [PR 17237](https://github.com/morluto/rea/pull/17237), [release notes](https://github.com/morluto/rea/releases/tag/rea-agents-7.1.0) | A Windows user finished setup without knowing how to continue. The fix provided a next action. The release also described size-aware delivery and retry categories. EXA starts with a runnable demo, a bounded report and explicit stop reasons. |

The upstream changes and reported motivations are documented. The connections to EXA are design judgments. I found no basis in this evidence to claim vendors use REA to prevent data portability.

### Same benign task, two releases

I asked each CLI to list what an agent can do without selecting a target. I installed `rea-agents@0.3.0` and `rea-agents@7.1.0` separately with npm lifecycle scripts disabled. Each command used a new unprivileged Node 24 Alpine container with networking disabled, a read-only package mount and an empty temporary home. I ran no target analysis and installed no Hopper bridge.

| Command | 0.3.0 | 7.1.0 |
| --- | --- | --- |
| `rea --help` | 1,201 bytes, displayed 0.1.0 | 31,795 bytes, displayed 7.1.0 |
| `rea --llms` | 4 command rows, 452 bytes | 228 command rows, 30,805 bytes |
| `rea tools --json` | Exit 1, structured unknown command, help suggested | Exit 1, suggested help and a similar command |

The earlier version label is [hardcoded in the CLI](https://github.com/morluto/rea/blob/rea-agents-0.3.0/src/cli.ts#L23). Both releases already made discovery possible. The later one exposed more capabilities and better error hints, with a much larger default listing. This is evidence about discovery cost alone. EXA returns counts by default through MCP and keeps row data in the user's archive.

## Alternatives and maintenance

- [Data Transfer Project](https://github.com/dtinit/data-transfer-project) uses shared models across participating services. A [reported transfer](https://github.com/dtinit/data-transfer-project/issues/963) lost upload times despite completing. Keep native fields through review. The repository lists Apache-2.0.
- [Airbyte's protocol](https://docs.airbyte.com/platform/understanding-airbyte/airbyte-protocol/) separates data and state. [Gorgias users reported repeated incremental records](https://github.com/airbytehq/airbyte/issues/80326). Bind continuation state to the job and require idempotency on the other side. The [root license](https://github.com/airbytehq/airbyte/blob/master/LICENSE) is ELv2. Component terms need separate review.
- [Crawlee](https://github.com/apify/crawlee) offers collection infrastructure under Apache-2.0. A [429 handling report](https://github.com/apify/crawlee/issues/3623) describes immediate retries. EXA stops on rate limiting and leaves cooldown to the authenticated host.
- [Playwright MCP](https://github.com/microsoft/playwright-mcp) documents isolated profiles and limits on origin controls. [Issue 1274](https://github.com/microsoft/playwright-mcp/issues/1274) describes context pressure. Use targeted snapshots and keep sessions out of the model. The project lists Apache-2.0.
- [Frictionless Data Package](https://datapackage.org/standard/data-package/) and [Table Schema](https://datapackage.org/standard/table-schema/) provide resource and foreign-key conventions worth adopting for multi-table exports. EXA v1 keeps page evidence and nested values together. It does not claim compatibility.

These reports show failure modes, not their prevalence or current status. REA lists [MIT](https://github.com/morluto/rea/blob/rea-agents-7.1.0/LICENSE). No implementation was copied from these projects. The [bundled parser notices](../THIRD_PARTY.md) cover the actual embedded libraries.

## Controlled experiment

Claude Fable 5.2 proposed a source-faithful archive and a blind destination exercise. Gemini 4 Neon challenged the completeness claim and the exposure of content to agents. Claude Opus 5.5 independently designed the mutation cases and reviewed the implementation. Opus favored a reproducible matrix before open-ended changes. I encoded a subset as deterministic tests. The ground truth stays in the tests. EXA receives only configured checks, including a count in the counted runs.

| Mutation | Observed outcome |
| --- | --- |
| Offline Chromium (`test/browser.mjs` in the checkout) with 237 contacts, changing CSS classes, reordered columns, E-mail alias, simulated verification after two pages, 100 then 40 rows per page | Five pages. Exact equality with the JSON feed's mapped data, keys and revisions. The alias was declared in advance. |
| Core tests (`test/core.test.mjs` in the checkout) with 200 of 237 IDs and a missing required field | Partial with count and field issues. No automatic import. |
| Duplicate names, cyclic links, nested fields, hostile note, filename with path components | Values survived. No file extraction, instruction execution or network following. |
| Session pause, private cursor, overlapping pages, changed account, repeated continuation, login form, rate limit | Resume matched a clean run. A different account, stale continuation and login page stopped collection. No automatic retry on rate limit. |
| Lost destination acknowledgement, changed plan, nested mutation during a write | A retry recognized the stored record. Changed target or mapping failed before writes. The approved snapshot stayed stable. |
| CLI and MCP (`test/cli.test.mjs` in the checkout) with existing files, SQLite replay and hostile field labels | Existing outputs survived. SQLite inserted three then reported three unchanged. The agent received counts without row text or field names. |

The destination example uses one reviewed mapping. It was not a blind third-party integration. The browser fixture ran offline on the host, with page parsing in Docker. This does not prove remote isolation, provider coverage, or recovery from arbitrary UI changes.

## Account offboarding rehearsal

In December 2026 we reviewed the [field notes](knowledge/README.md) against product documentation and file specifications. The recurring failure was a gap between a list and the thing it describes. [HubSpot associations](knowledge/hubspot-associations.md) can stop at a per-column limit. [Slack JSON](knowledge/slack-files.md) can point back to a file on the old service. An [RDS extract](knowledge/rds-restore.md) can answer analytical questions without providing an instance restore path.

In a source checkout after setup, run the [offline rehearsal](../examples/offboarding.mjs).

~~~sh
node examples/offboarding.mjs
~~~

Two synthetic EXA collections contained two people and two deals. The deals referenced three distinct payloads, one shared. We compared the in-memory payloads to SHA-256 values calculated from the original fixture. The clean copy had no gaps. We then substituted one person, modified a contract, replaced a photo with a screen copy, removed a receipt and added an unrelated file. All three totals still matched. The example caught all five defects.

The host performs these extra checks. The example does not test live providers, actual media fidelity or a full restore. The [SQLite check](knowledge/sqlite-snapshot.md) illustrates a related failure where file integrity passes despite a broken relationship.

## Next decision

Give a second CRM implementer only the bundle and target schema. Measure how many relationships, custom fields and attachments they can restore without writing source-specific code. Extend the rehearsal to real files, cross-account ID collisions and an isolated restore before advertising whole-account migration.

For mail or notes, test thread ordering, internal links and attachment bytes. For bank history, use overlapping windows, identical charges, pending-to-posted transitions and a deliberately missing day. For playlists, make uncertain matches and unsupported preferences reviewable. For a public directory, compare two dated snapshots without inferring deletion from absence. These require richer evidence than the current single-collection contract.
