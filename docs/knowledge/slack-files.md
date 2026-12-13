# Find the Slack files hiding behind links

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A searchable chat archive can still lose its presentation decks the day the workspace closes.

## Method

[Slack’s JSON export guide](https://slack.com/help/articles/220556107-How-to-read-Slack-data-exports) explains why the ZIP can contain references to hosted files. Build a list of message IDs and file IDs. Use an approved file tool in the owner’s session to save available originals before access ends. Do not automatically open arbitrary message URLs.

Store each verified version once and keep every message reference. Record inaccessible, external and expired items separately. Check canvas downloads too.

## Verification

If three messages point to the same deck, expect three references but potentially one payload. Disconnect from the service, open the deck and follow all three local references. A login page saved as a PDF fails.

## Limits

Workspace plan, export type and permissions matter. [Slack’s export options](https://slack.com/help/articles/201658943-Export-your-workspace-data) describe additional restrictions. A missing conversation is an unknown, not an empty channel.
