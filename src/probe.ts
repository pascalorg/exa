import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { extname } from "node:path";
import { ensure, MAX_BYTES } from "./contracts.js";

// A bounded signature hint only. Never unpack, execute or follow a reference.
// A positive hint still requires a matching profile and a successful preview.
export async function probe(path: string) {
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await file.stat();
    ensure(stat.isFile(), "invalid-file");
    const bytes = Buffer.alloc(8192);
    const { bytesRead } = await file.read(bytes);
    const head = bytes.subarray(0, bytesRead);
    const text = head.toString("utf8").trimStart();
    const ext = extname(path).toLowerCase();
    const signature = head.subarray(0, 8).toString("hex");
    const hint =
      head.subarray(0, 16).toString("ascii") === "SQLite format 3\0"
        ? "sqlite"
        : signature === "d0cf11e0a1b11ae1"
          ? "compound-document"
          : /^(504b0304|504b0506|504b0708)/.test(signature)
            ? "zip"
            : signature.startsWith("1f8b")
              ? "gzip"
              : signature.startsWith("25504446")
                ? "pdf"
                : /^(OFXHEADER:|<OFX[>\s])/i.test(text)
                  ? "ofx"
                  : /^ISO-10303-21;/.test(text)
                    ? "step-physical-file"
                    : /^<\?xml|^<HealthData[>\s]/.test(text)
                      ? "xml"
                      : head.includes(0)
                        ? "binary"
                        : /^[\[{]/.test(text)
                          ? ext === ".jsonl"
                            ? "jsonl"
                            : "json"
                          : /<table[>\s]/i.test(text)
                            ? "html"
                            : text.split("\n", 1)[0]?.includes("\t")
                              ? "tsv"
                              : text.split("\n", 1)[0]?.includes(",")
                                ? "csv"
                                : "unknown";
    const knownFormat = ["csv", "jsonl", "json", "html", "tsv"].includes(hint);
    const action = !knownFormat
      ? "preserve-original-and-use-native-reader"
      : stat.size > MAX_BYTES
        ? "use-bounded-reader"
        : ext !== "." + hint
          ? "verify-format"
          : "preview-with-reviewed-profile";
    return { bytes: stat.size, hint, action };
  } finally {
    await file.close();
  }
}
