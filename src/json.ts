import { visit } from "jsonc-parser";

function check(ok: unknown): asserts ok {
  if (!ok) throw new SyntaxError("invalid-json");
}

// Compare decimal values on both sides of a JSON number round trip. Accept
// equivalent notation (12.30 and 1.23e1), reject unrepresentable precision.
function decimal(text: string) {
  const [mantissa, exponent = "0"] = text.toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa!.replace("-", "").split(".");
  const digits = (whole + fraction).replace(/^0+/, "");
  if (!digits) return "0";
  let end = digits.length;
  while (digits[end - 1] === "0") end--;
  return (
    digits.slice(0, end) +
    "e" +
    (Number(exponent) - fraction.length + digits.length - end)
  );
}

export function parseJSON(body: string, quantitiesOnly = false) {
  // Keep the original FHIR decimal token, including significant trailing zeros.
  const quantities = new Map<number, string>();
  // JSON.parse silently resolves duplicate properties and rounds large IDs.
  const keys: Set<string>[] = [];
  let depth = 0;
  visit(body, {
    onArrayBegin() {
      check(++depth <= 64);
    },
    onArrayEnd() {
      depth--;
    },
    onObjectBegin() {
      check(++depth <= 64);
      keys.push(new Set());
    },
    onObjectEnd() {
      depth--;
      keys.pop();
    },
    onObjectProperty(key) {
      const current = keys.at(-1)!;
      check(!current.has(key));
      current.add(key);
    },
    onLiteralValue(value, offset, length, _line, _column, path) {
      if (quantitiesOnly && typeof value === "number") {
        const p = path();
        if (
          p.length === 5 &&
          p[0] === "entry" &&
          typeof p[1] === "number" &&
          p[2] === "resource" &&
          p[3] === "valueQuantity" &&
          p[4] === "value"
        ) {
          const token = body.slice(offset, offset + length);
          check(
            /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(token) && token.length <= 64,
          );
          quantities.set(p[1], token);
          return;
        }
      }
      if (typeof value !== "number") return;
      check(
        Number.isFinite(value) &&
          Math.abs(value) <= Number.MAX_SAFE_INTEGER &&
          !Object.is(value, -0),
      );
      check(
        decimal(body.slice(offset, offset + length)) === decimal(String(value)),
      );
    },
  });
  const rows = JSON.parse(body);
  if (quantitiesOnly) {
    check(Array.isArray(rows?.entry));
    for (const [i, entry] of rows.entry.entries()) {
      const q = entry?.resource?.valueQuantity;
      if (q && Object.hasOwn(q, "value")) {
        check(quantities.has(i));
        q.value = quantities.get(i);
      }
    }
  }
  return rows;
}
