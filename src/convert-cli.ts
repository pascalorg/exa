import { parseJSON } from "./json.js";
import { fileURLToPath } from "node:url";
import { extname } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { canonical, readLocal, publish } from "./files.js";
import { ensure, validate, formatSchema, MAX_BYTES } from "./contracts.js";
import {
  conversionProfile,
  profiles,
  type ProfileName,
  type ConversionProfile,
} from "./profiles.js";
import { prepareConversion } from "./conversion.js";
import { docker } from "./sandbox.js";
import { skills } from "./skills.js";
import { probe } from "./probe.js";

const str = { type: "string" } as const;
const bool = { type: "boolean" } as const;
export async function convertCommand(command: string, args: string[]) {
  if (command === "skills") {
    const { positionals, values } = parseArgs({
      args,
      allowPositionals: true,
      options: { path: bool },
    });
    ensure(
      positionals.length <= 1 && (!values.path || positionals.length === 1),
      "usage",
    );
    if (!positionals.length) return skills();
    const skill = skills(positionals[0]!);
    return values.path
      ? {
          name: skill.name,
          directory: fileURLToPath(
            new URL("../skills/" + skill.name, import.meta.url),
          ),
        }
      : skill;
  }
  if (command === "profiles") {
    const { positionals, values } = parseArgs({
      args,
      allowPositionals: true,
      options: { as: str },
    });
    ensure(
      positionals.length <= 1 &&
        (values.as === undefined || positionals.length === 1),
      "usage",
    );
    const name = positionals[0];
    if (name === undefined) return profiles();
    const input = name.endsWith(".json")
      ? parseJSON(await readLocal(name, 65536))
      : name;
    if (name.endsWith(".json"))
      ensure(input && typeof input === "object", "invalid-profile");
    const profile = conversionProfile(input);
    if (values.as === undefined) return profile;
    ensure(!profiles().some((p) => p.name === values.as), "reserved-profile");
    return conversionProfile({ ...profile, name: values.as });
  }
  if (command === "doctor" || command === "demo") {
    const { positionals, values } = parseArgs({
      args,
      allowPositionals: true,
      options: { context: str },
    });
    ensure(positionals.length <= (command === "doctor" ? 0 : 1), "usage");
    const sandbox = docker({ context: values.context });
    if (command === "doctor") {
      await sandbox.parse("json", "[]");
      return { ready: true, parser: "docker", context: values.context ?? null };
    }
    const name = positionals[0] ?? "bank-statement";
    const sample = profiles().find((p) => p.name === name);
    ensure(sample, "unknown-profile");
    const { name: profile, example: file, expected } = sample;
    const body = await readLocal(
      fileURLToPath(new URL("../examples/conversion/" + file, import.meta.url)),
    );
    const demo = await prepareConversion({
      profile,
      body,
      format: file.endsWith(".csv") ? "csv" : "json",
      output: "json",
      expected,
      target: "demo",
      sandbox,
    });
    const { summary, approval } = demo.report;
    ensure(approval, "invalid-example");
    return {
      status: "demo",
      summary,
      example: JSON.parse(demo.render(approval)),
      omitted: demo.details.omitted,
    };
  }
  if (command === "probe") {
    ensure(args.length === 1, "usage");
    return probe(args[0]!);
  }
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      context: str,
      profile: str,
      approve: str,
      expect: str,
      strict: bool,
      details: bool,
    },
  });
  const [input, output] = positionals;
  ensure(
    input && output && positionals.length === 2 && values.profile,
    "usage",
  );
  ensure(!output.toLowerCase().endsWith(".exa.json"), "invalid-output");
  const type = validate(
    z.enum(["json", "jsonl", "csv"]),
    extname(output).slice(1).toLowerCase(),
    "invalid-output",
  );
  if (values.expect !== undefined)
    ensure(/^\d+$/.test(values.expect), "invalid-count");
  const sandbox = docker({ context: values.context });
  let profile: ProfileName | ConversionProfile;
  if (values.profile.endsWith(".json")) {
    const custom = await sandbox.parseDocument!(
      await readLocal(values.profile, 65536),
    );
    ensure(typeof custom === "object" && custom !== null, "invalid-profile");
    profile = conversionProfile(custom);
  } else profile = values.profile as ProfileName;
  const target = await canonical(output);
  const data = input.toLowerCase().endsWith(".exa.json")
    ? { archive: parseJSON(await readLocal(input, 2 * MAX_BYTES)) }
    : {
        format: validate(
          formatSchema,
          extname(input).slice(1).toLowerCase(),
          "invalid-format",
        ),
        body: await readLocal(input, MAX_BYTES, true),
      };
  const plan = await prepareConversion({
    ...data,
    sandbox,
    profile,
    target,
    output: type,
    strict: values.strict,
    expected: values.expect === undefined ? undefined : Number(values.expect),
  });
  if (plan.report.summary.blocked) process.exitCode = 2;
  const status =
    values.approve === undefined
      ? "preview"
      : await publish(target, plan.render(values.approve));
  return {
    status,
    ...plan.report,
    ...(values.details ? { details: plan.details } : {}),
  };
}
