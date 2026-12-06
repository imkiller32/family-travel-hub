# Travel companion UX and expense-document links

## What changed
- Repositions the app as a travel companion: hero copy, Home, Itinerary, Travel Wallet, Essentials and Expenses navigation.
- Adds a Home view with the next itinerary item, map link and quick access to recently added travel documents.
- Makes mobile navigation a fixed bottom bar, reduces dashboard clutter, and renders expense rows as compact cards on small screens.
- Moves spending breakdown into the Expenses section so it no longer dominates the main travel view.
- Adds document attachment selection to each expense. Existing documents can be linked to multiple expenses without duplicating Storage objects.
- Adds an upload shortcut from the attachment dialog to Travel Wallet; upload there, then attach the new document.
- Bumps service-worker cache version so updated UI assets are fetched after deployment.

## Required database migration
Run `supabase-expense-document-links-migration.sql` in Supabase SQL Editor after the existing feature and document-centre migrations. This creates only the mapping table; it does not alter or delete trips, expenses, documents or Storage objects.

## Deploy
Commit and push the updated `public/index.html`, `public/sw.js`, migration SQL and this note. Apply the SQL migration separately before using expense attachments.

## Notes
- Existing trip documents remain in the private `trip-documents` bucket.
- The mapping table enforces that an expense and its attached document belong to the same trip.
- Existing family access remains the authorization basis.
- The app still requires an internet connection for creating or changing mappings; cached offline mode remains read-only.
