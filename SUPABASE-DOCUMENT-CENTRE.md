# Supabase document centre deployment

## What this update changes
- Keeps the existing shared Supabase login and `family_access` authorization model.
- Keeps the existing trip-level Google Drive folder URL unchanged.
- Keeps existing external `trip_documents.url` links readable and usable.
- Adds a private `trip-documents` Storage bucket with a 20 MiB object limit.
- Adds metadata for uploaded filename, MIME type, size, uploader, notes and optional itinerary association.
- Supports PDF and JPG/PNG/WebP preview through short-lived signed URLs.
- Preserves the existing responsive CSS and adds mobile-specific document controls.

## Deploy safely
1. Back up the Supabase database and current GitHub `main` branch.
2. Open Supabase SQL Editor and run `supabase-storage-documents-migration.sql`.
3. Confirm the migration succeeds and the `trip-documents` bucket is private.
4. Deploy the updated `public/index.html` through the existing GitHub -> Cloudflare flow.
5. Test with a disposable PDF and image before uploading important travel documents.

Do not run `supabase-schema.sql` again on a live database as a substitute for this migration.
Do not expose a Supabase service-role key in frontend code. This app uses the existing publishable key and authenticated session.

## Upload behavior
- Accepted: PDF, JPEG, PNG, WebP.
- Maximum: 20 MiB per file.
- Files are stored under `<trip-id>/<document-id>/<filename>`.
- Preview links are signed for five minutes.
- The document centre supports uploaded files and existing external URL records.
- Google Drive remains a separate optional trip-level link.

## Rollback note
Do not drop the bucket or columns as a routine rollback: that would remove uploaded files or metadata. If a frontend rollback is needed, restore the previous frontend while retaining the additive database migration.
