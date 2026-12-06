# Family Travel Hub – UI and document-centre update

## Changes
- Removed automatic PDF parsing and all automatic itinerary-building triggers. Itinerary entries are created and edited manually by the user.
- Reworked the Travel Document Centre into a collapsible section.
- Added a dedicated searchable All Trip Documents modal. It searches all documents for the selected trip, including files that are not linked to an itinerary stop or traveller.
- Added per-document category editing (Flight, Hotel, Attraction, Visa, Insurance, Transport, Other), persisted to the existing `trip_documents.document_type` field.
- Kept document-to-itinerary and traveller assignments editable.
- The itinerary stop view now only displays documents shared with everyone or assigned to the active traveller.
- Folder uploads retain the selected traveller assignments.
- Updated the service-worker cache version so deployed clients fetch the refreshed app shell.

## Database
No schema migration is required. The update reuses the existing `trip_documents.document_type`, `itinerary_item_id`, and `traveler_ids` fields and existing private Storage setup.
