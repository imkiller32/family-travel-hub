# Update v7: accessibility, profiles, next-stop tickets

## Apply
1. Run `supabase-profiles-migration.sql` once in the Supabase SQL Editor (the app still loads without it; profiles just stay empty).
2. Extract this folder over your repo, commit, push to `main`.

## What changed
- **Accessibility:** labels linked to inputs, names on all fields and close buttons, dialog roles, Escape closes dialogs, toast announced to screen readers, nav icons hidden from them, `aria-current` on the active tab, darker muted text/placeholders (AA contrast), small text raised to 12px.
- **Mobile:** trip total visible again, toast no longer covers the bottom nav, safe-area support.
- **Next stop:** dates formatted, finished trips say "Trip complete", time of day respected.
- **Profiles:** "Who's travelling?" picker after sign-in, remembered per device, switch from the top bar. Deep links: `/?who=mom` and `/?who=mom&go=next` (opens Mom's next ticket). Names must match the profile name, case-insensitive.
- **Tickets:** upload form has "Who is this for?" (empty = everyone). The Next Stop card shows the documents linked to that activity that are for you or everyone.
- **Itinerary:** add-activity form is collapsed behind a button; schedule shows first.
- **Live sync** now covers itinerary, packing, documents and profiles.
- **PWA:** manifest linked, icons added, service worker is network-first so updates arrive without bumping the cache name (now v7).

To get a ticket onto the Next Stop card: upload it in Wallet, choose the activity under "Link to activity", and tick the people it is for.
