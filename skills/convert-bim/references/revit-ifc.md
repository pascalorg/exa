# Revit and IFC conversion decisions

## Choose the artifact that supports the request

| Owner needs | Obtain | Evidence to retain |
| --- | --- | --- |
| Element inventory | Itemized schedule from the approved model | Model identity, revision, category, view filters, phase, units and row count |
| Model coordination | Authorized IFC export and any linked files | Schema, view definition, exporter settings, site, coordinate basis, per-model counts and property sets |
| Editable native model or family | Original RVT project or RFA family and dependencies | Authoring version, hashes, link inventory and a reopening check on a compatible host |
| Custom or unknown data | Original bytes plus the vendor's documented dictionary, reader or export | Version, encoding, units, key rules and an itemized list of unsupported entities |

EXA’s schedule profile reads CSV. Route native model files and IFC to an approved tool that understands the format. Keep original bytes intact. Do not rename a binary file to CSV, upload it to an unrelated service or infer lost geometry from rows. A Revit project or family can require a particular host version. Autodesk documents [native formats](https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Standards-and-file-formats-supported-by-Revit.html) and [version compatibility](https://www.autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Backwards-compatibility-of-Revit-with-earlier-releases-of-the-software.html).

## Revit schedule checks

- A grouped row can represent several elements. In an authorized working copy, itemize every instance, export one header row with comma delimiters and double-quoted text, and exclude titles, group headings, subtotals and blank separators. Verify UTF-8 and the actual separator before reading. See [Revit itemization](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-API-MainReference/files/html/10fc3753-29a0-8b1a-2f21-77f2634a4b9f.htm) and [schedule export options](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-DocumentPresent/files/GUID-B2CCAC4F-1D38-4D5D-B4D1-95619D1B7EBE.htm).
- `ElementKey` is a host-defined field. For an API export, namespace [Revit UniqueId](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-API-MainReference/files/html/f9a9cb77-6913-6d41-ecf5-4398a24e8ff8.htm) by persistent document identity. Include the link instance when the same linked model occurs more than once. Numeric element IDs can change. Keep native and IFC identifiers separate unless a verified crosswalk exists.
- [Revit’s unit system](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-API/files/Revit_API_Developers_Guide/Introduction/Application_and_Document/Revit_API_Revit_API_Developers_Guide_Introduction_Application_and_Document_Units_html.html) stores lengths internally in feet. Exported display strings can have different units and precision. Confirm the measured quantity, source unit and precision independently. International feet multiply by [exactly 0.3048](https://www.nist.gov/pml/us-surveyfoot) to yield metres. A legacy US survey foot has a different factor. Keep the original measured value for audit. Precision lost before export cannot be restored.
- Preserve the distinction between type and instance properties. A shared label is insufficient to match a custom parameter across projects. Keep the original parameter identifier, storage type, unit and owner in a separate mapping when available. Treat an absent field, a blank and zero as distinct.

## IFC handoff and validation

Record the exporter version, schema and scope. Check visibility restrictions, selected phase, linked model handling, coordinate base, quantities and user-defined property sets. Revit can write generated IFC GUIDs back into project parameters. Leave this option off for read-only work. See [Autodesk IFC export settings](https://help.autodesk.com/cloudhelp/2025/ENU/Revit-DocumentPresent/files/GUID-E029E3AD-1639-4446-A935-C9796BC34C95.htm).

For IFC 4.3, validate identities on [IfcRoot](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcRoot.htm) entities. Resolve [relative placements](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcLocalPlacement.htm) through their parents. Check [explicit property units](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/lexical/IfcPropertySingleValue.htm) before project defaults. Validate other IFC versions against their own schema.

Open the result in an authorized independent viewer. Compare storeys, selected control points, known dimensions, property values and counts by category. Reconcile any split or merged entities and missing links. If that check cannot run, report model fidelity as unverified. A matched schedule count alone proves only that count.
