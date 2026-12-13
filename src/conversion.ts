import { inspect, type Archive } from "./archive.js";
import {
  checkRows,
  ensure,
  ExaError,
  fingerprint,
  formatSchema,
  MAX_BYTES,
  sha,
  stable,
  validate,
  count,
  type Format,
  type Row,
} from "./contracts.js";
import {
  conversionProfile,
  checkEnvelope,
  checkDomain,
  get,
  type ConversionProfile,
  type ProfileName,
} from "./profiles.js";
import { docker, type Sandbox } from "./sandbox.js";
import { transform } from "./transforms.js";

export type ConversionOptions = {
  profile: ProfileName | ConversionProfile;
  target: string;
  output: "jsonl" | "json" | "csv";
  expected?: number;
  strict?: boolean;
  sandbox?: Sandbox;
} & (
  | { archive: Archive; format?: never; body?: never }
  | { format: Format; body: string; archive?: never }
);

async function loadRows(
  options: ConversionOptions,
  profile: ConversionProfile,
) {
  const clinical = profile.name === "fhir-observations";
  if (options.archive !== undefined) {
    ensure(
      options.format === undefined && options.body === undefined,
      "ambiguous-source",
    );
    ensure(!clinical, "original-required");
    const { summary, records } = inspect(options.archive);
    ensure(summary.coverage !== "partial", "partial-archive");
    return {
      rows: [...records.values()],
      inputHash: summary.sha256,
      known: summary.expected,
    };
  }
  const sandbox = options.sandbox ?? docker();
  const format = validate(formatSchema, options.format, "invalid-format");
  const original = options.body;
  ensure(
    typeof original === "string" && original.isWellFormed(),
    "invalid-body",
  );
  const body = original.replace(/^\uFEFF/, "");
  ensure(Buffer.byteLength(body) <= MAX_BYTES, "capture-limit");
  let doc: unknown;
  if (format === "json") {
    ensure(sandbox.parseDocument, "document-parser-required");
    doc = await sandbox.parseDocument(body, clinical);
  } else {
    ensure(!profile.items && !clinical, "wrong-format");
    doc = await sandbox.parse(format, body);
  }
  const rows = get(doc, profile.items);
  ensure(Array.isArray(rows), "missing-collection");
  checkRows(rows);
  checkEnvelope(profile.name, doc, rows.length);
  return { rows, inputHash: sha(original), known: null, doc };
}

const escapeKey = (k: string) => k.replaceAll("~", "~0").replaceAll("/", "~1");
function lossCounter(profile: ConversionProfile) {
  const used = new Set(Object.values(profile.fields).map((f) => f.from));
  const paths = new Map<string, number>();
  let omitted = 0;
  function walk(value: unknown, path: string, envelope = false) {
    if (envelope ? path === profile.items : used.has(path)) return;
    if (
      value !== null &&
      typeof value === "object" &&
      Object.keys(value).length
    ) {
      for (const [key, item] of Object.entries(value)) {
        walk(item, path + "/" + escapeKey(key), envelope);
      }
      return;
    }
    omitted++;
    const key = (envelope ? "envelope" : "item") + path;
    if (paths.size < 100 || paths.has(key))
      paths.set(key, (paths.get(key) ?? 0) + 1);
  }
  return {
    walk,
    details: () => ({
      omitted,
      paths: Object.fromEntries(paths),
      capped: omitted > [...paths.values()].reduce((a, b) => a + b, 0),
    }),
  };
}

function csvCell(v: unknown, numeric: boolean) {
  const s = v == null ? "" : typeof v === "object" ? stable(v) : String(v);
  // Quote all cells. Reject formula-like text rather than editing source text.
  ensure(
    !/^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(s) ||
      (numeric && /^-\d+(\.\d+)?$/.test(s)),
    "csv-formula",
  );
  ensure(!/^[\t\r\n]/.test(s) && !s.includes("\0"), "csv-control");
  return '"' + s.replaceAll('"', '""') + '"';
}

/** Preview a deterministic projection. The private renderer closes over the exact
 * reviewed bytes. Neither the approval nor the bytes belong in agent context. */
export async function prepareConversion(options: ConversionOptions) {
  const { target, output, strict = false } = options;
  ensure(
    typeof target === "string" && target.trim() && target.length <= 4096,
    "invalid-target",
  );
  ensure(["jsonl", "json", "csv"].includes(output), "invalid-output");
  ensure(typeof strict === "boolean", "invalid-strict");
  const expected =
    options.expected === undefined
      ? undefined
      : validate(count, options.expected, "invalid-count");
  const profile = conversionProfile(options.profile);
  const { rows, inputHash, known, doc } = await loadRows(options, profile);
  const columns = Object.entries(profile.fields);
  const loss = lossCounter(profile);
  if (doc !== undefined && profile.items) loss.walk(doc, "", true);
  const ids = new Set();
  const issues = new Map<string, number>();
  const samples: { record: number; issue: string; field?: string }[] = [];
  const changes: Record<string, number> = Object.create(null);
  const lines: string[] = [];
  let size = 0;
  const issue = (code: string) => issues.set(code, (issues.get(code) ?? 0) + 1);
  if (expected !== undefined && expected !== rows.length)
    issue("count-mismatch");
  if (rows.length === 0 && expected !== 0 && known !== 0)
    issue("empty-collection");
  for (const [i, row] of rows.entries()) {
    let field: string | undefined;
    try {
      loss.walk(row, "");
      checkDomain(profile.name, row);
      let projected = 0;
      const result: Row = Object.create(null);
      for (const [name, rule] of columns) {
        field = name;
        const value = transform(row, rule);
        // CSV would silently conflate missing, null and empty text.
        if (strict && output === "csv")
          ensure(value != null, "csv-nullability");
        if (value === undefined) continue;
        // Bound repeated projections of the same large subtree before
        // serializing a potentially amplified result.
        projected += Buffer.byteLength(JSON.stringify(value));
        ensure(projected + size <= 2 * MAX_BYTES, "output-limit");
        result[name] = value;
        if (value !== get(row, rule.from))
          changes[name] = (changes[name] ?? 0) + 1;
      }
      field = "id";
      ensure(!ids.has(result.id), "duplicate-id");
      ids.add(result.id);
      const line =
        output === "csv"
          ? columns
              .map(([name, rule]) => {
                field = name;
                return csvCell(
                  result[name],
                  ["decimal", "toMinor", "fromMinor", "feetToMetres"].includes(
                    rule.as,
                  ),
                );
              })
              .join(",")
          : stable(result);
      size += Buffer.byteLength(line) + 2;
      ensure(size <= 2 * MAX_BYTES, "output-limit");
      lines.push(line);
    } catch (error) {
      if (!(error instanceof ExaError) || error.code === "output-limit")
        throw error;
      issue(error.code);
      if (samples.length < 10)
        samples.push({ record: i + 1, issue: error.code, field });
    }
  }
  const { omitted, paths, capped } = loss.details();
  if (strict && omitted) issue("unmapped-values");
  const blocked = issues.size > 0;
  const content = blocked
    ? ""
    : output === "json"
      ? "[" + lines.join(",") + "]\n"
      : output === "csv"
        ? [columns.map(([k]) => csvCell(k, false)).join(","), ...lines].join(
            "\r\n",
          ) + "\r\n"
        : lines.map((line) => line + "\n").join("");
  ensure(Buffer.byteLength(content) <= 2 * MAX_BYTES, "output-limit");
  const summary = {
    profile: profile.name,
    records: rows.length,
    validRows: lines.length,
    expected: expected ?? known,
    omittedValues: omitted,
    issues: Object.fromEntries(issues),
    blocked,
    output,
    warnings: [
      ...(omitted ? ["original-only-fields"] : []),
      ...(output === "csv" ? ["csv-types-and-nullability"] : []),
    ],
  };
  const plan = {
    version: 1,
    target,
    profileHash: fingerprint(profile),
    inputHash,
    outputHash: blocked ? null : sha(content),
    strict,
    summary,
  };
  const approval = blocked ? null : fingerprint(plan);
  return {
    report: { ...plan, approval, changes, samples },
    details: { omitted: paths, capped, fields: profile.fields },
    render(approved: string) {
      ensure(!blocked, "conversion-blocked");
      ensure(approved === approval, "approval-required");
      return content;
    },
  };
}
