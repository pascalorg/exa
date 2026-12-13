# Keep every HubSpot relationship

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A company with 1,001 contacts can come back with 1,000 links even if you exported all the companies.

## Method

In the [HubSpot record exporter](https://knowledge.hubspot.com/import-and-export/export-records), review active filters and pick CSV. Customize both settings. Include properties **and** associations, then request every associated record. The default association column can stop at 1,000 IDs.

Export both sides. Keep the object type with each ID. Turn each relationship into a separate row with the source ID, target ID and label when available. Keep the original response for labels the destination cannot represent.

## Verification

For company C7, compare the set of linked IDs with an independent company view or authorized association listing. If the view has P1 through P1001 and the file stops at P1000, report one missing link even when all contacts are present.

## Limits

A current association list does not establish past relationships. Check labels separately and flag any you cannot retrieve.
