# Rebuild HubSpot workflows from three exports

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A workflow list can tell you that a renewal reminder exists while leaving you unable to reproduce it.

## Method

Use [HubSpot’s account export guide](https://knowledge.hubspot.com/account-management/export-your-content-and-data) to collect the workflow spreadsheet, individual PNG diagrams and marketing email exports. Use the email’s associated workflows field to locate candidate links. Resolve names against stable IDs when available.

Write down each trigger, delay, time zone, branch, suppression rule and linked asset. Record visible conditions that the diagram truncates. Keep this reconstruction separate from source files.

## Verification

For a reminder due after 30 days, trace an eligible customer, an opted-out customer and a renewal on day 29 through the rules on paper. Record expected outcomes without sending messages.

## Limits

Workflow exports omit execution history, performance and email content. A diagram documents behavior but cannot be deployed as automation.
