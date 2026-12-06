# Itinerary manager update

This update replaces the flat itinerary list with a day-wise timeline and adds editing, activity categories, optional end times and addresses, and direct access to documents linked to an itinerary item.

## Supabase migration required

Before deploying the updated frontend, open the Supabase SQL Editor for this project and run the contents of `supabase-itinerary-manager-migration.sql`.

The migration is additive. Existing itinerary entries are retained and receive `activity_type = 'Other'`, with blank end time and address values. No storage policies, existing trip data, expenses, or document files are changed.

## Frontend changes

- Uses native `date` and `time` inputs, including a separate optional end-time picker.
- Adds visible labels and mobile-safe sizing to prevent the date control from appearing as an unexplained blank column.
- Groups activities by date and sorts them by start time.
- Adds activity types: Flight, Train, Hotel, Local transport, Sightseeing, Restaurant / meal, Shopping and Other.
- Supports editing and deleting activities.
- Shows linked trip documents on the relevant activity card; uploaded files open in the existing document preview.
- Bumps the service-worker cache version so clients fetch the new app shell.
