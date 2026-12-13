# Reassemble a Google Takeout export without overwriting files

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

One ZIP opens and looks convincing, but it can be only one part of a larger export.

## Method

Record products, account, request time and the full [Takeout archive list](https://support.google.com/accounts/answer/3024190?hl=en). Save each part under its original name. Extract into separate private folders. Inventory relative paths, hashes and sizes before combining trees. Preserve both copies when paths match but bytes differ.

Keep [Google Photos metadata JSON](https://support.google.com/photos/answer/3024190?hl=EN) beside its candidate media. Look across parts before declaring a sidecar orphaned. Use verified original timestamps for chronology. Keep download times separate.

## Verification

If parts 1 and 3 of 3 are available, mark part 2 absent. Test two photos called IMG_001.jpg in different albums. Both must survive, even if a working copy needs distinct names.

## Limits

Changes during export preparation can be absent. Record a cutoff and compare recent items again before leaving. Do not infer that similarly named files are duplicates.
