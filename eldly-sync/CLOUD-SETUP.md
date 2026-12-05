# MySpace private cloud

Current production uses Neon Free and Vercel Hobby. See [ACCOUNTS.md](ACCOUNTS.md).

Required server variable: `DATABASE_URL`, supplied by the Neon integration.
Required browser flag: `VITE_ACCOUNT_BACKEND=private`.
Keep the original `VITE_SUPABASE_URL` as a stable local-cache namespace so existing device edits are preserved. Supabase is no longer contacted in this mode.

Database schema: `server/schema.sql`. Operator account creation: `scripts/create-account.mjs`. Do not rerun migration scripts or replace the live database when adding an account.

`supabase/` contains historical schemas and recovery material only. Original Supabase records were retained unchanged; a full private backup was verified before migration.

## Move to Aiven PostgreSQL

Create a private database on Aiven's Free PostgreSQL service. Use the server-only
`AIVEN_DATABASE_URL` and the project's PEM certificate as `AIVEN_DATABASE_CA`.
Set both for the deployment that should use Aiven. Keep the same app URL and
`VITE_SUPABASE_URL` so browsers retain their existing account cache and pending edits.

Rehearse the migration with a current PostgreSQL dump and an empty target.
Use `pg_dump --format=custom` and `pg_restore --single-transaction --no-owner --no-privileges`,
with verified TLS and a database role restricted to the app's database. Restore
the complete app database, including login and session tables, record revisions
and tombstones, friends, coins, and pending notifications. Restore the source's
access restrictions on the target before connecting the API, including its
revocations of public execute access to account and social functions. The historical
`server/migrate.mjs` import and browser backup exports cover different data.

Pause production writes for the final dump and restore. Compare source and target
table contents, account UUIDs, and sync revisions before switching production.
Smoke-test an existing session, a sync pull, a test write and its subsequent pull,
and notification processing on the new database. Keep the original Neon database
as a recovery copy. If any production writes have reached Aiven, copy those
changes back before switching writes to Neon.
