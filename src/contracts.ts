import { createHash } from "node:crypto";
import { z } from "zod";

export class ExaError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export function ensure(ok: unknown, code: string): asserts ok {
  if (!ok) throw new ExaError(code);
}

export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_ROWS = 50_000;
export type Row = Record<string, unknown>;
export const field = z
  .string()
  .min(1)
  .max(160)
  .refine(
    (s) =>
      s.isWellFormed() &&
      !["__proto__", "constructor", "prototype"].includes(s) &&
      !/[\p{Cc}\p{Cf}]/u.test(s),
  );
export const mapping = z.record(field, field);
export const recipeSchema = z.strictObject({
  id: field.default("id"),
  required: z.array(field).default([]),
  references: z.array(field).default([]),
  aliases: mapping.default({}),
});
export type Recipe = z.input<typeof recipeSchema>;
export type Mapping = Record<string, string>;
export const formatSchema = z.enum(["json", "csv", "html", "tsv", "jsonl"]);
export type Format = z.infer<typeof formatSchema>;
export const sourceName = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/);
export const count = z.number().int().min(0).max(MAX_ROWS);

export function validate<T>(
  schema: z.ZodType<T>,
  value: unknown,
  code: string,
): T {
  const result = schema.safeParse(value);
  ensure(result.success, code);
  return result.data;
}

// Sort object keys for reproducible fingerprints. Array order is significant.
export function stable(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
export function sha(input: string | Buffer) {
  return createHash("sha256").update(input).digest("hex");
}
export function fingerprint(value: unknown) {
  return sha(stable(value));
}

function checkValue(x: unknown, depth = 0) {
  ensure(depth <= 32, "depth-limit");
  if (x && typeof x === "object") {
    const array = Array.isArray(x);
    const prototype = Object.getPrototypeOf(x);
    ensure(
      array || prototype === Object.prototype || prototype === null,
      "invalid-value",
    );
    const entries = Object.entries(x);
    if (array)
      ensure(
        entries.length === x.length &&
          entries.every(([k], i) => k === String(i)),
        "invalid-value",
      );
    ensure(array || entries.length <= 512, "field-limit");
    for (const [key, v] of entries) {
      if (!array) validate(field, key, "unsafe-field");
      checkValue(v, depth + 1);
    }
  } else {
    ensure(
      x === null ||
        (typeof x === "string" && x.isWellFormed()) ||
        typeof x === "boolean" ||
        (typeof x === "number" &&
          Number.isFinite(x) &&
          !Object.is(x, -0) &&
          Math.abs(x) <= Number.MAX_SAFE_INTEGER),
      "invalid-value",
    );
  }
}
export function checkRows(rows: unknown): asserts rows is Row[] {
  ensure(Array.isArray(rows) && rows.length <= MAX_ROWS, "invalid-rows");
  for (const row of rows) {
    ensure(
      row && typeof row === "object" && !Array.isArray(row),
      "invalid-row",
    );
    checkValue(row);
  }
}
export function rename(row: Row, names: Mapping): Row {
  const entries = Object.entries(row).map(
    ([k, v]) => [Object.hasOwn(names, k) ? names[k]! : k, v] as const,
  );
  const mapped = Object.fromEntries(entries);
  ensure(Object.keys(mapped).length === entries.length, "field-collision");
  return mapped;
}
