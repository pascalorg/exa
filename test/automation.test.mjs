import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  prepareImport,
  prepareConversion,
  DeliveryError,
} from "@pascal-app/exa-tools";
const options = {
  source: "tenant42.ledger",
  target: "tenant42.books.v1",
  format: "csv",
  profile: "bank-statement",
  expected: 4,
  strict: true,
  body: await readFile("examples/conversion/bank.csv", "utf8"),
};
test("app imports bind source and destination and never accept file approval", async () => {
  const app = await prepareImport(options);
  const other = await prepareImport({ ...options, source: "another" });
  const file = await prepareConversion({ ...options, output: "jsonl" });
  const dest = {
    target: options.target,
    async put() {
      assert.fail("no writes");
    },
  };
  for (const token of [
    null,
    undefined,
    file.report.approval,
    other.report.approval,
  ]) {
    await assert.rejects(app.commit(dest, token), {
      code: "approval-required",
    });
  }
  await assert.rejects(
    app.commit({ ...dest, target: "other" }, app.report.approval),
    { code: "destination-changed" },
  );
  const partial = await prepareImport({ ...options, expected: 5 });
  assert.equal(partial.report.approval, null);
  await assert.rejects(partial.commit(dest, null), {
    code: "conversion-blocked",
  });
});
test("an interrupted batch reports only confirmed writes and safely replays by key", async () => {
  const plan = await prepareImport(options);
  const { approval } = plan.report;
  const rows = new Map();
  const dest = {
    target: options.target,
    async put({ key, revision, data }) {
      if (rows.has(key)) {
        assert.equal(rows.get(key).revision, revision);
        assert.equal(rows.get(key).id, data.id);
        return "unchanged";
      }
      rows.set(key, { revision, id: data.id });
      data.id = "adapter-mutation";
      if (rows.size === 2) throw Error("private diagnostic");
      return "created";
    },
  };
  assert.equal(rows.size, 0);
  await assert.rejects(plan.commit(dest, approval), (e) => {
    assert.ok(e instanceof DeliveryError);
    assert.deepEqual(e.confirmed, { created: 1, updated: 0, unchanged: 0 });
    assert.equal(e.record, 2);
    assert.doesNotMatch(JSON.stringify(e), /diagnostic|0000|tenant42/);
    return true;
  });
  assert.deepEqual(await plan.commit(dest, approval), {
    approval,
    created: 2,
    updated: 0,
    unchanged: 2,
  });
  assert.equal((await plan.commit(dest, approval)).unchanged, 4);
  assert.equal(rows.size, 4);
});
