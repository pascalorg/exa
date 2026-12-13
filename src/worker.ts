// This program runs inside the disposable parser container. No URL loading,
// browser session, destination path, or user-supplied code crosses this boundary.
import { readFileSync } from "node:fs";
import {
  parse as parseHtml,
  type DefaultTreeAdapterTypes as Tree,
} from "parse5";
import { parse } from "csv-parse/sync";
import { parseJSON } from "./json.js";

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("invalid page");
}

function table(body: string) {
  const rows: string[][] = [];
  let tables = 0;
  function visit(node: Tree.Node, depth = 0): string {
    check(depth < 128);
    if ("value" in node) return node.value;
    if (!("childNodes" in node)) return "";
    if ("tagName" in node) {
      const name = node.tagName;
      if (["script", "style", "template"].includes(name)) return "";
      check(!["form", "input", "select", "textarea"].includes(name));
      if (name === "table") tables++;
      if (name === "br") return "\n";
      if (name === "tr") {
        const cells = node.childNodes.filter(
          (c): c is Tree.Element => "tagName" in c,
        );
        check(
          cells.length &&
            cells.every(
              (c) =>
                c.tagName === (rows.length ? "td" : "th") &&
                !c.attrs.some((a) => ["rowspan", "colspan"].includes(a.name)),
            ),
        );
        rows.push(cells.map((c) => visit(c, depth + 1)));
        return "";
      }
    }
    let result = "",
      afterBlock = false;
    for (const child of node.childNodes) {
      const block =
        "tagName" in child && ["p", "div", "li"].includes(child.tagName);
      const text = visit(child, depth + 1);
      if (!text) continue;
      if (
        (block || afterBlock) &&
        result &&
        !result.endsWith("\n") &&
        !text.startsWith("\n")
      )
        result += "\n";
      result += text;
      afterBlock = block;
    }
    return result;
  }
  visit(parseHtml(body));
  check(tables === 1);
  return rows;
}

function extract(format: string, body: string) {
  body = body.replace(/^\uFEFF/, "");
  if (["json", "document", "quantity"].includes(format)) {
    const doc = parseJSON(body, format === "quantity");
    if (format !== "json") return [{ document: doc }];
    check(Array.isArray(doc));
    return doc;
  }
  if (format === "jsonl")
    return body
      .trimEnd()
      .split(/\r?\n/)
      .map((line) => {
        check(line.trim().length > 0);
        return parseJSON(line);
      });
  const matrix: string[][] =
    format === "html"
      ? table(body)
      : parse(body, {
          delimiter: format === "tsv" ? "\t" : ",",
          record_delimiter: ["\r\n", "\r", "\n"],
          skip_empty_lines: true,
        });
  const headers = matrix.shift()?.map((h) => h.trim());
  check(
    headers?.length &&
      headers.every(Boolean) &&
      new Set(headers).size === headers.length,
  );
  return matrix.map((cells) => {
    check(cells.length === headers.length);
    return Object.fromEntries(headers.map((key, i) => [key, cells[i]]));
  });
}

try {
  const { format, body } = JSON.parse(readFileSync(0, "utf8"));
  process.stdout.write(JSON.stringify(extract(format, body)));
} catch {
  process.exitCode = 2;
}
