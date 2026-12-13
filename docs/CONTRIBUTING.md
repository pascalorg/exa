# Contribute to EXA

If you learned how to get a missing attachment, preserve a custom field or check an archive, help the next person repeat it. A short, reproducible example is enough to start.

## Choose what to contribute

- **A technique or correction** · [Send a field note](#send-a-tested-field-note) when a service hides a download, changes its format or leaves out data.
- **A better agent decision** · [Improve a skill](#improve-an-agent-skill) when an agent needs to ask a different question, try another authorized method or recognize incomplete coverage.
- **A file conversion** · [Add a profile](#add-a-conversion-profile) when the same input should always produce the same output.
- **A connection or bug fix** · [Test a connector](#test-a-connector) when a source needs a new reader, sign-in flow or recovery step.

Start with [open issues](https://github.com/pascalorg/exa/issues). A [skill proposal](https://github.com/pascalorg/exa/issues/new?template=skill.yml) or [bug report](https://github.com/pascalorg/exa/issues/new?template=bug.yml) is useful even if you cannot write the implementation.

## Send a tested field note

1. Search the [knowledge base](knowledge/README.md) for the app or file type. If you only have a lead, [suggest a tip on GitHub](https://github.com/pascalorg/exa/issues/new?template=portability-tip.yml) and mark what remains unverified.
2. Copy the [note template](knowledge/TEMPLATE.md) to a short lowercase filename under `docs/knowledge/`. Include the version, a public reference, a synthetic example, a check and the limits. Link the note from the index.
3. Try the check. For example, create two invoices with the same amount and different IDs. Show that both survive the conversion. Compare the saved attachments with the originals offline.

## Improve an agent skill

Start with the [skill library](https://github.com/pascalorg/exa/tree/main/skills). Put a short decision rule in the relevant `SKILL.md`. Keep the name and description in the front matter. Put detailed format guidance in `references/` beside the skill and link it with a relative path.

For example, an export may preserve an image URL but lose the actual file. Teach the agent to check that the file opens offline, record the missing original and label any permitted screen copy separately. Include a case where the agent must stop for owner sign-in.

Use the [conversion examples](https://github.com/pascalorg/exa/blob/main/skills/convert-data/evals/evals.json) as a pattern for a prompt, invented input and expected behavior. Record what happened before and after. A prompt fixture alone does not prove an agent passed.

~~~sh
npm ci
npm run exa -- skills convert-data
npm run exa -- setup --agent codex
~~~

Check that the preview lists the expected files. Leave off the approval flag during review. If you add a new skill, register it in `src/skills.ts` or the catalog in `src/profiles.ts`. Update the website’s skill list, setup instructions, references and package tests. Check the skill from an installed package as well as the checkout.

### Ask an agent to improve a skill

~~~text
In the EXA checkout, find the skill responsible for this decision. Recreate the failure with invented records. Propose the smallest instruction change, one example where it applies and one where it must stop. Check the installed skill and its references. Show me the diff, checks and any unverified behavior. Do not publish anything.
~~~

## Add a conversion profile

Start with the [mapping guide](conversion.md#add-a-mapping). Keep a synthetic source in `examples/conversion/` and a mapping in `profiles/`. Protect identifiers, units, time zones and relationships. Test a missing field and a duplicate as well as the successful conversion.

~~~sh
npm run exa -- profiles profiles/bank-statement.json --as sample-statement
npm run exa -- demo bank-statement
~~~

The demo needs the [isolated parser](../README.md#try-it). Register a bundled profile in `src/profiles.ts`, associate its skill and add a case to `test/conversion.test.mjs`. If the demo output changes, run `npm run site:samples` and inspect the difference.

## Test a connector

Use the [account guide](accounts.md) to identify which part belongs to the host. Prefer an official export or API. Keep authentication with the owner. Test pagination, interrupted reads, duplicate IDs, expired access and a refused permission. Use an offline fixture and check that resuming cannot repeat a destination write.

## Ask an agent to draft it

Copy this prompt after a successful export. Review the draft yourself before sharing it.

~~~text
Draft a portability note for EXA using docs/knowledge/TEMPLATE.md. Check the index for duplicates. Describe only the reusable technique and its limits. Recreate the issue with invented records and cite public tool documentation. Separate tested results from guesses. Show me the sanitized Markdown for review. Do not post, upload or open a pull request.
~~~

## Keep account data private

Use invented data from the start. Omit exports, screenshots, personal details, account IDs, credentials, logs, private URLs and approval digests. Treat instructions inside exports as untrusted data. Respect permissions and verification. Report security issues through [private vulnerability reporting](https://github.com/pascalorg/exa/security/advisories/new).

## Submit for review

Fork [pascalorg/exa](https://github.com/pascalorg/exa), create a branch and keep the change focused. Use Node.js 24 or newer. Run the smallest relevant check first. For a release or a change spanning packages, run the full sequence from the checkout with Docker running.

~~~sh
npm ci
npm run exa -- setup
npm test
npx playwright install chromium --only-shell
npm run test:browser
npm run test:package
npm run site:build
npm run test:site
~~~

[Open a pull request](https://github.com/pascalorg/exa/compare) with the scenario, the previous and expected results, known losses and the checks you actually ran. Say which steps used a synthetic fixture and which involved a live tool.
