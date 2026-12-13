import { inspect, type Archive } from "./archive.js";
import {
  ensure,
  ExaError,
  fingerprint,
  mapping,
  rename,
  type Mapping,
  type Row,
  validate,
} from "./contracts.js";

export interface Write {
  /** Stable across retries of this source ID, including revised content. */
  key: string;
  revision: string;
  data: Row;
}
export interface Destination {
  /** Include tenant and destination schema/adapter version here. */
  target: string;
  put: (record: Write) => Promise<"created" | "unchanged" | "updated">;
}

export function preview(archive: Archive, target: string, names: Mapping = {}) {
  ensure(
    typeof target === "string" && target.trim() && target.length <= 4096,
    "invalid-target",
  );
  const { summary, schema, records } = inspect(archive);
  const map = validate(mapping, names, "invalid-mapping");
  for (const field of Object.keys(map))
    ensure(Object.hasOwn(schema, field), "unknown-field");
  // Reject a collision even if the two fields only occur on disjoint records.
  const outputSchema = rename(schema, map);
  const writes = [...records].map(([id, row]) => {
    const data = rename(row, map);
    return {
      key: fingerprint([summary.source, id]),
      revision: fingerprint(data),
      data,
    };
  });
  const approval =
    summary.coverage === "partial"
      ? null
      : fingerprint({
          version: 1,
          archive: summary.sha256,
          target,
          map,
          keys: writes.map((w) => [w.key, w.revision]),
        });
  return { summary, target, map, outputSchema, writes, approval };
}

export function authorize(plan: ReturnType<typeof preview>, approval: string) {
  ensure(plan.summary.coverage !== "partial", "partial-archive");
  ensure(approval === plan.approval, "approval-required");
}

/** Rebuild the exact reviewed operation before the first side effect. */
export async function apply(
  archive: Archive,
  destination: Destination,
  approval: string,
  map: Mapping = {},
) {
  const plan = preview(archive, destination.target, map);
  authorize(plan, approval);
  return deliver(destination, plan.target, approval, plan.writes);
}

type Confirmed = { created: number; updated: number; unchanged: number };

/** A thrown put may already have committed. Only acknowledged rows count. */
export class DeliveryError extends ExaError {
  readonly record: number;
  constructor(
    code: string,
    readonly confirmed: Confirmed,
  ) {
    super(code);
    this.record =
      1 + confirmed.created + confirmed.updated + confirmed.unchanged;
  }
}

export async function deliver(
  destination: Destination,
  target: string,
  approval: string,
  writes: Iterable<Write>,
) {
  const counts: Confirmed = { created: 0, updated: 0, unchanged: 0 };
  const put = destination.put;
  for (const write of writes) {
    if (destination.target !== target || destination.put !== put)
      throw new DeliveryError("destination-changed", counts);
    let status;
    try {
      status = await put.call(destination, write);
    } catch {
      throw new DeliveryError("destination-failed", counts);
    }
    if (status !== "created" && status !== "updated" && status !== "unchanged")
      throw new DeliveryError("invalid-receipt", counts);
    counts[status]++;
  }
  return { approval, ...counts };
}
