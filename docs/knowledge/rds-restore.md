# Tell an RDS data extract from a restorable backup

Documentation review only. The check below is a proposed exercise · 2026-12-13

## Problem

A directory of Parquet files may be useful for analytics but insufficient to restart the application on another host.

## Method

[Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ExportSnapshot.html) distinguishes data exported to S3 from a snapshot that can restore an instance. Record which artifact you have, its recovery point and the intended new engine. For a move, obtain compatible logical exports and schema definitions through the authorized database owner.

For PostgreSQL, [pg_dump](https://www.postgresql.org/docs/current/app-pgdump.html) covers one database. Inventory other databases and required roles, tablespaces and extensions separately. Document role mappings without copying credentials.

## Verification

For a customer table and an order table, compare row counts, orphaned order IDs, constraints and the next generated ID in an approved isolated restore. If only Parquet exists, mark the restore as untested.

## Limits

A row export can lose operational behavior. Keep production untouched. Review any SQL with the owner before a restore, since dump files can contain executable code.
