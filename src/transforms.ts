import { ensure, type Row } from "./contracts.js";
import { get, type Column } from "./profiles.js";

function decimal(value: unknown) {
  ensure(
    typeof value === "string" &&
      value.length <= 64 &&
      /^-?\d+(?:\.\d+)?$/.test(value),
    "invalid-decimal",
  );
  return value;
}

function scale(code: unknown) {
  ensure(
    typeof code === "string" && /^(USD|EUR|GBP|CAD|AUD|JPY)$/i.test(code),
    "unsupported-currency",
  );
  return code.toUpperCase() === "JPY" ? 0 : 2;
}
function integer(value: unknown) {
  if (typeof value === "number")
    ensure(Number.isSafeInteger(value), "invalid-integer");
  else
    ensure(
      typeof value === "string" && value.length <= 64 && /^-?\d+$/.test(value),
      "invalid-integer",
    );
  return BigInt(value);
}
function fixed(units: bigint, places: number) {
  const s = (units < 0n ? -units : units).toString().padStart(places + 1, "0");
  return (
    (units < 0n ? "-" : "") +
    (places ? s.slice(0, -places) + "." + s.slice(-places) : s)
  );
}

function calendar(value: string) {
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(value), "invalid-date");
  const ms = Date.parse(value + "T00:00:00Z");
  ensure(
    Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value,
    "invalid-date",
  );
  return value;
}

function utc(value: string) {
  calendar(value.slice(0, 10));
  ensure(
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(
      value,
    ) && !value.endsWith("-00:00"),
    "invalid-instant",
  );
  return new Date(value).toISOString();
}

export function transform(row: Row, rule: Column) {
  const v = get(row, rule.from, "field");
  if (v === null || v === undefined) {
    ensure(rule.optional, "missing-field");
    return v;
  }
  switch (rule.as) {
    case "id":
      ensure(
        typeof v === "string" && v.trim() && v.length <= 1024,
        "invalid-id",
      );
      return v;
    case "text":
      ensure(
        typeof v === "string" && (rule.optional || v.trim()),
        "invalid-text",
      );
      return v;
    case "json":
      return v;
    case "boolean":
      if (v === "true" || v === "false") return v === "true";
      ensure(typeof v === "boolean", "invalid-boolean");
      return v;
    case "date":
      ensure(typeof v === "string", "invalid-date");
      return calendar(v);
    case "utc":
      ensure(typeof v === "string", "invalid-instant");
      return utc(v);
    case "epochSeconds":
    case "epochMillis": {
      const ms = integer(v) * (rule.as === "epochSeconds" ? 1000n : 1n);
      ensure(ms >= -62135596800000n && ms <= 253402300799999n, "invalid-epoch");
      return new Date(Number(ms)).toISOString();
    }
    case "decimal":
      return decimal(v);
    case "feetToMetres": {
      const feet = decimal(v);
      ensure(!feet.startsWith("-"), "negative-length");
      const parts = feet.split(".");
      const metres = fixed(
        BigInt(parts.join("")) * 3048n,
        4 + (parts[1]?.length ?? 0),
      );
      return metres.replace(/0+$/, "").replace(/\.$/, "");
    }
    case "currency":
      scale(v);
      return (v as string).toUpperCase();
    case "toMinor": {
      const digits = scale(get(row, rule.currency!));
      const [whole, fraction = ""] = decimal(v).split(".");
      ensure(fraction.length <= digits, "excess-precision");
      return BigInt(whole + fraction.padEnd(digits, "0")).toString();
    }
    case "fromMinor":
      return fixed(integer(v), scale(get(row, rule.currency!)));
  }
}
