// A destination owner supplies one mapping and an idempotent put operation.
// Run against the sample archive. The database opens only on an approved write.
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { preview, apply } from "@pascal-app/exa-tools";

const [file, approval] = process.argv.slice(2);
if (!file)
  throw new Error("Use node examples/onboarding.mjs ARCHIVE [APPROVAL]");
const archive = JSON.parse(await readFile(file, "utf8"));
const map = JSON.parse(
  await readFile(new URL("./crm.map.json", import.meta.url), "utf8"),
);
const path = join(await realpath("."), "contacts.sqlite");
const target = "demo-crm/v1/" + path;
const plan = preview(archive, target, map);
if (
  plan.writes.some(
    ({ data }) => typeof data.name !== "string" || !data.name.trim(),
  )
) {
  throw new Error("Every contact needs a name");
}
if (!approval) {
  const { writes, ...review } = plan;
  console.log(
    JSON.stringify(
      {
        ...review,
        approval: plan.summary.coverage === "partial" ? null : plan.approval,
      },
      null,
      2,
    ),
  );
} else {
  let db;
  process.umask(0o077);
  const destination = {
    target,
    async put({ key, revision, data }) {
      if (!db) {
        db = new DatabaseSync(path);
        db.exec("BEGIN IMMEDIATE");
        db.exec(
          "CREATE TABLE IF NOT EXISTS contacts (source_key TEXT PRIMARY KEY, revision TEXT NOT NULL, name TEXT NOT NULL, payload TEXT NOT NULL)",
        );
      }
      const previous = db
        .prepare("SELECT revision FROM contacts WHERE source_key=?")
        .get(key);
      if (previous?.revision === revision) return "unchanged";
      if (previous) throw new Error("Conflicting revision");
      db.prepare("INSERT INTO contacts VALUES (?, ?, ?, ?)").run(
        key,
        revision,
        data.name,
        JSON.stringify(data),
      );
      return "created";
    },
  };
  try {
    const receipt = await apply(archive, destination, approval, map);
    db?.exec("COMMIT");
    console.log(JSON.stringify(receipt));
  } finally {
    db?.close();
  }
}
