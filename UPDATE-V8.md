# Update v8: automatic ticket matching

Re-run `supabase-profiles-migration.sql` (safe to repeat; it adds `family_members.match_names`).

## How tickets reach the Next Stop card
1. Sign in, pick your profile. In the picker, open **Names as printed on tickets** and enter each person's name the way it appears on tickets (e.g. `SHARMA/RAJESH, Rajesh Sharma`).
2. The app reads your uploaded PDFs in the browser (pdf.js, no AI, nothing leaves your Supabase) and links each to the best-matching itinerary activity (date, flight code, place names, document type) and, for Flight/Visa/Insurance documents, to the people named on it. It runs automatically after sign-in and from **Match tickets to my trip** in Wallet.
3. Anything it is unsure about stays unlinked. In Wallet each document has **Shown on stop** and **For:** controls to fix it in one tap. Manual choices are never overwritten.

Notes: hotel and attraction vouchers are shown to everyone; scanned images and photos cannot be read, so tag those once in Wallet. Matching needs itinerary activities with a date, and a title or location that appears on the ticket.
