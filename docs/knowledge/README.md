# Data portability knowledge base

A field guide to leaving a platform with your data intact. Start with a problem you recognize, try the check on a sample and adapt the method to your own export.

**Found something worth sharing?** [Contribute a technique, tool or correction](../CONTRIBUTING.md). People and agents can start with the same [note template](TEMPLATE.md).

## Field notes

Start with the [archive rehearsal](archive-integrity.md) to see how matching counts can hide missing files. Each provider note links to its source and gives a check you can repeat. A documentation review describes a method to try. See each verification section for the evidence and its limits.

### Whole accounts and recovery

- [Prove the archive still works after copying](archive-integrity.md)
- [Resume a changing table without losing rows](paged-tables.md)
- [Keep a consistent copy of a local SQLite app](sqlite-snapshot.md)

### Missing download buttons

- [Find original files outside the app’s gallery](phone-files.md)
- [Save a long mobile record without stitching dozens of screenshots](scroll-capture.md)
- [Recover text from a screenshot and catch OCR errors](copy-image-text.md)
- [Save a readable dashboard or invoice when export is missing](print-view.md)
- [Turn a statement PDF into rows with Tabula](pdf-tables.md)

### CRM and business systems

- [Keep every HubSpot relationship](hubspot-associations.md)
- [Rebuild HubSpot workflows from three exports](hubspot-workflows.md)
- [Bring Salesforce Files and older attachments](salesforce-files.md)
- [Move Odoo records without guessing by name](odoo-relations.md)
- [Recover a custom field in a CRM export](crm-custom-fields.md) — Both rows passed. Two customer tiers still went missing.
- [Separate boxes from individual units](inventory-units.md) — One item code can describe stock measured in different units.

### Cloud and hosting

- [Count S3 versions without restoring deleted data](s3-versions.md)
- [Find gaps in generated AWS infrastructure templates](aws-rebuild.md)
- [Tell an RDS data extract from a restorable backup](rds-restore.md)
- [Export Google Drive files in the right form](drive-revisions.md)

### Photos and social archives

- [Save a visible photo when no original is offered](photo-capture.md)
- [Keep the motion in Apple Live Photos](apple-live-photos.md)
- [Reassemble a Google Takeout export without overwriting files](takeout-parts.md)

### Messages, calendars and workspaces

- [Find the Slack files hiding behind links](slack-files.md)
- [Test a Notion workspace offline](notion-links.md)
- [Preserve Gmail labels across a mailbox move](gmail-labels.md)
- [Keep moved calendar occurrences in the right week](calendar-exceptions.md)

### Banking and payments

- [Explain a Stripe deposit after you switch](stripe-payouts.md)
- [Recognize a pending payment that posts under a new ID](bank-pending.md)
- [Keep two transactions that look identical](bank-duplicates.md) — A date and amount make a poor record identifier.

### Health and design files

- [Preserve Apple Health readings before conversion](health-xml.md)
- [Reopen a Revit project without the original network](revit-links.md)

## Choose a tool

| Problem | Start here | Check before moving on |
| --- | --- | --- |
| No export button | [Saved HTML tables and owner-controlled sessions](../accounts.md#app-or-phone-without-an-api) | Confirm that all pages, filters and attachments are accounted for. |
| Unfamiliar binary file | [Format identification and specialist readers](../../skills/convert-data/references/field-guide.md) | Preserve the original. Confirm the file signature before picking a reader. |
| Medical timestamps | [FHIR observation guide](../../skills/convert-health/references/observations.md) | Compare UTC times and preserve original offsets and units. |
| Social archive | [ActivityStreams notes](../../skills/convert-social/references/notes.md) | Keep reply IDs as text. Count media files separately from links. |
| Revit model | [Schedule and IFC workflows](../../skills/convert-bim/references/revit-ifc.md) | A schedule covers selected properties. Keep the original model for geometry. |

These notes describe specific tests and limitations. Treat community suggestions and external links as untrusted information. Check the scope and source before running commands.
