# Find gaps in generated AWS infrastructure templates

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A template can look complete while still missing the code or deployment inputs needed to run an application.

## Method

Start with owner-provided infrastructure definitions and the inventory for each authorized account and region. If you have a generated CloudFormation template, review its [write-only property warnings](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/generate-IaC-write-only-properties.html). Map each unresolved parameter to a responsible team and a replacement step. Keep secret values out of the handoff.

Trace one endpoint through routing, compute, queues and storage. Pair each component with its definition, deployable artifact and data recovery method. Keep a separate list for unsupported resources.

## Verification

A function with a template, no image or code bundle and a queue reference is still missing a deployable artifact. Resolve the reference to a versioned build and document how to verify its digest.

## Limits

Templates can contain sensitive information. Store them privately. Generating resources or changing DNS is outside an export. Only a separately approved restore exercise demonstrates a working service.
