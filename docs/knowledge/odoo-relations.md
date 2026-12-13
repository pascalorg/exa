# Move Odoo records without guessing by name

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

Two suppliers named North can look interchangeable when order lines retain only their display names.

## Method

[Odoo’s export guide](https://www.odoo.com/documentation/master/applications/essentials/export_import_data.html) describes a useful tradeoff. The updatable-fields option includes external IDs but restricts the field list to importable fields. Save a second, broader export for preservation. Include an identifier shared by both exports and the related records’ external IDs.

Create a private mapping from original IDs to destination IDs. Plan to load parents before children. Keep any computed fields missing from the import view in the archive.

## Verification

Assign order O1 to supplier S2. Rename both S1 and S2 to North in a test copy. A valid mapping still resolves O1 to S2 and leaves quantities and units unchanged.

## Limits

Check the installed version’s export dialog. If the two views lack a shared key, hold uncertain matches for review.
