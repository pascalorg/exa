#!/usr/bin/env node
import { parseJSON } from "./json.js";
import { parseArgs } from "node:util";
import { extname } from "node:path";
import { capture, inspect, type Archive } from "./archive.js";
import {
  ensure,
  ExaError,
  formatSchema,
  MAX_BYTES,
  sha,
  stable,
  validate,
} from "./contracts.js";
import { preview, authorize } from "./destination.js";
import { readLocal, publish, canonical } from "./files.js";
import { setup, docker } from "./sandbox.js";

const help = `EXA   Export anything. Import anywhere.

  exa doctor                                     Check the isolated parser without a download
  exa setup --agent NAME [--approve HASH]        Preview or install skills for codex, claude or gemini
  exa setup                                      Pull the pinned parser image
  exa demo [PROFILE]                             Preview a bundled sample without writing files
  exa export FILE ARCHIVE [--source NAME] [--expect N] [--id FIELD | --recipe FILE]
  exa probe FILE                                 Identify a format without opening its contents in an app
  exa skills [NAME [--path]]                     List skills, read one or locate its directory
  exa profiles [NAME_OR_FILE [--as NEW_NAME]]    List, validate or customize a mapping
  exa convert FILE OUTPUT --profile NAME_OR_FILE [--expect N] [--details] [--strict] [--approve HASH]
  exa inspect ARCHIVE                            Show counts and discovered fields
  exa preview ARCHIVE OUTPUT [--map FILE]        Review JSONL import and get approval hash
  exa apply ARCHIVE OUTPUT [--map FILE] --approve HASH
  exa mcp ARCHIVE                                Serve a read-only report over stdio

Export accepts UTF-8 CSV, TSV, JSON arrays, JSONL and single HTML tables.
Convert previews JSON, JSONL or CSV. A write needs the matching approval.
Records need a unique id. Use a recipe to specify another key.
Use --context NAME on setup, doctor, demo, export or convert for a trusted Docker context.
Output directories must already exist. Existing files are never replaced.`;

function print(value: unknown) {
  console.log(JSON.stringify(value, null, 2));
}
const stringOption = { type: "string" } as const;
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || ["help", "--help", "-h"].includes(command)) {
    console.log(help);
    return;
  }
  if (
    ["profiles", "probe", "convert", "skills", "demo", "doctor"].includes(
      command,
    )
  ) {
    const { convertCommand } = await import("./convert-cli.js");
    print(await convertCommand(command, args));
    return;
  }
  const options = {
    setup: {
      context: stringOption,
      agent: stringOption,
      approve: stringOption,
    },
    export: {
      context: stringOption,
      source: stringOption,
      id: stringOption,
      expect: stringOption,
      recipe: stringOption,
    },
    inspect: {},
    preview: { map: stringOption },
    apply: { map: stringOption, approve: stringOption },
    mcp: {},
  };
  ensure(Object.hasOwn(options, command), "usage");
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: options[command as keyof typeof options] as Record<
      string,
      typeof stringOption
    >,
  });
  const [input, output] = positionals;
  ensure(
    positionals.length ===
      (command === "setup" ? 0 : ["inspect", "mcp"].includes(command) ? 1 : 2),
    "usage",
  );
  if (command === "setup") {
    if (values.agent !== undefined) {
      ensure(values.context === undefined, "usage");
      const { setupAgent } = await import("./agent-setup.js");
      const result = await setupAgent(values.agent, values.approve);
      print(result);
      if (result.status === "blocked") process.exitCode = 2;
      return;
    }
    ensure(values.approve === undefined, "usage");
    await setup(values.context);
    print({ ready: true });
    return;
  }
  ensure(input, "usage");
  if (command === "export") {
    ensure(output, "usage");
    const source =
      values.source ?? "local-" + sha(await canonical(input)).slice(0, 24);
    const format = validate(
      formatSchema,
      extname(input).slice(1).toLowerCase(),
      "invalid-format",
    );
    if (values.expect !== undefined)
      ensure(/^\d+$/.test(values.expect), "invalid-count");
    ensure(values.id === undefined || values.recipe === undefined, "usage");
    const recipe =
      values.recipe !== undefined
        ? parseJSON(await readLocal(values.recipe, 65536))
        : { id: values.id };
    const body = await readLocal(input, MAX_BYTES, true);
    const archive = await capture({
      source,
      sandbox: docker({ context: values.context }),
      recipe,
      expected: values.expect === undefined ? undefined : Number(values.expect),
      read: async () => ({ scope: source, format, body, next: null }),
    });
    const { summary } = inspect(archive);
    const status = await publish(
      await canonical(output),
      stable(archive) + "\n",
    );
    print({ status, ...summary });
    if (summary.coverage === "partial") process.exitCode = 2;
    return;
  }
  const archive: Archive = parseJSON(await readLocal(input, MAX_BYTES * 2));
  if (command === "mcp") return (await import("./mcp.js")).serve(archive);
  if (command === "inspect") {
    const { summary, schema } = inspect(archive);
    print({ summary, schema });
    return;
  }
  ensure(output, "usage");
  const map =
    values.map !== undefined
      ? parseJSON(await readLocal(values.map, 65536))
      : {};
  const plan = preview(archive, await canonical(output), map);
  if (command === "apply") authorize(plan, values.approve ?? "");
  ensure(
    ["", ".jsonl", ".ndjson"].includes(extname(output).toLowerCase()),
    "jsonl-output-required",
  );
  const { writes, ...review } = plan;
  if (command === "preview") {
    print(review);
    if (review.summary.coverage === "partial") process.exitCode = 2;
    return;
  }
  const content = writes.map(({ data }) => stable(data) + "\n").join("");
  const status = await publish(plan.target, content);
  print({ status, records: writes.length, approval: plan.approval });
}

main().catch((error) => {
  const code =
    error instanceof ExaError
      ? error.code
      : error instanceof SyntaxError
        ? "invalid-json"
        : error?.code === "ENOENT"
          ? "file-not-found"
          : error?.code?.startsWith("ERR_PARSE_ARGS")
            ? "usage"
            : "file-error";
  const tips: Record<string, string> = {
    "jsonl-output-required":
      "Use a .jsonl target. For CSV or JSON, run exa convert with a profile.",
    "invalid-json":
      "Use valid JSON with unique keys and preserve large numbers as strings.",
    "file-not-found":
      "Check the input and parent directory. Run exa demo to try a bundled example.",
    "unknown-agent":
      "Use exa setup --agent codex, claude or gemini in a trusted workspace.",
    "unsafe-skill-path":
      "Use a project folder outside your home root with no linked skill directories.",
    "skill-conflict":
      "Review existing skill directories and preview setup again.",
    "unknown-skill": "Run exa skills for the installed names.",
    "invalid-profile":
      "Check the profile name, collection path and required id mapping. Use exa profiles NAME for an example.",
    "reserved-profile": "Pick a new name with exa profiles NAME --as NEW_NAME.",
    "invalid-output":
      "Choose a .json, .jsonl or .csv file outside the .exa.json archive namespace.",
    "missing-collection":
      "Check the profile's items path against the file structure.",
    "sandbox-unavailable":
      "Start Docker and run exa setup, then exa doctor. Supply --context NAME for a trusted non-default daemon.",
    "invalid-page":
      "Check the input format, duplicate keys or headers, and session state.",
    "approval-required":
      "Preview the same input, output and settings again before approving.",
    "conversion-blocked":
      "Resolve the reported issues before approving a conversion.",
    "more-pages":
      "Collect the remaining authorized pages and reconcile the collection first.",
    "unknown-profile":
      "Use exa profiles or specify a reviewed local JSON profile.",
    "invalid-format":
      "Run exa probe on the original. Use a native reader for unsupported formats.",
    "partial-archive": "Resolve the reported gaps and export again.",
    "invalid-id": "Choose a stable string or integer key in the recipe.",
    "target-exists":
      "Choose a new output file. EXA will not replace existing data.",
    usage: "Run exa --help.",
  };
  console.error(JSON.stringify({ error: code, hint: tips[code] }));
  process.exitCode = 1;
});
