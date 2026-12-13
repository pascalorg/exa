import { z } from "zod";
import {
  checkRows,
  count,
  ensure,
  ExaError,
  fingerprint,
  formatSchema,
  MAX_BYTES,
  MAX_ROWS,
  recipeSchema,
  rename,
  sha,
  sourceName,
  validate,
  type Format,
  type Recipe,
  type Row,
} from "./contracts.js";
import { docker, type Sandbox } from "./sandbox.js";

const digest = z.string().regex(/^[0-9a-f]{64}$/);
const pageSchema = z.strictObject({
  format: formatSchema,
  sha256: digest,
  rows: z.array(z.unknown()).max(MAX_ROWS),
});
const contentSchema = z.strictObject({
  version: z.literal(1),
  source: sourceName,
  recipe: recipeSchema,
  expected: count.nullable(),
  pages: z.array(pageSchema).min(1).max(100),
});
const archiveSchema = contentSchema.extend({ sha256: digest });
export type Archive = z.infer<typeof archiveSchema>;
type Page = z.infer<typeof pageSchema>;
export type Checkpoint = {
  binding: string;
  pages: Page[];
  seen: string[];
  cursor: string;
  bytes: number;
};
export interface SourcePage {
  /** Verified by the host against the actual session, independently of row content. */
  scope: string;
  format: Format;
  body: string;
  next: string | null;
}
export interface CaptureOptions {
  source: string;
  recipe?: Recipe;
  expected?: number;
  read: (cursor: string | null) => Promise<SourcePage>;
  sandbox?: Sandbox;
  resume?: Checkpoint;
  checkpoint?: (state: Checkpoint) => Promise<void>;
}

function validId(value: unknown): value is string | number {
  return (
    (typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= 1024) ||
    Number.isSafeInteger(value)
  );
}

// All readers, including import, rebuild the same index from source-native rows.
// No cached "complete" flag from a supplied file is ever trusted.
export function inspect(input: unknown) {
  const archive = validate(archiveSchema, input, "invalid-archive");
  const { sha256, ...content } = archive;
  const { pages, recipe, expected, source } = content;
  let observed = 0;
  for (const page of pages) {
    checkRows(page.rows);
    observed += page.rows.length;
    ensure(observed <= MAX_ROWS, "row-limit");
  }
  ensure(fingerprint(content) === sha256, "archive-changed");
  const records = new Map<string | number, Row>();
  const fields = new Map<string, Set<string>>();
  const issues = new Map<string, number>();
  const flag = (reason: string) =>
    issues.set(reason, (issues.get(reason) ?? 0) + 1);
  let overlaps = 0;
  for (const page of pages) {
    for (const original of page.rows as Row[]) {
      const row = structuredClone(rename(original, recipe.aliases));
      const id = row[recipe.id];
      ensure(validId(id), "invalid-id");
      const existing = records.get(id);
      if (existing) {
        if (fingerprint(existing) !== fingerprint(row)) flag("conflicting-id");
        else overlaps++;
        continue;
      }
      records.set(id, row);
      for (const key of recipe.required) {
        const value = row[key];
        if (
          !Object.hasOwn(row, key) ||
          value == null ||
          (typeof value === "string" && !value.trim())
        )
          flag("missing-field");
      }
      for (const [key, value] of Object.entries(row)) {
        if (!fields.has(key)) fields.set(key, new Set());
        fields
          .get(key)!
          .add(
            value === null
              ? "null"
              : Array.isArray(value)
                ? "array"
                : typeof value,
          );
      }
      ensure(fields.size <= 512, "field-limit");
    }
  }
  for (const row of records.values()) {
    for (const key of recipe.references) {
      const ref = Object.hasOwn(row, key) ? row[key] : null;
      if (ref == null || ref === "") continue;
      for (const target of Array.isArray(ref) ? ref : [ref]) {
        if (!validId(target)) flag("invalid-reference");
        else if (!records.has(target)) flag("dangling-reference");
      }
    }
  }
  if (expected !== null && records.size !== expected) flag("count-mismatch");
  const coverage = issues.size
    ? "partial"
    : expected === null
      ? "unknown"
      : "count-matched";
  const summary = {
    version: 1,
    source,
    sha256,
    pages: pages.length,
    records: records.size,
    overlaps,
    expected,
    coverage,
    issues: Object.fromEntries(issues),
    fields: fields.size,
  };
  const schema = Object.fromEntries(
    [...fields].map(([key, types]) => [key, [...types].sort()]),
  );
  return { summary, schema, records };
}

export async function capture(options: CaptureOptions): Promise<Archive> {
  const source = validate(sourceName, options.source, "invalid-source");
  const recipe = validate(recipeSchema, options.recipe ?? {}, "invalid-recipe");
  const expected =
    options.expected === undefined
      ? null
      : validate(count, options.expected, "invalid-count");
  const sandbox = options.sandbox ?? docker();
  const binding = fingerprint({ version: 1, source, recipe, expected });
  // Checkpoints belong in the host's private, tenant-bound session store.
  // Opaque continuation tokens never enter the portable archive.
  const state = options.resume && structuredClone(options.resume);
  ensure(!state || state.binding === binding, "checkpoint-mismatch");
  const pages = state?.pages ?? [];
  const seen = new Set(state?.seen);
  let cursor = state?.cursor ?? null;
  let bytes = state?.bytes ?? 0;
  let totalRows = pages.reduce((n, p) => n + p.rows.length, 0);
  do {
    ensure(pages.length < 100, "page-limit");
    let page: SourcePage;
    try {
      page = await options.read(cursor);
    } catch (error) {
      if (
        error instanceof ExaError &&
        ["reauthorize", "rate-limited", "expired-cursor"].includes(error.code)
      )
        throw error;
      throw new ExaError("source-failed");
    }
    ensure(page.scope === source, "scope-changed");
    ensure(
      typeof page.body === "string" && page.body.isWellFormed(),
      "invalid-body",
    );
    const format = validate(formatSchema, page.format, "invalid-format");
    const { body, next } = page;
    bytes += Buffer.byteLength(body);
    ensure(bytes <= MAX_BYTES, "capture-limit");
    ensure(
      next === null ||
        (typeof next === "string" && next.length > 0 && next.length <= 4096),
      "invalid-cursor",
    );
    if (next !== null) {
      ensure(!seen.has(sha(next)), "cursor-cycle");
      seen.add(sha(next));
    }
    const parsed = await sandbox.parse(format, body);
    checkRows(parsed);
    const rows = structuredClone(parsed);
    totalRows += rows.length;
    ensure(totalRows <= MAX_ROWS, "row-limit");
    ensure(rows.length || (pages.length === 0 && next === null), "empty-page");
    pages.push({ format, sha256: sha(body), rows });
    cursor = next;
    if (cursor !== null && options.checkpoint) {
      await options.checkpoint(
        structuredClone({ binding, pages, seen: [...seen], cursor, bytes }),
      );
    }
  } while (cursor !== null);
  const content = { version: 1 as const, source, recipe, expected, pages };
  return sealArchive(content);
}

export function sealArchive(content: Omit<Archive, "sha256">): Archive {
  const archive = { ...content, sha256: fingerprint(content) };
  ensure(
    Buffer.byteLength(JSON.stringify(archive)) <= MAX_BYTES * 2,
    "archive-limit",
  );
  inspect(archive);
  return archive;
}
