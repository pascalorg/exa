# Convert and reconcile an export

A **profile** selects a collection, maps fields and specifies exact conversions. A **skill** tells the agent how to check the meaning of those fields, recognize a partial export and handle a mismatch. EXA runs each profile deterministically. A model is optional.

## Try the two-contact example

Run these commands after [setup](../README.md#try-it). The paths below are relative to the checkout. In an app with the tarball installed, use `./node_modules/.bin/exa` and prefix the sample paths with `node_modules/@pascal-app/exa-tools/`. To run a self-contained preview from the app, use `./node_modules/.bin/exa demo hubspot-contacts`.

```sh
./dist/cli.js probe examples/conversion/crm.json
./dist/cli.js profiles hubspot-contacts
./dist/cli.js skills convert-saas
./dist/cli.js convert examples/conversion/crm.json team.jsonl --profile hubspot-contacts --strict --details
```

The last command intentionally exits with status 2. Both contacts are valid, but two custom tier values would stay behind. Review the [alternative profile](../examples/conversion/custom.json). It keeps the entire properties object, promotes the tier to a separate field and carries over company links.

```sh
./dist/cli.js convert examples/conversion/crm.json team.jsonl --profile examples/conversion/custom.json --strict --details
```

The second preview has two records and zero omitted values. Review the destination, fields and counts. Only after approval, repeat that command with `--approve HASH`, replacing HASH with its approval digest. EXA creates a private file atomically. Identical bytes return `unchanged`. A different existing file stays intact. No command here changes anything in HubSpot.

## Pick a starting point

Run `exa profiles` to see the catalog. Each sample is synthetic and illustrates one supported shape. These profiles convert already acquired files. They do not sign in to providers.

| Profile | Example | What to check |
| --- | --- | --- |
| `hubspot-contacts` | [CRM response](../examples/conversion/crm.json) | [Properties, company links and nested pagination](../skills/convert-saas/references/field-guide.md) |
| `bank-statement` | [Statement](../examples/conversion/bank.csv) | [Signed movement, leading zeros and repeat purchases](../skills/convert-ledger/references/field-guide.md) |
| `stripe-charges` | [Charge array](../examples/conversion/stripe.json) | [Currency scale, capture and refunds](../skills/convert-ledger/references/field-guide.md) |
| `fhir-observations` | [R4 collection](../examples/conversion/fhir.json) | [Final scalar quantities, codes, offsets and original decimal precision](../skills/convert-health/references/observations.md) |
| `vercel-deployments` | [Deployment inventory](../examples/conversion/deployments.json) | [Project scope, millisecond timestamps and nullable fields](../skills/convert-saas/references/field-guide.md) |
| `activitystreams-notes` | [Ordered notes](../examples/conversion/social.json) | [Reply order, audiences and media references](../skills/convert-social/references/notes.md) |
| `revit-schedule` | [Element schedule](../examples/conversion/revit-schedule.csv) | [Instance keys and decimal feet. Model geometry needs a separate workflow](../skills/convert-bim/references/revit-ifc.md) |

`exa probe FILE` examines up to 8 KiB. A signature is a hint. Probe never unpacks a container, executes a document, follows links or copies the file. Keep originals and external assets. Use a [format-specific reader](../skills/convert-data/references/field-guide.md) for unknown or proprietary files. A schedule cannot reconstruct an RVT model. A media URL cannot replace the attachment bytes.

## Read the preview

- `records` counts input rows. `validRows` counts rows passing the conversion. Supply `--expect N` for an independently known total. Empty input needs explicit evidence of zero. A count alone cannot establish provider coverage.
- `omittedValues` counts unmapped leaves, including envelope metadata, nulls and empty containers. A copied JSON subtree covers its descendants. `--details` shows the mapping and up to 100 omitted paths with counts. `changes` counts changed values by output field. `samples` contains up to ten issue locations. Treat paths, target, hashes, profile names and diagnostics as private.
- `--strict` blocks any unmapped values. It cannot detect missing source pages without evidence, prove semantic equivalence or prevent a destination from inferring different types. Check preserved IDs, relationships, units, totals and files independently. Save the original bytes alongside the preview.
- Duplicate or missing IDs, invalid values and count mismatches block the entire output. A blocked preview has no approval and exits 2. Invalid envelopes, unsupported formats and parser failures exit 1. Success exits 0. The approval binds the target, input, profile, settings, summary and rendered output. A digest proves what was reviewed. Authentication and authorization belong to the host.

Choose `.jsonl` or `.json` to retain nested values, explicit nulls and missing fields. CSV quotes every cell, uses CRLF and serializes nested values as JSON. Empty text, missing fields and nulls collapse to empty cells. Strict CSV blocks missing or null output values with `csv-nullability`. Prefer JSON Lines for exact types. Spreadsheets may reinterpret quoted strings. EXA rejects common [formula prefixes](https://owasp.org/www-community/attacks/CSV_Injection) in text. Import IDs explicitly as text. See [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180).

## Add a mapping

Start from a familiar mapping. In a private project directory, choose an unused file name. The first command prints a renamed profile. The second checks your edited mapping without handling account data or starting Docker.

```sh
exa profiles bank-statement --as my-ledger > my-ledger.json
exa profiles my-ledger.json
exa convert statement.csv output.jsonl --profile my-ledger.json --strict
```

Use a new name and test on synthetic inputs first. A renamed profile retains only the mapping. Provider-specific validation belongs to the built-in name. Local profile files can be up to 64 KiB. The profiles command validates them locally. The convert command parses them inside the chosen sandbox. The profile language has no code, expressions, network access or dynamic lookups.

- Use `version: 1`, a lowercase name starting with a letter, and `items` set to an empty string for a root array or a path to the collection. Paths follow a subset of [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) with up to 16 nonempty tokens. Escape a slash as `~1` and a tilde as `~0`. Each field's `from` is relative to one row.
- Supply up to 64 output fields. Include a required `id` with `as` set to `id`. IDs must be unique, nonblank strings. Optional fields permit null and absence. Key names use ASCII letters, digits and underscores and start with a letter.
- Use `text`, `boolean` or `json` for scalar text, true/false or arbitrary nested values. Use `date` for YYYY-MM-DD, `utc` for an offset timestamp with seconds and up to millisecond precision, or `epochSeconds` and `epochMillis` for integer Unix times. The built-in Stripe and Vercel profiles require ten and thirteen digits respectively.
- `decimal` retains plain decimal strings. `feetToMetres` multiplies nonnegative decimal feet by exactly 0.3048. `toMinor` and `fromMinor` require a `currency` pointer. Output amounts are strings calculated using integers. Supported codes are USD, EUR, GBP, CAD, AUD and JPY. The `currency` operation validates and uppercases the code. Excess fractional places block conversion. Check [provider-specific currency handling](https://docs.stripe.com/currencies).
- Custom profiles only receive the common checks. A built-in name is reserved because it also activates domain checks. For example the FHIR reader keeps [decimal token precision](https://hl7.org/fhir/R4/json.html) from the original JSON. It implements a narrow projection, without clinical or terminology validation.

Raw files use sandboxed UTF-8 parsing within the [collection limits](../README.md#limits-and-verification). CSV, TSV, JSON Lines and single HTML tables require root-array profiles. JSON can have an envelope. A verified `.exa.json` supplies its inspected, deduplicated rows directly, bypassing the source envelope. Partial archives are blocked. Use the original JSON for FHIR. The output budget is 16 MiB.

## Embed in a host

```js
import { readFile } from "node:fs/promises";
import { prepareConversion } from "@pascal-app/exa-tools";
import { conversionMcpServer } from "@pascal-app/exa-tools/mcp";

const plan = await prepareConversion({
  body: await readFile("examples/conversion/bank.csv", "utf8"),
  format: "csv", profile: "bank-statement", output: "jsonl",
  target: "tenant-42/ledger-v1", expected: 4, strict: true
});
const server = conversionMcpServer(plan.report);
// Connect server to one authenticated owner transport.
// In a separate authorized handler, plan.render(approvedDigest) returns text.
```

A host may also supply `archive` instead of `body` and `format`. Keep `plan` private. Show the owner the target, mapping and losses. The SDK renders the exact reviewed text in memory. Enforce the target binding, tenant isolation, idempotence and authorization in your own write handler. The read-only `exa_conversion_report` tool exposes aggregate counts, issue codes, warnings and built-in profile name. Custom names are redacted.

## Develop a skill

Use `exa skills` for descriptions and `exa skills NAME` for one procedure and its references. Only the bundled catalog is loaded. Install selected directories through the host's [agent integration](integration.md#agents). Keep field paths in the executable profile and explain domain judgments in the skill. This follows the [Agent Skills specification](https://agentskills.io/specification) and its approach to loading references on demand.

A local profile works immediately without modifying EXA. To contribute a built-in domain, add its profile under `profiles/`, register its skill, description, synthetic file and count in `src/profiles.ts`, and add a matching skill, fixture and tests. Run `npm test` followed by `npm run test:package` to verify discovery and the installed demo. Compare an agent's decisions with and without the skill using the [evaluation prompts](../skills/convert-data/evals/evals.json) and [evaluation guide](https://agentskills.io/skill-creation/evaluating-skills). Score coverage, unsupported claims, unauthorized actions and review quality. The automated suite checks conversion invariants and skill packaging. It does not establish agent performance.
