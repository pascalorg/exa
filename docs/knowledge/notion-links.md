# Test a Notion workspace offline

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

The pages are readable but the links between meeting notes, projects and attachments break when the workspace disappears.

## Method

Choose HTML for a browsable archive or Markdown and CSV for further conversion. Keep the [Notion export](https://www.notion.com/help/export-your-content) folder structure and index.html intact. Use a separate working copy for renaming.

Build a map from original relative paths to proposed destination paths before flattening anything. Resolve internal links against the originating page’s folder. Count external references separately and keep embedded content inert.

## Verification

Make two projects with pages named Status. Starting at the exported index, follow both branches offline. Confirm the two pages remain distinct and each opens its own attachment. Flag any link that still needs a live workspace.

## Limits

Coverage follows the exporting user’s access. Reimporting an archive cannot be assumed to recreate views, permissions or automations.
