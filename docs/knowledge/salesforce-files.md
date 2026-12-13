# Bring Salesforce Files and older attachments

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A backup of account rows can omit the signed documents those accounts depend on.

## Method

In [Salesforce Data Export](https://help.salesforce.com/s/articleView?id=sf.admin_exportdata.htm&language=en_US&type=5), request both sets of binary content. One option covers images, documents and attachments. The other covers Files and CRM Content versions. List every ZIP shown in the job and save each promptly.

Keep each archive in a separate folder. Inventory the exported links between parent records and documents. Preserve distinct versions even when filenames repeat.

## Verification

Give deal D3 one old attachment and a contract with two versions. Expect two logical documents and three payloads. Open each offline and verify that a second deal sharing the contract still points to it.

## Limits

The selected objects, permissions and export schedule bound coverage. Request a missing part while the export is available. Never treat a metadata row as proof of bytes.
