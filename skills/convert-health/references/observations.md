# Health conversion reference

## Choose the adapter

| Input | Handling |
| --- | --- |
| FHIR R4 JSON `Bundle`, type `collection`, containing simple quantity Observations | Preview with `fhir-observations`. Confirm the FHIR version from the source agreement. |
| FHIR search results, history, transactions or mixed resources | Preserve the envelope. Account for paging, versions and relationships with a source-specific adapter. Renaming the bundle type can hide missing pages or alter meaning. |
| Apple Health “Export All Health Data” | Keep the original XML export. This JSON profile cannot parse it. If a separate authorized adapter is available, validate source type, unit, start and end times, and device identity before constructing any FHIR resource. |
| HealthKit clinical record | Inspect the authorized resource's FHIR version and type locally. A single resource, a non-Observation or a different version needs a separate conversion step. |

See [HL7 R4 Bundle](https://hl7.org/fhir/R4/bundle.html), [Apple's Health export guide](https://support.apple.com/en-me/guide/iphone/iph5ede58c3d/ios) and [Apple's HKFHIRResource documentation](https://developer.apple.com/documentation/healthkit/hkfhirresource).

## Preserve meaning

These checks describe the narrow projection. Valid FHIR can express more than this profile can represent. Confirm unsupported cases independently even if a conversion succeeds.

- **Identity.** Verify each `entry[].resource` is an Observation with a unique `id` in this collection. Preserve the source namespace, original `fullUrl`, version and reference context alongside the original. A relative `subject.reference` can resolve differently on another server. Never join patients by display name.
- **Status and coding.** Keep `status` unchanged. Do not promote preliminary or corrected results to final. Flag invalidated entries before import. Require one explicit `code.coding` system and code. Stop for additional codings, unhandled modifier extensions, components or panels. Never select an arbitrary “first” code or flatten a multi-value result into one number.
- **Measurement.** Require a numeric `valueQuantity.value`, no comparator, `valueQuantity.system` equal to `http://unitsofmeasure.org` and a UCUM code. Preserve capitalization and the source value. Validate unfamiliar codes against the destination's approved UCUM terminology locally. A system URI alone does not validate a code. A missing result or `dataAbsentReason` must never become zero.
- **Precision.** Compare original decimal tokens to the projection when reported scale matters. A JSON number parser can change `36.70` to `36.7`. Preserve the source bytes and use a decimal-aware adapter when the destination requires that distinction.
- **Time.** Keep `effectiveDateTime` including seconds and an explicit offset or `Z`. Verify the normalized UTC instant. Never substitute `issued`, infer a zone, truncate a period to its start or merge by local clock time.

See [HL7 Observation](https://hl7.org/fhir/R4/observation.html), [date and quantity definitions](https://hl7.org/fhir/R4/datatypes.html), [FHIR JSON decimal precision](https://hl7.org/fhir/R4/json.html) and the [UCUM specification](https://ucum.org/ucum).

## Synthetic acceptance checks

The [example collection](../../../examples/conversion/fhir.json) uses [HL7 vital sign code and unit pairs](https://hl7.org/fhir/R4/observation-vitalsigns.html). Both rows refer to the same synthetic subject and have final status.

| Observation | LOINC | Quantity and UCUM code | Original local time | Expected UTC |
| --- | --- | --- | --- | --- |
| `demo-hr` | `8867-4` | `72 /min` | `2025-11-02T01:30:00-04:00` | `2025-11-02T05:30:00Z` |
| `demo-temp` | `8310-5` | `36.7 Cel` | `2025-11-02T01:30:00-05:00` | `2025-11-02T06:30:00Z` |

Check which fields the receiving system will lose. Device references, category, version, issue time and the surrounding Bundle are examples in this fixture. A projected JSON Lines file cannot reconstruct the original chart. Keep the original separately and do not represent the projection as a complete clinical exchange.
