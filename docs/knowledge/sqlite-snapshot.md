# Keep a consistent copy of a local SQLite app

Tested with SQLite 3.54.1 in memory · 2026-12-13

## Problem

Copying a database while an application is writing can leave recent changes out of the archive.

## Method

Use the app’s backup feature first. If it supports direct access to its SQLite store, use a trusted reader implementing the [SQLite backup API](https://www.sqlite.org/backup.html) to take a consistent snapshot into a new private file. Preserve associated media separately. Never overwrite the live database.

On a disposable copy, run both [SQLite checks](https://www.sqlite.org/pragma.html#pragma_integrity_check) with a trusted, isolated reader.

~~~sql
PRAGMA integrity_check;
PRAGMA foreign_key_check;
~~~

## Verification

A valid test database with a document and one attachment returned `ok` and no foreign-key rows. A second copy with an orphan still returned `ok` for integrity but the foreign-key check identified one broken link. Repeat with synthetic records in your reader.

## Limits

These checks only see declared relationships. Missing external media and undocumented app semantics require independent checks. Do not attempt to unlock a protected store.
