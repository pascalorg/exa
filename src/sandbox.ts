import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import {
  checkRows,
  ensure,
  ExaError,
  MAX_BYTES,
  type Format,
  type Row,
} from "./contracts.js";

export interface Sandbox {
  parseDocument?(body: string, preserveQuantities?: boolean): Promise<unknown>;
  parse(format: Format, body: string): Promise<Row[]>;
}
export const image =
  "node@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4";

// Stream the trusted parser first, followed by a separate JSON payload. Neither
// local nor remote Docker needs access to the host filesystem.
const bootstrap = `
const fs=require("node:fs");
const code=Buffer.alloc(Number(process.argv[1]));
for(let i=0;i<code.length;) {
  const n=fs.readSync(0,code,i,code.length-i);
  if(!n) process.exit(1);
  i+=n;
}
fs.writeFileSync("/tmp/parser.cjs",code);
require("/tmp/parser.cjs");
`;
function daemon(context?: string) {
  if (context === undefined) return ["--host", "unix:///var/run/docker.sock"];
  ensure(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(context), "invalid-context");
  return ["--context", context];
}
export function docker(
  options: { context?: string; memoryMiB?: number; seconds?: number } = {},
): Sandbox {
  const { context, memoryMiB = 256, seconds = 15 } = options;
  ensure(
    Number.isInteger(memoryMiB) && memoryMiB >= 128 && memoryMiB <= 1024,
    "invalid-memory",
  );
  ensure(
    Number.isInteger(seconds) && seconds > 0 && seconds <= 120,
    "invalid-timeout",
  );
  const target = daemon(context);
  async function parsePage(
    format: Format | "document" | "quantity",
    body: string,
  ) {
    ensure(typeof body === "string" && body.isWellFormed(), "invalid-body");
    ensure(Buffer.byteLength(body) <= MAX_BYTES, "page-limit");
    const parser = readFileSync(new URL("./parser.cjs", import.meta.url));
    const args = [
      ...target,
      "run",
      "--rm",
      "-i",
      "--pull=never",
      "--network=none",
      "--read-only",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
      "--user=node",
      "--pids-limit=32",
      "--cpus=1",
      "--memory=" + memoryMiB + "m",
      "--tmpfs=/tmp:rw,noexec,nosuid,size=8m",
      image,
      "timeout",
      String(seconds),
      "node",
      "-e",
      bootstrap,
      String(parser.length),
    ];
    const result = await new Promise<string>((resolve, reject) => {
      const child = execFile(
        "docker",
        args,
        {
          maxBuffer: MAX_BYTES,
          timeout: (seconds + 10) * 1000,
          encoding: "utf8",
        },
        (error, stdout) => {
          if (!error) return resolve(stdout);
          reject(
            new ExaError(
              error.code === 2
                ? "invalid-page"
                : error.code === 125 || error.code === "ENOENT"
                  ? "sandbox-unavailable"
                  : "sandbox-limit",
            ),
          );
        },
      );
      child.stdin!.on("error", () => {}); // Early exit is handled by the callback.
      child.stdin!.write(parser);
      child.stdin!.end(JSON.stringify({ format, body }));
    });
    const rows: unknown = JSON.parse(result);
    checkRows(rows);
    return rows;
  }
  return {
    parse: parsePage,
    async parseDocument(body, preserveQuantities = false) {
      const rows = await parsePage(
        preserveQuantities ? "quantity" : "document",
        body,
      );
      ensure(
        rows.length === 1 && Object.hasOwn(rows[0]!, "document"),
        "invalid-page",
      );
      return rows[0]!.document;
    },
  };
}
export async function setup(context?: string) {
  await promisify(execFile)("docker", [
    ...daemon(context),
    "pull",
    image,
  ]).catch(() => {
    throw new ExaError("sandbox-unavailable");
  });
}
