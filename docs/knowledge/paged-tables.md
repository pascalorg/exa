# Resume a changing table without losing rows

Tested with the EXA offline browser fixture · 2026-12-13

## Problem

The visible table ends after a short page or changes column order during an export. A screenshot alone loses the row structure.

## Method

Use an authorized, isolated browser adapter only when a suitable file or API is absent. Locate the named table and map headers by meaning. Read only rendered cell text. The [EXA table example](../../examples/table.mjs) rejects nested tables and merged cells. Save each page with a stable record ID. Follow the actual end signal rather than guessing from the number of rows.

On a verification prompt, suspend reads and return control to the owner. Recheck the same account before resuming at the saved page. Keep ambiguous new columns for review.

## Verification

The offline EXA test uses five overlapping pages, a reordered email column, a shorter page size and a simulated owner verification after page two. Run `npm run test:browser` in the source checkout after setup. The 237 unique contacts and resulting writes must match a separate JSON feed.

## Limits

A virtualized list can contain fewer rendered rows than visible in the interface’s total. The example handles ordinary HTML tables only. Use independent counts and report any discrepancy.
