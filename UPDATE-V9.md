# Update v9: build the itinerary from your tickets

Needs `supabase-profiles-migration.sql` from v7 (safe to re-run). No new migration.

## How it works
Open **Itinerary** (or tap **Build from tickets**). The app reads every ticket PDF not yet linked to a stop, right in the browser (pdf.js, no AI, no server), and proposes itinerary entries:
- **Flights:** date, departure/arrival time, route (e.g. DEL → NRT), flight number, booking ref.
- **Hotels:** a check-in entry and a check-out entry with times.
- **Trains, attractions, other:** date and time, titled from the ticket name.
- Visa and insurance documents are skipped. Photos/scans can't be read and are listed as "couldn't place".

Nothing is saved until you review the list, fix any date/time/title, and tap **Add selected to itinerary**. Added tickets are linked to their stop and appear on the Next Stop card. Items that look like duplicates are unticked.

## Manual tagging (unchanged)
In Wallet, each document has **Shown on stop** and **For:** controls, and the upload form has "Who is this for?". These are never overwritten.

Tip: name tickets clearly and set the document type (Flight, Hotel, Train, Attraction) when uploading; the type decides which reader is used.
