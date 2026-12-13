# Preserve Gmail labels across a mailbox move

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A new mail client can show the messages but lose the system you used to file them.

## Method

Keep the original mailbox export. [Google Takeout](https://support.google.com/accounts/answer/3024190?hl=en) stores label information in the `X-Gmail-Labels` header. Use a local mail-aware reader to extract the raw header and message identity, and build a many-to-many label index alongside the mailbox.

Prefer destination tags when available. For a folder-only destination, review whether to create copies or keep one canonical message with a separate index. Keep attachments and threading headers intact.

## Verification

Give a single message both Receipts and Travel. Search for it under each label. Expect two memberships and one logical message. Check an attached PDF and a reply chain offline.

## Limits

Destination support varies. Handle absent or repeated Message-ID headers explicitly. Do not collapse messages by subject or silently flatten nested labels.
