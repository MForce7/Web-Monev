# Google Drive storage and logbook backup deployment

## Google Drive

1. Copy `Code.gs` into the Apps Script project used by `VITE_APPS_SCRIPT_URL`.
2. Keep the project's Script Properties: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `ROOT_FOLDER_ID`.
3. To enable the Supabase status and pause/restore controls, add these Script Properties:
   - `SUPABASE_PROJECT_REF`: the project's ref from its Supabase URL.
   - `Supabase_Access_Token`: the scoped Supabase personal access token with `project_admin_read` permission to check status, plus the required project pause/restore write permission if those controls are used. Keep it only in Script Properties. The local `.env.local` file is not automatically available to Apps Script, so copy the variable value there in the Apps Script editor without adding a `VITE_` prefix.
4. Run `authorize_()` once and approve the requested Drive and URL Fetch permissions.
5. Deploy a new web app version using the same execution/access settings as the existing deployment, then update `VITE_APPS_SCRIPT_URL` only if the deployment URL changed.

The `usage` and `backup_*` actions are admin-only. Storage usage reports Monev-marked files separately from other Drive usage. Backup archives are stored in the `_logbook_backups` folder under the configured root folder. The app can only read backup manifests and archive parts through the Apps Script endpoint.

The `backup_attachment`, `finalize_restore_files`, and `cleanup_restore_files` actions are used during restore. They temporarily upload backed-up attachments, mark them for their original researcher after the database restore succeeds, and remove temporary files if restore fails.

## Migrating inline images from PostgreSQL to Drive

After deploying the current `Code.gs` as a new web app version, run `scripts/migrate-inline-images-to-drive.mjs` from the project root. The upload action permits an admin to move attachments for any report; regular users remain limited to their own reports.

The script reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_APPS_SCRIPT_URL` from `.env.local`. It does not need a `service_role` or Secret key. It uses the signed-in admin session plus a temporary RLS policy for database updates.

Before running the script, open Supabase Dashboard → **SQL Editor** on the same project and run these files in order:

1. `supabase/migrations/20261228120000_inline_image_drive_migration_helpers.sql` adds an index and batch RPCs, avoiding a full scan of base64 strings.
2. `supabase/temporary/enable_inline_image_drive_migration.sql` grants authenticated admins temporary access to count, list, and update only inline-image rows. Updates must set `storage_path` and clear `url`.

Log in to the app as admin. In browser Developer Tools → **Application** → **Local Storage**, open `sb-<project-ref>-auth-token` for the app domain and copy the `refresh_token` value. In PowerShell set `MONEV_ADMIN_REFRESH_TOKEN` to that value, then run `node scripts/migrate-inline-images-to-drive.mjs` to inspect the count and `node scripts/migrate-inline-images-to-drive.mjs --apply` to migrate. The script refreshes the admin access token as needed. Do not use the `sbp_...` Supabase Personal Access Token for this variable. After migration, run `supabase/temporary/disable_inline_image_drive_migration.sql` in SQL Editor to remove the temporary RLS policy and authenticated RPC grants. Log in to the app again afterward because the refresh token may have rotated while the script ran.

The `supabase_status`, `supabase_pause`, and `supabase_restore` actions use the Management API from Apps Script, so status and restore remain available while the Supabase project itself is paused. The pause action verifies the caller's Supabase session and admin role on the server; do not put the Management API token in the browser. Pausing disconnects the application and its users until restored. Supabase project management endpoints and permissions are documented in the [Management API reference](https://supabase.com/docs/reference/api/v1-pause-a-project) and [authentication guide](https://supabase.com/docs/reference/api/introduction).

## Supabase database

Apply the migration that creates the admin-only database procedures, then deploy the Edge Function:

```text
supabase db push --project-ref <project-ref>
supabase functions deploy logbook-backup --project-ref <project-ref>
supabase functions deploy storage-usage --project-ref <project-ref>
```

The `storage-usage` function reads database size through the `get_database_size_bytes` RPC using the server-side service-role key; it does not call the Supabase Management API and does not need a `MANAGEMENT_API_ACCESS_TOKEN`. The RPC is restricted to `service_role`. If the app still reports a Management API 401, the deployed `storage-usage` Edge Function is an older version; deploy the current function after applying the migration above. The function uses Supabase's built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, or `SUPABASE_SECRET_KEYS` when the legacy service-role secret is unavailable.

Do not expose these keys to the browser. Both functions verify the caller's session and admin profile before returning or changing protected data.

Only deploy to the production project after reviewing the migration and confirming the project's database schema. The delete action removes logbook rows for the selected years but deliberately does not delete researcher profiles or Google Drive files. Backups include the original bytes of Drive attachments referenced by `storage_path`.
