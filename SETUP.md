# Family Travel Hub — deployment notes

This repository is configured for the existing Cloudflare Worker named `family-travel-hub`.

## Cloudflare Git deployment

Connect the existing Worker to this GitHub repository under Workers & Pages → `family-travel-hub` → Settings → Builds. Select the `main` branch. The project is static HTML in `public/`; `wrangler.jsonc` points Workers Static Assets at that directory. Use `npm install` as the build command if the dashboard requires one, and `npx wrangler deploy` as the deploy command.

The Worker name in `wrangler.jsonc` must remain exactly `family-travel-hub` to match the existing Worker.

## Supabase safety

The browser app contains only the Supabase project URL and publishable key. Never add a Supabase secret/service-role key to this repository, frontend, or GitHub Actions variables used for static frontend code.

The existing Supabase database and authentication users are independent of this Git repository. Deploying frontend changes does not reset or delete trips or expenses.


## Updating an existing database for Drive folders
Before deploying the Drive-folder feature, run the contents of `supabase-add-drive-folder.sql` in Supabase SQL Editor. This adds an optional `drive_folder_url` column to existing trips and does not change existing trip or expense records.
