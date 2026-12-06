# Family Travel Hub

A static family travel-expense dashboard hosted on Cloudflare Workers Static Assets, with Supabase Auth, Postgres and Realtime.

## Project layout

- `public/index.html` — dashboard frontend
- `wrangler.jsonc` — Cloudflare Worker configuration (name must match the existing Worker)
- `supabase-schema.sql` — database schema and row-level security policies
- `japan-trip-seed.json` — backup of the original Japan trip seed data

## Local development

```bash
npm install
npm run dev
```

## Deploy

```bash
npm run deploy
```

The frontend uses the Supabase project URL and publishable key. These are browser-side configuration values; never put a Supabase `service_role` or secret key in `public/` or commit one to Git.

Cloudflare Workers Builds can deploy this repository automatically on pushes to `main`.


## Google Drive folder links
Each trip can store one Google Drive folder URL. In an existing Supabase project, run `supabase-add-drive-folder.sql` once in the Supabase SQL Editor before deploying this app update. Then edit a trip and paste its Drive folder URL. The dashboard shows an **Open travel folder** link for that trip. Files remain in Google Drive; sharing permissions are managed by Google Drive.
