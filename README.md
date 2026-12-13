[![EXA — Export anything. Import anywhere.](https://raw.githubusercontent.com/pascalorg/exa/main/.github/hero.png)](https://exa.pascal.app)

[Get started](https://exa.pascal.app/#start) · [Docs](https://exa.pascal.app/docs.html) · [Knowledge base](docs/knowledge/README.md) · [Contribute](docs/CONTRIBUTING.md) · [npm](https://www.npmjs.com/package/@pascal-app/exa-tools)

# EXA — Export Anything

Take your records, files, settings and history with you when you leave an app. EXA gives agents a way to plan the move and developers a TypeScript SDK, CLI and MCP tools to collect data, check coverage and preview imports.

> Help me leave my CRM. Keep emails and quotes linked to deals. Open the files offline and tell me what’s missing before I cancel.

[Copy a prompt for your agent](https://exa.pascal.app/#start) or open the [export skill](skills/export-anything/SKILL.md). Planning needs no installation. Your agent needs an authorized connection or a file to read real data. You handle sign-in.

## Use with an agent

In a trusted project with Node.js 24+, preview the seven skills for your agent. Choose one command.

```sh
npx @pascal-app/exa-tools setup --agent codex
npx @pascal-app/exa-tools setup --agent claude
npx @pascal-app/exa-tools setup --agent gemini
```

Check the paths, then repeat the command with `--approve HASH` using the approval value from the preview. Run the preview again to verify `ready`. Reload skills if necessary. EXA preserves existing files. Skill setup needs no Docker or account credentials.

## Pick a starting point

| Goal | Start here | Check before you leave |
| --- | --- | --- |
| Move a CRM account | [HubSpot plan](https://exa.pascal.app/#offboard-hubspot) | Deals, owners, attachments and their relationships |
| Keep a cloud inventory | [Cloud plan](https://exa.pascal.app/#offboard-aws) | Configuration, dependencies and restore tests |
| Save a photo library | [Social archive](https://exa.pascal.app/#offboard-social) | Original files, album order and labeled screen copies |
| Convert a specialized format | [Mapping guide](docs/conversion.md) | IDs, units, timestamps and omitted fields |
| Offer imports in your app | [SDK and MCP](docs/integration.md) | Owner approval, retries and destination receipts |

EXA is an early, local-first framework. Built-in readers cover Google Contacts, CSV, TSV, JSON, JSON Lines and HTML tables. The account plans are checklists. Hosts supply other API, browser and device adapters. One job covers one collection. Plan separate jobs for a full account.

## Share what worked

[Share a tip](https://github.com/pascalorg/exa/issues/new?template=portability-tip.yml), [improve a skill](docs/CONTRIBUTING.md#improve-an-agent-skill) or [add a profile](docs/CONTRIBUTING.md#add-a-conversion-profile). Start with an invented example and a check someone else can repeat. Agents can [draft a field note](docs/CONTRIBUTING.md#ask-an-agent-to-draft-it) for owner review.

## Try it

Use Node.js 24 or later. From a source checkout, run the following commands.

```sh
npm ci
./dist/cli.js profiles
./dist/cli.js skills
```

For the SDK, run `npm install @pascal-app/exa-tools` in your project. Use `./node_modules/.bin/exa` wherever these examples use `./dist/cli.js`. Catalogs and local profile validation work without Docker.

For raw data, start Docker on macOS or Linux. The demo previews four synthetic transactions and writes no files. Try any profile listed above in place of `bank-statement`.

```sh
./dist/cli.js setup
./dist/cli.js doctor
./dist/cli.js demo bank-statement
```

The default parser connects only to the local socket at `/var/run/docker.sock`. For another trusted Docker daemon, pass `--context NAME` explicitly to each parser command. Your source data goes to that daemon. See [isolation](docs/integration.md#isolation).

## Connect an account

From the checkout run `npm run connect` after setup. Open [the local connection screen](http://127.0.0.1:4328). Try the sample workspace to see a simulated verification challenge between pages. Download the result or approve an import into the temporary demo. You can also open a file saved from your phone. Google Contacts requires a [Google OAuth client](docs/accounts.md#google-contacts).

EXA chooses the first available method the host has authorized. It prefers a ready file, then an official API, then a browser or device. Sign-in and MFA stay with the provider. A missing export button can trigger a fallback. Denied access never does.

See [Connect accounts and handle interruptions](docs/accounts.md) for the SDK, MCP, owner handoffs, encrypted checkpoints and the host's security responsibilities.

## Convert an export

Run `npm run demo:convert` to preview a Revit schedule in metres. All three elements convert. The preview also shows nine values that remain only in the original schedule. No file is written.

```sh
./dist/cli.js skills
./dist/cli.js profiles
./dist/cli.js probe examples/conversion/bank.csv
./dist/cli.js convert examples/conversion/bank.csv ledger.jsonl --profile bank-statement --strict --expect 4
```

The [conversion guide](docs/conversion.md) covers seven profiles for contacts, bank statements, payments, health observations, deployments, social posts and BIM schedules. Customize a mapping in JSON, check for omissions and expose a read-only preview to an agent. The [CRM example](docs/conversion.md#try-the-two-contact-example) shows how to rescue a custom field.

## Terminal demo

Run `npm run demo` after setup. The demo archives [three contacts](examples/contacts.csv) to `contacts.exa.json` and previews a JSON Lines import. Two people share a name. Their IDs keep them distinct and preserve who reports to whom.

The preview and apply commands target JSON Lines only. Choose a `.jsonl` or `.ndjson` target, or a path with no extension. Use `convert` for CSV or JSON arrays.

Review the target, fields, count and coverage. To write the file, replace `HASH` with the approval value from that preview.

```sh
./dist/cli.js apply contacts.exa.json contacts.jsonl --map examples/crm.map.json --approve HASH
```

Replaying the same command reports `unchanged`. If the destination already contains different data, EXA stops. It never replaces the file.

## Bring your own data

```sh
./dist/cli.js export people.csv people.exa.json --id "Customer ID" --source team42.people
./dist/cli.js inspect people.exa.json
./dist/cli.js preview people.exa.json people.jsonl
```

- Use an authorized UTF-8 CSV or TSV with a header row, JSON Lines, a JSON array of objects, or one HTML table with a header row. The default key is `id`. Use strings for precise monetary values and large identifiers.
- Give each account and collection a stable, distinct `--source`. Without it, the CLI derives a local namespace from the input path. Renaming that file changes the namespace.
- Supply `--expect N` from an independent count when available. A [recipe](examples/contacts.recipe.json) can specify the ID, required fields, reference fields and recognized column aliases. A [mapping](examples/crm.map.json) renames fields for a destination. Unmentioned fields pass through.
- A saved table works without an export button. For an interactive app, the [Playwright example](examples/table.mjs) reads the table selected by a trusted host. See the browser test (`test/browser.mjs` in the checkout) for paging and layout changes.

| Coverage | Meaning | Import |
| --- | --- | --- |
| `count-matched` | Unique IDs match the supplied total and configured checks passed | Review and approve |
| `unknown` | Checks passed without an independent total | Review the uncertainty before approving |
| `partial` | Count mismatch, missing values, conflicting IDs or broken references | Blocked. Inspect the preserved pages |

A matching count cannot prove every record, field or attachment was visible. The CLI returns exit status 2 for a partial export or preview, 1 for an error and 0 for success. Inspection can read a partial archive.

## Embed it

Pass a file body and profile to [prepareImport](docs/integration.md#import-with-a-profile). Your app supplies one destination handler, reviews the plan and commits only after a separate owner decision. No intermediate file is needed.

```js
import { prepareImport } from "@pascal-app/exa-tools";

const plan = await prepareImport({
  source: "tenant42.bank1", target: "tenant42.ledger.v1",
  format: "csv", body: "id,amount,currency,posted\n001,-12.34,USD,2026-01-15",
  profile: "bank-statement", strict: true
});
console.log(plan.report.summary);
```


The destination knows its own schema. EXA hands it a stable key, a revision and a mapped record. The [SQLite onboarding example](examples/onboarding.mjs) shows a transaction, conflict handling and safe retries. After the demo, run

```sh
node examples/onboarding.mjs contacts.exa.json
node examples/onboarding.mjs contacts.exa.json HASH
```

Use the new hash for the SQLite destination. The first command previews. The second creates `contacts.sqlite` on the first approved write.

- [SDK guide and security boundaries](docs/integration.md) covers paged sources, checkpoints, replay, Docker contexts, credentials and host approvals.
- [Agent skills](skills/convert-data/SKILL.md) and [MCP setup](docs/integration.md#agents) cover OpenClaw, Hermes, Claude Code, Codex, Vercel AI SDK and custom agents.
- [Research and experiments](docs/research.md) explains the scope, evidence and open questions.

## Project website

After `npm ci`, run `npm run site` and open http://127.0.0.1:4330. Use `PORT` to override the local port. The preview serves only the generated website. Account connection runs separately. The issue form targets `pascalorg/exa`. Forks can set `EXA_GITHUB_REPOSITORY=owner/repository` to change it.

`npm run site:build` creates the static site in `website/dist/`, including the package and source downloads. Refresh the synthetic outputs after any profile, fixture or conversion change with `npm run site:samples` using the configured local Docker parser. Check the generated files before publishing. Run `npm run test:site` against the built site with Playwright Chromium installed.

The default website runs the build’s own package with npx. After publishing a release, build with `EXA_NPM_RELEASE=1 npm run site:build` to offer the pinned registry command. The build checks the public package integrity against the local pack and fails on a missing or different release. Run the site tests on the release build before deploying it.

## Limits and verification

This version processes one collection in memory, up to 100 pages, 50,000 observed rows and 8 MiB total input. Keep sensitive archives private. Files contain plaintext data. Only the parser runs in Docker by default. A host must independently isolate its browser, credentials, source adapter and destination. The approval hash binds a plan to a target. The host must authenticate the person approving it.

```sh
npm test
npx playwright install chromium --only-shell
npm run test:browser
npm run test:package
```

Tests use synthetic accounts, locally signed OAuth fixtures and isolated browser contexts. Live provider consent, remote sandbox operation and physical phone control require separate integration tests. See [MIT license](LICENSE) and [bundled parser notices](THIRD_PARTY.md).
