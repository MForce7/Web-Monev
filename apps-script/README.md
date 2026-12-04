# Storage usage deployment

## Google Drive

1. Copy `Code.gs` into the Apps Script project used by `VITE_APPS_SCRIPT_URL`.
2. Keep the project's Script Properties: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `ROOT_FOLDER_ID`.
3. Run `authorize_()` once and approve the requested Drive and URL Fetch permissions.
4. Deploy a new web app version using the same execution/access settings as the existing deployment, then update `VITE_APPS_SCRIPT_URL` only if the deployment URL changed.

The `usage` action is admin-only. It reports the Monev-marked files separately from all other Drive usage.

## Supabase database

Deploy the Edge Function:

```text
supabase functions deploy storage-usage --project-ref <project-ref>
```

In the Supabase project's Edge Function secrets, add `MANAGEMENT_API_ACCESS_TOKEN` with a Management API token that can read the project's database. Secret names beginning with `SUPABASE_` are reserved by Supabase. Keep this token server-side; do not put it in frontend environment variables or commit it to the repository. New production secrets are available to Edge Functions without redeploying them.
