# Route an unfamiliar export

| Observation | Next step |
| --- | --- |
| CSV, TSV, JSON array, JSON Lines or single HTML table | Check encoding, header uniqueness, ID and row boundaries. Use a root-array profile. |
| JSON response with a nested collection | Identify the array path and check all pages, including links on nested objects. Preserve envelope metadata in the original. |
| ZIP, gzip, SQLite, compound document, XML, OFX, STEP or PDF | Keep original bytes and sidecar files. Use a reviewed format-specific reader inside an isolated host, or obtain a native table or neutral export. |
| Unknown or conflicting signature | Record the producing application and version. Obtain a documented export or format specification. Do not rename the file to force parsing. |

Never submit sensitive bytes to an online identifier. Preserve identifiers as strings and distinguish absent values, nulls and empty text. Prefer JSON Lines to CSV where that matters. Check original precision before parsing. Keep currency, timezone and measurement units alongside numerical values.

For a custom profile start with a synthetic nested array. Use a different name from any built-in profile. Profile selection does not confer provider validation on custom mappings.

```json
{
  "version": 1,
  "name": "inventory",
  "items": "/payload/rows",
  "fields": {
    "id": { "from": "/external_id", "as": "id" },
    "settings": { "from": "/settings", "as": "json", "optional": true }
  }
}
```

Paths use a restricted [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) syntax. Use an empty items string for root arrays. The profile above preserves nested settings without flattening keys. Add fixtures for duplicates, missing IDs, changed types and unrecognized fields. Read the private omission report and reconcile by stable ID before proposing the mapping.
