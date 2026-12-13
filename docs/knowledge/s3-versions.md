# Count S3 versions without restoring deleted data

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A current-key listing can hide both earlier versions and the fact that a file was intentionally deleted.

## Method

Check the bucket, prefix, report date and [S3 Inventory version setting](https://docs.aws.amazon.com/AmazonS3/latest/API/API_InventoryConfiguration.html). An all-versions inventory includes version IDs, latest flags and delete markers. Keep bucket, full key and version ID together. Use an authorized storage tool to export in-scope object versions separately.

Build two lists. One records history, including markers. The other lists what should be visible now. If the latest entry is a deletion, do not promote an earlier version into the live view.

## Verification

For a single key with two stored versions and a latest delete marker, expect three inventory entries, two potential payloads and zero current files. Verify saved bytes independently. Recheck changes after the report timestamp.

## Limits

Inventory is a report. It contains no object bodies. The [first report can take up to 48 hours](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-inventory.html). Requesting a new report changes configuration and may incur charges. Get owner approval separately.
