# Quick start

## Start with an agent

[Choose Codex, Claude Code or Gemini CLI](index.html#start), name the app you’re leaving and copy the prompt. Paste it into a chat. Your agent can start with a plan before you install anything.

For example, ask **“Help me leave HubSpot. Keep my deals linked to people, emails and signed quotes. Show me what’s missing before I cancel.”**

Want to specify exactly what comes with you? [Choose an offboarding plan](index.html#examples), select the collections and copy the plan straight into your agent. For other hosts, [pick an agent or framework](index.html#agents).

Your agent needs an authorized connection or a file to read actual data. You handle sign-in. If a remote agent can’t reach a local link, [copy the export skill](skills/export-anything/SKILL.md#copy-the-skill) directly into the chat.

Use one EXA job per collection. Keep original files alongside the archive, check links and record gaps before you cancel.

## Install skills with npx

[Choose your agent and copy the setup request](index.html#install) into a chat. Or copy the terminal command there and run it in a trusted project with Node.js 24+. The first run fetches EXA through npm and previews the files. You can use these skills without Docker.

Check the project and seven skill folders. Repeat the command with `--approve HASH`, replacing HASH with the approval value from the preview. Repeat the original preview to check for `ready`, then reload your agent’s skills if needed. If a folder conflicts, review it before continuing. EXA leaves existing files alone.

## Try it

### Manual installation

For the CLI or SDK, use Node.js 24 or newer on macOS or Linux. {{manual}} Then list the available mappings.

~~~sh
npm install --ignore-scripts {{install}}
npx --no-install exa-tools profiles
~~~

Start Docker for isolated parsing. Setup downloads the pinned parser image. Doctor checks that EXA can start it.

~~~sh
npx --no-install exa-tools setup
npx --no-install exa-tools doctor
npx --no-install exa-tools demo bank-statement
~~~

Look for four valid rows and zero omitted values. The two café payments have distinct IDs, even though their amounts and dates match. Compare the [input and output](index.html#sample-bank-statement).

## Convert a file

Download the [sample CSV](examples/conversion/bank.csv) into your project. Preview a JSON Lines file without writing it.

~~~sh
npx --no-install exa-tools convert bank.csv ledger.jsonl --profile bank-statement --expect 4 --strict
~~~

Review the destination, counts and mapping. To create the file after approval, replace HASH with the approval digest from the preview.

~~~sh
npx --no-install exa-tools convert bank.csv ledger.jsonl --profile bank-statement --expect 4 --strict --approve HASH
~~~

EXA leaves the original in place and refuses to overwrite a different file. Keep the preview and digest private. A digest binds the plan to its target. The host application still has to authenticate the owner.

## Choose your next step

- [Connect an account](docs/accounts.md) with provider sign-in and resumable reads.
- [Customize a mapping](docs/conversion.md#add-a-mapping) to handle your application's fields.
- [Use the TypeScript SDK](docs/integration.md#import-with-a-profile) to import directly into your product.
- [Set up an agent](docs/integration.md#agents) to check progress and coverage without sharing records.

## Optional skill files

If you prefer to register skills manually, [get the seven folders and references]({{skills}}) and place the complete skill directories in your host’s skills folder. The instructions do not grant account or shell access.

## Build from source

[Download the EXA source archive]({{source}}) for the CLI, TypeScript SDK, examples, tests and this website. Extract it and open the extracted directory before running these commands.

~~~sh
npm ci
./dist/cli.js profiles
~~~

## Limits and verification

The current version handles one collection at a time, up to 100 pages, 50,000 observed rows and 8 MiB of input. Archives and converted files contain plaintext. Keep them in private storage. Only the parser runs in Docker by default.

Some developer guides show source checkout commands. In an installed project, replace `./dist/cli.js` with `./node_modules/.bin/exa` and prefix example file paths with `node_modules/@pascal-app/exa-tools/`. To try the packaged connection demo, run `node node_modules/@pascal-app/exa-tools/examples/connect.mjs` and open the local URL it prints.
