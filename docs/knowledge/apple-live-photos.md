# Keep the motion in Apple Live Photos

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A photo counter can understate how many files belong to the original library.

## Method

In Photos on Mac, choose the [unmodified original export](https://support.apple.com/en-ie/guide/photos/pht6e157c5f/12.0/mac/27). A Live Photo can produce a still and a video. Request XMP for assigned IPTC metadata and keywords when needed. Export edited appearances separately.

Keep same-named assets from different batches apart. Record which still, motion clip, sidecar and edited copy belong to one library item. Use item identifiers where available and flag ambiguous matches.

## Verification

For one Live Photo and one ordinary still, expect two library items and three original media files before any sidecars or edited versions. Play the motion clip and inspect the still offline.

## Limits

Do not equate a file pair with a verified Live Photo import. A receiving app may keep two separate files. An edited rendering does not preserve the edit history.
