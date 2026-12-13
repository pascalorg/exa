# Find original files outside the app’s gallery

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A phone app shows a gallery with a Share action for individual items. The originals may already be available through a file provider.

## Method

Before taking screenshots, check the owner’s file picker. On iPhone, [Files can expose supported cloud providers](https://support.apple.com/en-us/102238) under Locations. On Android, [Files by Google](https://support.google.com/files/answer/9808835?hl=en) can copy accessible files into a separate folder. Ask the owner to select the permitted location.

Use a copy or share action that keeps the original in place. If the only option moves the source, stop. Use a separate owner-controlled destination outside the account being closed. Keep an index of collection and item IDs.

## Verification

Test one recent document, one older file and one large video. Confirm each remains in the source and opens in the destination with the network disconnected. A placeholder that demands sign-in is still a gap.

## Limits

A provider can expose only selected files. The file picker does not preserve app-only settings or album membership. Never treat a private app store as a shared folder.
