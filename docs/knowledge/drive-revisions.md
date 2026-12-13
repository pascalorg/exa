# Export Google Drive files in the right form

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A folder inventory includes native documents, uploaded files and shortcuts. One download strategy can leave a mix of real documents and pointers.

## Method

Use [Drive’s download guide](https://developers.google.com/workspace/drive/api/guides/manage-downloads) to distinguish uploaded binaries from Google Workspace documents. Preserve uploaded originals. For native documents, choose an editable export and, where fidelity matters, a separate reading copy. Keep file ID, revision ID when available and output format together.

Record shortcuts as relationships. If a revision is requested, confirm access and an available revision export before claiming history. Mark failed conversions for owner review.

## Verification

Give a document two shortcuts and two output formats. Check for one source document, two references and two readable derivatives. Compare a formula, a comment and a page break against the authorized source.

## Limits

The [Drive files.export endpoint](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export) has a 10 MB output limit. This is specific to that endpoint. Report an oversized export as unresolved and check available native alternatives.
