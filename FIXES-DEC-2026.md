# Family Travel Hub – December 2026 fixes

This update is based on the stable login/init ZIP and includes:

1. Stable, single-flight Supabase initialization and one-time auth listener registration.
2. Correct online/offline rendering order: online state is set before rendering; offline state is set before rendering cached data. This prevents controls remaining disabled after a successful reconnect.
3. Delegated capture-phase navigation for Home, Itinerary, Travel Wallet, Essentials, Expenses, and in-page data-goto links. This avoids relying on individual onclick properties for section navigation.

No database schema, trip, expense, or document data is changed by this frontend update. Existing Supabase Storage policies are not modified.

## Apply

Extract this ZIP over your existing repository, review the changes, then commit and push to `main` to trigger the Cloudflare deployment. Keep your existing Supabase URL and publishable/anon key configuration. Do not replace them with a service-role key.


## December 6, 2026 – missing expense-document modal and click-handler initialization

- Added the missing expense-document attachment modal and its expected controls (`expenseDocsChoices`, `uploadFromExpense`, and `saveExpenseDocs`).
- Guarded optional expense-document controls so a missing element cannot abort the remaining application setup.
- Installed delegated navigation handling before optional feature handlers and exposed an installation marker for browser diagnostics.
- Bumped the service-worker shell cache to v4 so deployed clients fetch the updated app shell.
