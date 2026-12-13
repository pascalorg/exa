import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm, stat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareConversion, profiles, capture } from "@pascal-app/exa-tools";

const fixture = (name) => readFile("examples/conversion/" + name, "utf8");
const inputs = {
  "hubspot-contacts": "crm.json",
  "fhir-observations": "fhir.json",
  "bank-statement": "bank.csv",
  "stripe-charges": "stripe.json",
  "revit-schedule": "revit-schedule.csv",
  "vercel-deployments": "deployments.json",
  "activitystreams-notes": "social.json",
};
async function plan(profile, options = {}) {
  const file = inputs[profile] ?? "crm.json";
  return prepareConversion({
    ...("archive" in options
      ? {}
      : { format: file.split(".").pop(), body: await fixture(file) }),
    target: "demo",
    output: "jsonl",
    profile,
    ...options,
  });
}
function output(p) {
  assert.equal(
    p.report.summary.blocked,
    false,
    JSON.stringify(p.report.summary.issues),
  );
  return p
    .render(p.report.approval)
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}
test("the catalog covers all fixture scenarios and resolves each companion skill", async () => {
  assert.deepEqual(
    profiles()
      .map((p) => p.name)
      .sort(),
    Object.keys(inputs).sort(),
  );
  for (const { skill } of profiles()) {
    assert.match(
      await readFile("skills/" + skill + "/SKILL.md", "utf8"),
      new RegExp("^---\\nname: " + skill + "\\ndescription: .+\\n---"),
    );
  }
});
test("bank decimal movement reconciles without merging similar purchases", async () => {
  const p = await plan("bank-statement");
  const rows = output(p);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["00001", "00002", "00003", "00004"],
  );
  assert.equal(
    rows.reduce((sum, row) => sum + BigInt(row.amountMinor), 0n),
    1n,
  );
  assert.equal(p.report.summary.omittedValues, 0);
  assert.doesNotMatch(JSON.stringify(p.report), /Café|Opening transfer|00002/);
});
test("Stripe minor units keep currencies, capture and refund separate", async () => {
  const [jpy, usd] = output(await plan("stripe-charges"));
  assert.deepEqual(
    [jpy.amount, jpy.currency, usd.amount, usd.captured, usd.refunded],
    ["1299", "JPY", "12.99", "12.99", "3.00"],
  );
  assert.equal(usd.createdAt, "2026-01-30T13:45:10.000Z");
  assert.equal(usd.live, false);
});
test("HubSpot contacts retain associations. Loss counts can be resolved with a custom profile", async () => {
  const p = await plan("hubspot-contacts");
  const rows = output(p);
  assert.equal(p.details.omitted["item/properties/custom_tier"], 2);
  assert.deepEqual(
    rows.flatMap((row) => row.associations.companies.results.map((r) => r.id)),
    ["501", "502", "501"],
  );
  const strict = await plan("hubspot-contacts", { strict: true });
  assert.equal(strict.report.approval, null);
  assert.throws(() => strict.render(p.report.approval), {
    code: "conversion-blocked",
  });
  const custom = await plan(JSON.parse(await fixture("custom.json")), {
    strict: true,
  });
  assert.equal(output(custom)[0].tier, "partner");
  assert.equal(custom.report.summary.omittedValues, 0);
});
test("Vercel preserves nulls and milliseconds", async () => {
  const [a, b] = output(await plan("vercel-deployments"));
  assert.equal(a.url, null);
  assert.equal(a.target, null);
  assert.equal(a.createdAt, "2026-01-31T23:59:59.123Z");
  assert.equal(a.projectId, b.projectId);
  assert.notEqual(a.id, b.id);
});
test("social notes preserve thread links, recipients, original HTML and attachment references", async () => {
  const [reply, root] = output(await plan("activitystreams-notes"));
  assert.equal(reply.inReplyTo, root.id);
  assert.equal(reply.content, "<p>Reply with a photo</p>");
  assert.equal(reply.attachments.length, 1);
  assert.deepEqual(reply.to, ["https://social.example/u/bo"]);
  assert.ok(root.id.endsWith("9007199254740994"));
});
test("Revit decimal lengths stay exact. Extra schedule fields are reported", async () => {
  const p = await plan("revit-schedule");
  assert.deepEqual(
    output(p).map((r) => r.lengthMetres),
    ["3.81", "2.4384", "1.2573"],
  );
  assert.deepEqual(p.details.omitted, {
    "item/Mark": 3,
    "item/Finish": 3,
    "item/Comments": 3,
  });
});
test("FHIR R4 keeps units, scale, original offsets and distinct instants", async () => {
  const body = (await fixture("fhir.json")).replace("36.7,", "36.700,");
  const p = await plan("fhir-observations", { body });
  const [a, b] = output(p);
  assert.equal(a.effectiveUtc, "2025-11-02T05:30:00.000Z");
  assert.equal(b.effectiveUtc, "2025-11-02T06:30:00.000Z");
  assert.equal(b.value, "36.700");
  assert.equal(b.unit, "Cel");
  assert.equal(b.effective, "2025-11-02T01:30:00-05:00");
  assert.doesNotMatch(
    JSON.stringify(p.report),
    /synthetic|8310-5|Patient|05:30/,
  );
});
test("FHIR comparisons and multiple coding systems cannot silently become scalar measurements", async () => {
  const original = JSON.parse(await fixture("fhir.json"));
  original.entry[0].resource.valueQuantity.comparator = "<";
  original.entry[1].resource.code.coding.push({ code: "other" });
  const p = await plan("fhir-observations", { body: JSON.stringify(original) });
  assert.equal(p.report.summary.issues["unsupported-observation"], 2);
  assert.equal(p.report.approval, null);
});
test("wrong scale, dates, duplicate IDs and unsupported currencies leave no writable output", async () => {
  const body =
    "id,amount,currency,posted\na,1.011,USD,2026-01-01\nb,-2,JPY,2026-02-29\nc,12,ZZZ,2026-03-01\nd,1,JPY,2026-02-28\nd,2,JPY,2026-02-28";
  const p = await plan("bank-statement", { body, expected: 7 });
  assert.deepEqual(p.report.summary.issues, {
    "count-mismatch": 1,
    "excess-precision": 1,
    "invalid-date": 1,
    "unsupported-currency": 1,
    "duplicate-id": 1,
  });
  assert.throws(() => p.render(null), { code: "conversion-blocked" });
});
test("obvious pagination gaps and numeric overflow fail before approval", async () => {
  const doc = JSON.parse(await fixture("crm.json"));
  doc.paging = { next: { after: "redacted" } };
  await assert.rejects(
    plan("hubspot-contacts", { body: JSON.stringify(doc) }),
    { code: "more-pages" },
  );
  await assert.rejects(
    plan("stripe-charges", { body: '[{"amount":9007199254740993}]' }),
    { code: "invalid-page" },
  );
});
test("custom profiles support JSON Pointer escapes and reject unsafe paths or operations", async () => {
  const fields = {
    id: { from: "/key", as: "id" },
    name: { from: "/a~1b/c~0d", as: "text" },
  };
  const custom = {
    version: 1,
    name: "unusual",
    items: "/wrapper/items",
    fields,
  };
  const body = '{"wrapper":{"items":[{"key":"a","a/b":{"c~d":"A"}}]}}';
  assert.equal(output(await plan(custom, { body }))[0].name, "A");
  for (const change of [
    { from: "/__proto__" },
    { from: "/x~2y" },
    { as: "eval" },
    { run: "do something" },
  ]) {
    await assert.rejects(
      plan(
        {
          ...custom,
          fields: { ...fields, name: { ...fields.name, ...change } },
        },
        { body },
      ),
      { code: "invalid-profile" },
    );
  }
});
test("CSV never interprets formula-like data, nested IDs remain quoted", async () => {
  const p = await plan("bank-statement", { output: "csv" });
  const text = p.render(p.report.approval);
  assert.ok(
    text.includes('"00002","2026-01-15","-1234","USD","Café, North Pier"\r\n'),
  );
  const attack = await plan("bank-statement", {
    output: "csv",
    body: (await fixture("bank.csv")).replace(
      "Equipment hire",
      " =HYPERLINK()",
    ),
  });
  assert.equal(attack.report.summary.issues["csv-formula"], 1);
  assert.equal(attack.report.approval, null);
});
test("a checked EXA archive can feed a projection without another network read", async () => {
  const body = await fixture("bank.csv");
  const options = {
    source: "bank",
    read: async () => ({ format: "csv", scope: "bank", body, next: null }),
  };
  const archive = await capture({ ...options, expected: 4 });
  assert.equal(output(await plan("bank-statement", { archive })).length, 4);
  await assert.rejects(
    plan("bank-statement", {
      archive: await capture({ ...options, expected: 5 }),
    }),
    { code: "partial-archive" },
  );
});
test("new text readers stay sandboxed and reject malformed lines", async () => {
  const profile = {
    version: 1,
    name: "plain",
    items: "",
    fields: { id: { from: "/id", as: "id" } },
  };
  assert.equal(
    output(
      await plan(profile, { format: "tsv", body: "id\tname\n001\tLuz" }),
    )[0].id,
    "001",
  );
  assert.equal(
    output(
      await plan(profile, {
        format: "jsonl",
        body: '{"id":"one"}\n{"id":"two"}\n',
      }),
    ).length,
    2,
  );
  await assert.rejects(
    plan(profile, { format: "jsonl", body: '{"id":"a","id":"b"}' }),
    { code: "invalid-page" },
  );
});
test("CLI preview, stale approval, idempotent publish and opaque-file routing", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "exa-convert-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const run = (status, ...args) => {
    const r = spawnSync(process.execPath, ["dist/cli.js", ...args], {
      encoding: "utf8",
    });
    assert.equal(r.status, status, r.stderr + r.stdout);
    return JSON.parse(status === 1 ? r.stderr : r.stdout);
  };
  const src = join(dir, "source.csv"),
    dest = join(dir, "output.jsonl");
  const args = ["convert", src, dest, "--profile", "bank-statement"];
  const input = await fixture("bank.csv");
  await writeFile(src, input);
  const first = run(0, ...args);
  assert.equal(first.status, "preview");
  await assert.rejects(stat(dest), { code: "ENOENT" });
  await writeFile(src, input + "\n");
  assert.equal(
    run(1, ...args, "--approve", first.approval).error,
    "approval-required",
  );
  assert.equal(
    run(
      1,
      "convert",
      src,
      dest + "2.jsonl",
      "--profile",
      "bank-statement",
      "--approve",
      first.approval,
    ).error,
    "approval-required",
  );
  const { approval } = run(0, ...args);
  assert.equal(run(0, ...args, "--approve", approval).status, "created");
  assert.equal(run(0, ...args, "--approve", approval).status, "unchanged");
  assert.equal((await stat(dest)).mode & 0o777, 0o600);
  assert.equal((await readFile(dest, "utf8")).trim().split("\n").length, 4);
  await writeFile(src, Buffer.from("504b03040000", "hex"));
  assert.equal(run(0, "probe", src).hint, "zip");
  assert.equal(
    run(0, "probe", src).action,
    "preserve-original-and-use-native-reader",
  );
});

test("installed skills load references and evaluation fixtures only from the catalog", async () => {
  const { skills } = await import("@pascal-app/exa-tools");
  const all = skills();
  assert.equal(all.length, 7);
  for (const { name, description } of all) {
    assert.ok(description.length > 0 && description.length <= 1024);
    const { instructions, references } = skills(name);
    assert.ok(instructions.length > 0);
    for (const [, file] of instructions.matchAll(/\]\(references\/([^)]+)\)/g))
      assert.ok(references[file], file);
  }
  assert.throws(() => skills("../README.md"), { code: "unknown-skill" });
  const { evals } = JSON.parse(
    await readFile("skills/convert-data/evals/evals.json", "utf8"),
  );
  for (const e of evals)
    for (const f of e.files) assert.ok((await stat(f)).isFile());
});
test("conversion MCP only exposes aggregate counts for a host-bound preview", async (t) => {
  const { conversionMcpServer } = await import("@pascal-app/exa-tools/mcp");
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { InMemoryTransport } =
    await import("@modelcontextprotocol/sdk/inMemory.js");
  const p = await plan(JSON.parse(await fixture("custom.json")), {
    target: "/private/path",
  });
  const server = conversionMcpServer(p.report);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "agent", version: "1" });
  await server.connect(a);
  await client.connect(b);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  assert.deepEqual(
    (await client.listTools()).tools.map((x) => x.name),
    ["exa_conversion_report"],
  );
  const reply = await client.callTool({
    name: "exa_conversion_report",
    arguments: {},
  });
  assert.equal(reply.structuredContent.profile, "custom");
  assert.equal(reply.structuredContent.records, 2);
  assert.doesNotMatch(
    JSON.stringify(reply),
    /private|tier|approval|Hash|Noémie|partner|target|10001/,
  );
});
test("wrong epoch units do not produce plausible timestamps", async () => {
  for (const [name, file, created] of [
    ["stripe-charges", "stripe.json", 1769903999123],
    ["vercel-deployments", "deployments.json", 1769903999],
  ]) {
    const doc = JSON.parse(await fixture(file));
    (doc.deployments ?? doc)[0].created = created;
    const p = await plan(name, { body: JSON.stringify(doc) });
    assert.equal(p.report.summary.issues["invalid-epoch"], 1);
    assert.equal(p.report.approval, null);
  }
});
test("a reviewed catalog profile is reusable and reserved names reject edits", async () => {
  const { conversionProfile } = await import("@pascal-app/exa-tools");
  const reviewed = conversionProfile("bank-statement");
  const body = await fixture("bank.csv");
  assert.equal(output(await plan(reviewed, { format: "csv", body })).length, 4);
  delete reviewed.fields.amountMinor;
  assert.throws(() => conversionProfile(reviewed), {
    code: "reserved-profile",
  });
});
test("the digest belongs to the bytes sent for parsing even if the caller updates its options", async () => {
  const { createHash } = await import("node:crypto");
  const input = await fixture("bank.csv");
  const request = {
    profile: "bank-statement",
    format: "csv",
    body: input,
    target: "preview",
    output: "json",
  };
  const pending = prepareConversion(request);
  request.body = "different";
  const p = await pending;
  assert.equal(
    p.report.inputHash,
    createHash("sha256").update(input).digest("hex"),
  );
});

test("SDK validates input and strict mode before calling a reader", async () => {
  let reads = 0;
  const sandbox = {
    async parse() {
      reads++;
      return [];
    },
  };
  for (const [options, code] of [
    [{ format: "xlsx" }, "invalid-format"],
    [{ body: 42 }, "invalid-body"],
    [{ strict: "false" }, "invalid-strict"],
  ]) {
    await assert.rejects(plan("bank-statement", { ...options, sandbox }), {
      code,
    });
  }
  assert.equal(reads, 0);
});

test("strict CSV rejects loss of null or missing values, while JSON preserves all three states", async () => {
  const profile = {
    version: 1,
    name: "directory",
    items: "",
    fields: {
      id: { from: "/id", as: "id" },
      email: { from: "/email", as: "text", optional: true },
    },
  };
  const rows = [{ id: "a", email: null }, { id: "b" }, { id: "c", email: "" }];
  const body = JSON.stringify(rows);
  const preview = await plan(profile, { body, output: "csv", strict: true });
  assert.equal(preview.report.summary.issues["csv-nullability"], 2);
  assert.equal(preview.report.summary.validRows, 1);
  assert.equal(preview.report.approval, null);
  assert.deepEqual(output(await plan(profile, { body, strict: true })), rows);
  const nonStrict = await plan(profile, { body, output: "csv" });
  assert.equal(nonStrict.report.summary.blocked, false);
  assert.ok(
    nonStrict.report.summary.warnings.includes("csv-types-and-nullability"),
  );
});

test("HubSpot malformed linked identities cannot silently pass through a JSON field", async () => {
  const crm = JSON.parse(await fixture("crm.json"));
  crm.results[0].associations.companies.results[1].id = " ";
  crm.results[1].associations.companies.results = [null];
  const p = await plan("hubspot-contacts", { body: JSON.stringify(crm) });
  assert.equal(p.report.summary.issues["invalid-associations"], 2);
  assert.equal(p.report.approval, null);
});

test("FHIR conflicting time representations and entry modifiers block scalar projection", async () => {
  const fhir = JSON.parse(await fixture("fhir.json"));
  fhir.entry[0].resource.effectivePeriod = { start: "2025-11-02" };
  fhir.entry[1].modifierExtension = [
    { url: "urn:synthetic", valueBoolean: true },
  ];
  const p = await plan("fhir-observations", { body: JSON.stringify(fhir) });
  assert.equal(p.report.summary.issues["unsupported-observation"], 2);
  assert.equal(p.report.approval, null);
});

test("optional nested fields distinguish changed structure from absent values", async () => {
  const profile = {
    version: 1,
    name: "people",
    items: "",
    fields: {
      id: { from: "/id", as: "id" },
      email: { from: "/contact/email", as: "text", optional: true },
    },
  };
  const rows = [
    { id: "one", contact: "private@example.test" },
    { id: "two", contact: [{ email: "private@example.test" }] },
    { id: "three" },
    { id: "four", contact: null },
    { id: "five", contact: { email: null } },
  ];
  const p = await plan(profile, { body: JSON.stringify(rows) });
  assert.equal(p.report.summary.issues["field-shape"], 2);
  assert.equal(p.report.summary.validRows, 3);
  assert.equal(p.report.approval, null);
  assert.deepEqual(
    p.report.samples.map((sample) => sample.field),
    ["email", "email"],
  );
  assert.doesNotMatch(JSON.stringify(p.report), /private@example/);
});

test("a raw file and an archive cannot silently compete for the same conversion", async () => {
  const archive = await capture({
    source: "contacts",
    read: async () => ({
      format: "json",
      scope: "contacts",
      body: '[{"id":"archive"}]',
      next: null,
    }),
  });
  await assert.rejects(
    prepareConversion({
      target: "private",
      output: "jsonl",
      profile: {
        version: 1,
        name: "plain",
        items: "",
        fields: { id: { from: "/id", as: "id" } },
      },
      archive,
      format: "json",
      body: '[{"id":"live"}]',
    }),
    { code: "ambiguous-source" },
  );
});
