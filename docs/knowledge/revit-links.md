# Reopen a Revit project without the original network

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A model may open on the author’s workstation because it quietly finds textures, linked CAD files or fonts on a shared drive.

## Method

Use [Revit 2026 eTransmit](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-DocumentPresent/files/GUID-2317F99F-070C-4D05-A37B-5D9488B35376.htm) on a working copy and retain the native models. Review Autodesk’s [excluded file types](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-DocumentPresent/files/GUID-540C8493-81E8-45D6-A4DF-882AB8FAD1A6.htm) separately. Check point clouds, shared parameters, lookup tables, rendering images, nested CAD references and external fonts.

Make a relative-path inventory of authorized dependencies. Save PDFs for visual comparison, schedules for structured checks and an open exchange copy where available.

## Verification

On an isolated machine without the original shares, open the package with a compatible reader. Compare a floor plan, a rendered view and a schedule. Test one CAD link that has its own reference. Record unresolved paths and substitutions.

## Limits

Only include assets the owner may transfer. Font licensing, version compatibility and external services may require separate action. A matching schedule does not establish geometry fidelity.
