# SaaS field guide

## HubSpot contacts

Use `hubspot-contacts` with a JSON object containing `results`. Record the HubSpot account, requested properties and association types, archive filter and API version. [Retrieve contacts](https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/get-contacts) describes field selection and pagination. If `paging.next.after` exists, more results remain. Keep the same filters and let the authorized collector finish the export. Look separately for unfinished association pages.

| Input on each result | Destination | Check |
| --- | --- | --- |
| `id` | `id` | Preserve the exact string. Scope IDs by account and object type. |
| `properties.firstname`, `properties.lastname` | `firstName`, `lastName` | Keep spelling and Unicode intact. |
| `properties.email` | `email` | Preserve as data. Avoid merging contacts on email alone. |
| `associations` | `associations` | Retain the nested JSON, all company IDs and relationship types. |

The [HubSpot Contacts API guide](https://developers.hubspot.com/docs/api-reference/latest/crm/objects/contacts/guide) distinguishes an undefined property from a defined property with no value. Preserve absent, null and empty states in the source. Never treat a missing association field as evidence that a contact has no links. If the destination collapses these states, document the loss before approval.

Check each relationship as a tuple of source contact ID, target company ID and association type. A target ID is a reference. Its company data must come from a separate authorized collection. Preserve direction and labels when mapping to a different CRM. Resolve external IDs before applying links. Leave unresolved links pending rather than creating guessed companies. [HubSpot’s company guide](https://developers.hubspot.com/blog/a-developers-guide-to-hubspot-crm-objects-company-object) explains association types.

Synthetic check for `crm.json` — two contacts, three company links and two distinct company IDs. Both people reference company 501. The nested `custom_tier` property remains in the source only. This projection excludes property history and related company records.

## Vercel deployment inventory

Use `vercel-deployments` on a response with `deployments` and `pagination`. Keep the authenticated user or team, project selection, state filters and time range with the original. The [Vercel deployment list API](https://vercel.com/docs/rest-api/deployments/list-deployments) documents the v7 endpoint, filtering, null URLs for incomplete uploads and response structure.

- Compare `pagination.count` to this page’s length. A non-null next cursor means more pages remain. A terminal page alone cannot establish coverage of earlier pages. Verify the entire chain from the initial request.
- Use `uid` as the deployment `id`. Preserve `projectId` and `name`. Group by project ID for reconciliation, then compare the deployment IDs within each group. Deployments can share a name and project.
- Interpret `created` as Unix milliseconds and preserve millisecond precision in UTC. Some documentation examples show digit strings. Confirm the source type and units before adapting them. Keep the original representation for audit.
- Preserve `state`, `url` and `target`. A null URL is meaningful. Never substitute a guessed hostname, a link to the latest build or a default environment for an unknown target.

Synthetic check for `deployments.json` — two deployments in one project. The initializing record has null URL and target, created at `2026-01-31T23:59:59.123Z`. The ready production record was created at `2026-01-30T13:45:10.000Z`. Metadata such as branch names stays in the original. This inventory cannot recreate source code, artifacts, domains, access policies or environment configuration.
