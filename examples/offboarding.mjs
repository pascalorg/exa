// Run with Node 24 and the EXA parser set up. All data is synthetic.
// Cross-collection checks belong to the host. No account or destination is used.
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { capture, inspect } from "@pascal-app/exa-tools";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function collection(source, expected, records) {
  const archive = await capture({
    source,
    expected,
    recipe: { id: "id" },
    read: async () => ({
      scope: source,
      format: "json",
      body: JSON.stringify(records),
      next: null,
    }),
  });
  const result = inspect(archive);
  assert.equal(result.summary.coverage, "count-matched");
  return result.records;
}

// The source inventory is independent of the simulated local copy.
const people = await collection("demo.people", 2, [{ id: "P1" }, { id: "P2" }]);
const deals = await collection("demo.deals", 2, [
  { id: "D1", person: "P1", files: ["contract", "photo"] },
  { id: "D2", person: "P2", files: ["receipt", "contract"] },
]);
const originals = new Map([
  ["contract", Buffer.from("signed version")],
  ["receipt", Buffer.from("receipt 0123")],
  ["photo", Buffer.from("synthetic original")],
]);
const baseline = new Map(
  [...originals].map(([id, bytes]) => [id, hash(bytes)]),
);
const files = new Map(
  [...originals].map(([id, bytes]) => [id, { method: "original", bytes }]),
);

function review(localPeople, localFiles) {
  const gaps = [];
  const required = new Set();
  for (const deal of deals.values()) {
    if (!localPeople.has(deal.person)) gaps.push("unresolved person");
    for (const file of deal.files) required.add(file);
  }
  for (const id of required) {
    const file = localFiles.get(id);
    if (!file) gaps.push("missing payload");
    else if (file.method !== "original") gaps.push("derivative only");
    else if (hash(file.bytes) !== baseline.get(id)) gaps.push("changed bytes");
  }
  for (const id of localFiles.keys())
    if (!baseline.has(id)) gaps.push("unexpected file");
  return gaps;
}

assert.deepEqual(review(people, files), []);
const wrongPeople = await collection("demo.people", 2, [
  { id: "P1" },
  { id: "P3" },
]);
const damaged = new Map(files);
damaged.set("contract", {
  method: "original",
  bytes: Buffer.from("earlier draft"),
});
damaged.delete("receipt");
damaged.set("photo", {
  method: "screen-copy",
  bytes: Buffer.from("synthetic screen copy"),
});
damaged.set("extra", { method: "original", bytes: Buffer.from("unrelated") });
assert.equal(damaged.size, files.size);
const gaps = review(wrongPeople, damaged);
assert.deepEqual(gaps, [
  "unresolved person",
  "changed bytes",
  "derivative only",
  "missing payload",
  "unexpected file",
]);
console.log({
  people: people.size,
  deals: deals.size,
  files: files.size,
  cleanGaps: 0,
  damagedGaps: gaps,
});
