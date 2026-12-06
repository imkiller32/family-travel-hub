# Family Travel Hub – December 2026 fixes

This update is based on the stable login/init ZIP and includes:

1. Stable, single-flight Supabase initialization and one-time auth listener registration.
2. Correct online/offline rendering order: online state is set before rendering; offline state is set before rendering cached data. This prevents controls remaining disabled after a successful reconnect.
3. Delegated capture-phase navigation for Home, Itinerary, Travel Wallet, Essentials, Expenses, and in-page data-goto links. This avoids relying on individual onclick properties for section navigation.

No database schema, trip, expense, or document data is changed by this frontend update. Existing Supabase Storage policies are not modified.

## Apply

Extract this ZIP over your existing repository, review the changes, then commit and push to `main` to trigger the Cloudflare deployment. Keep your existing Supabase URL and publishable/anon key configuration. Do not replace them with a service-role key.
