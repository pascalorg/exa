import { readFileSync } from "node:fs";
import { z } from "zod";
import { ensure, field, validate, fingerprint, type Row } from "./contracts.js";

const catalog = {
  "hubspot-contacts": {
    skill: "convert-saas",
    description: "HubSpot contacts and associations",
    example: "crm.json",
    expected: 2,
  },
  "bank-statement": {
    skill: "convert-ledger",
    description: "Statement rows with signed decimal amounts",
    example: "bank.csv",
    expected: 4,
  },
  "stripe-charges": {
    skill: "convert-ledger",
    description: "Stripe charges with captured and refunded amounts",
    example: "stripe.json",
    expected: 2,
  },
  "fhir-observations": {
    skill: "convert-health",
    description: "FHIR R4 collection of scalar UCUM observations",
    example: "fhir.json",
    expected: 2,
  },
  "vercel-deployments": {
    skill: "convert-saas",
    description: "Vercel deployment inventory",
    example: "deployments.json",
    expected: 2,
  },
  "activitystreams-notes": {
    skill: "convert-social",
    description: "ActivityStreams ordered collection of Create / Note",
    example: "social.json",
    expected: 2,
  },
  "revit-schedule": {
    skill: "convert-bim",
    description: "Revit instance schedule in decimal feet",
    example: "revit-schedule.csv",
    expected: 3,
  },
} as const;
export type ProfileName = keyof typeof catalog;
export function profiles() {
  return Object.entries(catalog).map(([name, entry]) => ({
    name: name as ProfileName,
    ...entry,
  }));
}

const pointer = z
  .string()
  .max(512)
  .refine(
    (p) =>
      p.startsWith("/") &&
      p.split("/").length <= 17 &&
      !/~(?![01])/.test(p) &&
      p
        .slice(1)
        .split("/")
        .every((k) => field.safeParse(k).success),
  );
const column = z.strictObject({
  from: pointer,
  as: z.enum([
    "id",
    "text",
    "json",
    "boolean",
    "date",
    "utc",
    "epochSeconds",
    "epochMillis",
    "decimal",
    "feetToMetres",
    "currency",
    "toMinor",
    "fromMinor",
  ]),
  currency: pointer.optional(),
  optional: z.boolean().optional(),
});
const schema = z.strictObject({
  version: z.literal(1),
  name: z.string().regex(/^[a-z][a-z0-9-]{0,62}$/),
  items: z.union([z.literal(""), pointer]),
  fields: z.record(
    z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)
      .refine((k) => field.safeParse(k).success),
    column,
  ),
});
export type ConversionProfile = z.infer<typeof schema>;
export type Column = z.infer<typeof column>;

export function conversionProfile(input: unknown): ConversionProfile {
  const builtIn = typeof input === "string";
  if (typeof input === "string") {
    ensure(Object.hasOwn(catalog, input), "unknown-profile");
    input = JSON.parse(
      readFileSync(
        new URL("../profiles/" + input + ".json", import.meta.url),
        "utf8",
      ),
    );
  }
  const profile = validate(schema, input, "invalid-profile");
  if (!builtIn && Object.hasOwn(catalog, profile.name)) {
    const original = conversionProfile(profile.name);
    ensure(fingerprint(profile) === fingerprint(original), "reserved-profile");
    return original;
  }
  const { id } = profile.fields;
  ensure(
    Object.keys(profile.fields).length <= 64 && id?.as === "id" && !id.optional,
    "invalid-profile",
  );
  for (const rule of Object.values(profile.fields)) {
    ensure(
      (rule.as === "fromMinor" || rule.as === "toMinor") === !!rule.currency,
      "invalid-profile",
    );
  }
  return profile;
}

export function get(
  data: unknown,
  path: string,
  mode: "probe" | "field" = "probe",
) {
  if (!path) return data;
  for (const token of path.slice(1).split("/")) {
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (data == null) return undefined;
    if (
      typeof data !== "object" ||
      (Array.isArray(data) && !/^(0|[1-9]\d*)$/.test(key))
    ) {
      // A changed container type must not silently erase an optional field.
      ensure(mode === "probe", "field-shape");
      return undefined;
    }
    if (!Object.hasOwn(data, key)) return undefined;
    data = (data as Row)[key];
  }
  return data;
}

export function checkEnvelope(name: string, doc: unknown, n: number) {
  ensure(
    get(doc, "/paging/next") == null && get(doc, "/pagination/next") == null,
    "more-pages",
  );
  if (name === "vercel-deployments") {
    const count = get(doc, "/pagination/count");
    ensure(count === undefined || count === n, "count-mismatch");
  }
  if (name === "activitystreams-notes") {
    ensure(
      get(doc, "/type") === "OrderedCollection" &&
        get(doc, "/first") == null &&
        get(doc, "/next") == null,
      "unsupported-collection",
    );
    const total = get(doc, "/totalItems");
    ensure(total === undefined || total === n, "count-mismatch");
  }
  if (name === "fhir-observations") {
    ensure(
      get(doc, "/resourceType") === "Bundle" &&
        get(doc, "/type") === "collection" &&
        get(doc, "/link") === undefined,
      "unsupported-bundle",
    );
  }
}
export function checkDomain(name: string, row: Row) {
  if (name === "fhir-observations") {
    const resource = get(row, "/resource") as Row;
    const coding = get(resource, "/code/coding");
    ensure(
      !Object.hasOwn(row, "modifierExtension") &&
        resource?.resourceType === "Observation" &&
        resource.status === "final" &&
        Array.isArray(coding) &&
        coding.length === 1 &&
        get(resource, "/valueQuantity/system") ===
          "http://unitsofmeasure.org" &&
        get(resource, "/valueQuantity/comparator") === undefined &&
        ![
          "component",
          "dataAbsentReason",
          "hasMember",
          "modifierExtension",
        ].some((k) => Object.hasOwn(resource, k)) &&
        !Object.keys(resource).some(
          (k) =>
            (k.startsWith("value") && k !== "valueQuantity") ||
            (k.startsWith("effective") && k !== "effectiveDateTime"),
        ),
      "unsupported-observation",
    );
  }
  // These services launched after 2001. Reject seconds/milliseconds
  // confusion before it can turn a modern deployment into a 1970 date.
  if (name === "vercel-deployments") {
    ensure(
      (typeof row.created === "number" || typeof row.created === "string") &&
        /^[1-9]\d{12}$/.test(String(row.created)),
      "invalid-epoch",
    );
  }
  if (name === "stripe-charges") {
    ensure(
      typeof row.created === "number" &&
        /^[1-9]\d{9}$/.test(String(row.created)),
      "invalid-epoch",
    );
    ensure(
      row.object === "charge" &&
        [row.amount, row.amount_captured, row.amount_refunded].every(
          (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0,
        ),
      "unsupported-charge",
    );
  }
  if (name === "activitystreams-notes") {
    ensure(
      row.type === "Create" && get(row, "/object/type") === "Note",
      "unsupported-activity",
    );
  }
  if (name === "hubspot-contacts") {
    ensure(
      row.properties &&
        typeof row.properties === "object" &&
        !Array.isArray(row.properties),
      "invalid-contact",
    );
    if (row.associations != null) {
      ensure(
        typeof row.associations === "object" &&
          !Array.isArray(row.associations),
        "invalid-associations",
      );
      for (const link of Object.values(row.associations)) {
        ensure(get(link, "/paging/next") == null, "more-pages");
        const results = get(link, "/results");
        ensure(Array.isArray(results), "invalid-associations");
        for (const related of results) {
          const id = get(related, "/id");
          const type = get(related, "/type");
          ensure(
            typeof id === "string" &&
              id.trim() &&
              typeof type === "string" &&
              type.trim(),
            "invalid-associations",
          );
        }
      }
    }
  }
}
