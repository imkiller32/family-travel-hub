# Family Travel Hub

A static family travel-expense dashboard hosted on Cloudflare Workers Static Assets, with Supabase Auth, Postgres and Realtime.

## Project layout

- `public/index.html` — dashboard markup and original theme
- `public/app.js` — authentication, Supabase data, Wallet, expenses, exports and shared UI helpers
- `public/itinerary.js` — day planner, activity editing and document management
- `public/itinerary-import-parser.js` — local PDF-text, CSV and JSON parsing helpers
- `public/document-import.js` — document selection, extraction, review and saving
- `public/workspace.css`, `public/document-import.css` — responsive workspace and import styles
- `public/sw.js` — versioned offline app shell
- `wrangler.jsonc` — Cloudflare Worker configuration (name must match the existing Worker)
- `supabase-schema.sql` — database schema and row-level security policies
- `japan-trip-seed.json` — backup of the original Japan trip seed data

## Local development

```bash
npm install
npm run dev
```

## Build and manage an itinerary

1. Choose your trip. In **Wallet**, expand **Upload documents or a folder** to store bookings, including files in nested folders. Folder uploads suggest categories from filenames; review these under **Manage document**. Failed uploads can be retried without uploading the successful files again.
2. Open **Itinerary → Build from documents**, or **Build itinerary** in Wallet. Read selected Wallet documents, or select files/a folder directly from your device. There is no bundled `docs/` directory and Google Drive is an external folder link, not an authenticated import source.
3. Review each suggested activity. Correct dates, local times, title, category, location, address and notes; uncheck anything you do not want. Possible duplicates start unselected. Unreadable or ambiguous documents keep missing details blank for you to fill in.
4. Select **Add selected to itinerary**. Wallet documents link to their new activity when they have no existing link. Local file import creates activities only; upload originals in Wallet first to retain and link them.
5. Use day buttons, search and activity filters to find plans. **Edit / reschedule** changes all activity details; **Duplicate** opens an editable copy. **Documents** links or moves tickets from Wallet. Deleting an activity keeps its original documents.

PDF text is extracted in the browser using a pinned, lazily loaded PDF.js reader. No AI service processes your files. Scans and images need manual details; external links can be opened for reference. CSV/JSON format help and a downloadable CSV template are available in the import dialog. Existing Supabase feature/document migrations are still prerequisites; this update introduces no new database migration.

**JSON backup** includes itinerary, packing, expenses, traveller profiles and document metadata. The original document files remain in private storage and are not embedded in the backup. Cached plans remain browsable when a data refresh fails; edits and uploads require a connection, as does opening private stored files.

## Verification

```bash
npm run check
npm test
npx playwright install chromium
npm run test:browser
```

The browser suite starts a temporary local server and uses an in-memory Supabase fixture. It does not sign in to the real project or write cloud data. It exercises activity management, actual PDF extraction, import review and retry, document links, folder upload, trip switching, offline controls, backups, narrow screens and accessibility. Browser screenshots are written to `/tmp/fth-ui-review` (override with `FTH_ARTIFACT_DIR`). On Linux, Chromium's standard runtime libraries must be installed.

## Deploy

```bash
npm run deploy
```

The frontend uses the Supabase project URL and publishable key. These are browser-side configuration values; never put a Supabase `service_role` or secret key in `public/` or commit one to Git.

Cloudflare Workers Builds can deploy this repository automatically on pushes to `main`.


## Google Drive folder links
Each trip can store one Google Drive folder URL. In an existing Supabase project, run `supabase-add-drive-folder.sql` once in the Supabase SQL Editor before deploying this app update. Then edit a trip and paste its Drive folder URL. The dashboard shows an **Open travel folder** link for that trip. Files remain in Google Drive; sharing permissions are managed by Google Drive.

## Personal documents and profile pictures

Wallet, Home quick access and itinerary ticket links show documents assigned to your selected traveller or shared with everyone. Without a selected profile, these views show shared documents. **Open document library** lists every traveller’s documents for updating categories, people and activity links. **Select all people** shares a document with everyone, including travellers added later; individual checkboxes limit it to the selected people.

Run `supabase-profile-pictures-migration.sql` in Supabase SQL Editor after the profiles migration to enable display pictures. In the profile chooser, use **Add picture**, **Change picture** or **Remove** for each traveller. JPG, PNG and WebP images up to 5 MB are cropped to a square and resized in the browser. Pictures are saved in the private `family-avatars` bucket and appear in the chooser and active profile button on every device. This migration is additive and can be run again safely.
