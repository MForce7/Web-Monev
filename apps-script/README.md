# Google Drive storage and logbook backup deployment

## Google Drive

1. Copy `Code.gs` into the Apps Script project used by `VITE_APPS_SCRIPT_URL`.
2. Keep the project's Script Properties: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `ROOT_FOLDER_ID`.
3. Run `authorize_()` once and approve the requested Drive and URL Fetch permissions.
4. Deploy a new web app version using the same execution/access settings as the existing deployment, then update `VITE_APPS_SCRIPT_URL` only if the deployment URL changed.

The `usage` and `backup_*` actions are admin-only. Storage usage reports Monev-marked files separately from other Drive usage. Backup archives are stored in the `_logbook_backups` folder under the configured root folder. The app can only read backup manifests and archive parts through the Apps Script endpoint.

The `backup_attachment`, `finalize_restore_files`, and `cleanup_restore_files` actions are used during restore. They temporarily upload backed-up attachments, mark them for their original researcher after the database restore succeeds, and remove temporary files if restore fails.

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
