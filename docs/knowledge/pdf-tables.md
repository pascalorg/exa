# Turn a statement PDF into rows with Tabula

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A provider offers monthly PDFs while its CSV export covers only recent activity.

## Method

Check whether individual digits can be selected. For a text-based PDF, open a copy in a trusted local installation of [Tabula](https://tabula.technology/). Select just the table, preview the extraction and adjust the boundary if descriptions spill into amounts. Exclude repeated page headers. Export CSV and preserve the statement and page number with the rows.

Import identifiers as text and review the direction of debits and credits. Keep subtotals separate from transactions. Work on invented samples before processing private statements.

## Verification

Use a two-page statement with a repeated heading and one description wrapping onto a second line. Confirm each transaction appears once and check opening balance plus signed movements against the closing balance.

## Limits

Tabula expects a text layer. For scans, preserve the page image and [verify a transcription](copy-image-text.md). Correct arithmetic can still hide offsetting mistakes.
