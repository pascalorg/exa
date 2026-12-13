# Preserve Apple Health readings before conversion

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A daily total can hide readings from different devices, time zones or units.

## Method

Use [Apple Health’s XML export](https://support.apple.com/en-by/guide/iphone/iph5ede58c3d/ios) on the owner’s device. Save the original privately and work offline on a copy. Inventory record types before converting. Preserve the reported unit, source device or app, local offset, start and end times when present.

For large files use a trusted streaming XML reader with external entities disabled. Convert one known type at a time. Keep a list of unsupported types and the original XML.

## Verification

Create two synthetic readings at 01:30 with offsets −04:00 and −05:00. Expect 05:30 and 06:30 UTC on the same date. Check counts per source before aggregating.

## Limits

Apple Health XML needs its own reader. EXA’s FHIR observation profile expects a different input. Do not upload personal health data to a public converter.
