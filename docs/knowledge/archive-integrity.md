# Prove the archive still works after copying

Tested with synthetic EXA archives · 2026-12-13

## Problem

File counts can match even when bytes changed, files disappeared or the wrong records are linked.

## Method

Borrow the payload-manifest approach from [BagIt](https://www.rfc-editor.org/rfc/rfc8493.html). Keep the source inventory independently. Record each relative payload path exactly once with byte length and SHA-256. Keep the manifest outside the payload directory. Compare the destination tree in both directions, including unlisted extras.

On a disconnected copy, trace a representative record through its related objects and open its attachments. Keep conversions and screen copies in separate paths with links back to their source IDs.

## Verification

Run the [synthetic rehearsal](../../examples/offboarding.mjs) with Node.js 24 in the source checkout after [setup](../../README.md#try-it). Use `node examples/offboarding.mjs`. It keeps the same row counts while breaking a relationship, changing bytes, dropping a file and substituting a screen copy. A clean run found zero gaps. The damaged copy also had an unexpected file, for five reported gaps despite matching totals.

## Limits

A local hash only detects changes relative to a trusted baseline. It cannot establish that the provider supplied every file. This example does not implement the full BagIt standard.
