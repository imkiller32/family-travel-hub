# Family Travel Hub feature update

Run `supabase-feature-migration.sql` in Supabase SQL Editor before deploying. It is additive and preserves existing trips, expenses, family access and Drive links. Existing expense values are backfilled as the trip currency at rate 1.

Features: day-wise itinerary; shared packing checklist; document links with type/reference; browser Print to PDF; Excel-compatible CSV; offline app-shell and cached last-loaded data (read-only offline); multi-currency expenses. Exchange rate means one unit of paid currency equals X units of the trip's configured currency. PDF uses browser Print > Save as PDF. CSV opens in Excel but is not native XLSX. Offline changes require connectivity.


Document centre update: private Supabase Storage bucket `trip-documents`; PDF/JPEG/PNG/WebP uploads up to 20 MiB; signed preview URLs; optional itinerary association; existing external URLs and Google Drive folder links remain supported. Run `supabase-storage-documents-migration.sql` before deploying the updated frontend.
