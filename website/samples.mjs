import { prepareConversion, profiles } from "../dist/index.js";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

// Keep hosting static. Generate from the CLI only on a machine with the
// sandbox available. Refuse stale fixtures or mappings in a normal site build.
export const tierProfile = {
  name: "crm-with-tier",
  mapping: "examples/conversion/custom.json",
  example: "crm.json",
  expected: 2,
};
export const inventoryProfile = {
  name: "warehouse-stock",
  mapping: "examples/conversion/inventory-map.json",
  example: "inventory.csv",
  expected: 3,
  skill: "convert-data",
};
export function fingerprint({ name, example, mapping }) {
  return createHash("sha256")
    .update(readFileSync(mapping ?? "profiles/" + name + ".json"))
    .update(readFileSync("examples/conversion/" + example))
    .digest("hex");
}
if (process.argv.includes("--refresh")) {
  const samples = {};
  for (const profile of profiles()) {
    const raw = execFileSync(process.execPath, [
      "dist/cli.js",
      "demo",
      profile.name,
    ]);
    const { summary, example, omitted } = JSON.parse(raw);
    samples[profile.name] = {
      fingerprint: fingerprint(profile),
      summary,
      example,
      omitted,
    };
    console.log(profile.name, summary.records);
  }
  // These worked examples use custom mappings shipped with the package.
  for (const profile of [tierProfile, inventoryProfile]) {
    const plan = await prepareConversion({
      profile: JSON.parse(readFileSync(profile.mapping, "utf8")),
      body: readFileSync("examples/conversion/" + profile.example, "utf8"),
      format: profile.example.endsWith(".csv") ? "csv" : "json",
      output: "json",
      strict: true,
      expected: profile.expected,
      target: "demo",
    });
    if (!plan.report.approval)
      throw Error("Invalid mapping for " + profile.name);
    samples[profile.name] = {
      fingerprint: fingerprint(profile),
      summary: plan.report.summary,
      example: JSON.parse(plan.render(plan.report.approval)),
      omitted: plan.details.omitted,
    };
  }
  writeFileSync(
    "website/samples.json",
    JSON.stringify(samples, null, 2) + "\n",
  );
}
