# Family Travel Hub – Vacation-first redesign

## UX changes
- Home is now a travel cockpit: next upcoming activity, one-tap directions, ticket quick access, packing progress, and task shortcuts.
- Expenses are secondary in the navigation and visual hierarchy.
- Mobile layout uses a thumb-friendly fixed bottom navigation, larger touch targets, stacked cards, and a bottom-sheet style document preview.
- Visual system refreshed with calmer travel-oriented colors, stronger hierarchy, clearer cards, and responsive spacing.

## Expense ↔ document workflow
- Expense rows now show directly clickable chips for every linked document.
- The Manage docs dialog has a separate Open action for each document, alongside its attach checkbox.
- Both paths use the same signed-URL preview for private Storage files; external links open directly.
- Existing many-to-many `expense_document_links` records are reused; no data migration is needed.

## Data and compatibility
- Preserves existing Supabase project configuration, authentication, RLS, Storage paths, trips, expenses, documents, itinerary and packing data.
- No SQL migration required.
- Service worker cache bumped to v5.
