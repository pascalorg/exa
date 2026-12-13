# Social archive checks

The profile reads one complete ActivityStreams OrderedCollection with inline orderedItems of type Create and embedded objects of type Note. It requires string actor, activity and note identifiers, timestamp with offset, and text content. It preserves the order of the array. Use a separate profile for edits, shares, deleted objects, link-only items or multilingual content maps. Never silently drop events to fit this profile.

The object ID identifies the note. The activity ID identifies the creation event. Keep both as strings. The fixture has a reply before its parent, two recipient lists on the notes and one attachment reference. The two records can be related locally without network access. Treat a missing parent as an unresolved reference. Do not fabricate a parent or discard the reply.

The profile copies object-level to, cc and attachment values when supplied. Activity-level addressing, blind recipients, moderation labels and other extensions may remain only in the original. Missing recipients imply unknown visibility. Preserve access restrictions outside the conversion and check destination policy separately. Keep original HTML inert and sanitize it if a separate trusted viewer will display it. A media URL alone does not preserve the file.

See [ActivityStreams Core on collections](https://www.w3.org/TR/activitystreams-core/#collections) and the [ActivityStreams Vocabulary](https://www.w3.org/TR/activitystreams-vocabulary/).
