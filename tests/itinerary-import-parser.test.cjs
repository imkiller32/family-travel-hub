const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../public/itinerary-import-parser.js');

const trip = { start_date: '2026-12-26', end_date: '2027-01-06' };
test('validates real calendar dates and handles a trip spanning New Year', () => {
  assert.equal(parser.validDate('2027-02-29'), false);
  assert.equal(parser.validDate('2028-02-29'), true);
  assert.equal(parser.parseDate('3 Jan', trip), '2027-01-03');
  assert.equal(parser.parseDate('27 December 2026', trip), '2026-12-27');
  assert.equal(parser.parseDate('December 27, 2026', trip), '2026-12-27');
  assert.equal(parser.parseDate('31/12/2026', trip), '2026-12-31');
  assert.equal(parser.parseDate('12/31/2026', trip), '2026-12-31');
  assert.equal(parser.parseDate('01/03/2027', trip), '');
  assert.equal(parser.parseDate('2027-02-30', trip), '');
});
test('converts explicit AM/PM and rejects invalid or unstated times', () => {
  assert.equal(parser.parseTime('12:10 am'), '00:10');
  assert.equal(parser.parseTime('12:10 PM'), '12:10');
  assert.equal(parser.parseTime('3:05 PM'), '15:05');
  assert.equal(parser.parseTime('24:00'), '');
  assert.equal(parser.parseTime('00:10 pm'), '');
  assert.equal(parser.parseTime(''), '');
});
test('CSV preserves commas, escaped quotes, CRLF and multiline booking notes', () => {
  const text = '\uFEFFdate,time,title,type,location,notes\r\n2026-12-28,09:30,"DisneySea, Tokyo",Sightseeing,Tokyo,"Use gate 2\nBring \"\"tickets\"\""\r\n';
  const rows = parser.parseDocument({ text, name: 'plans.csv', trip });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'DisneySea, Tokyo');
  assert.equal(rows[0].item_date, '2026-12-28');
  assert.equal(rows[0].item_time, '09:30');
  assert.equal(rows[0].notes, 'Use gate 2\nBring "tickets"');
});
test('CSV requires understandable headers and closed quoted fields', () => {
  assert.throws(() => parser.parseCSV('date,place\n2026-12-28,"Tokyo'), /not closed/);
  assert.throws(() => parser.parseCSV('amount,category\n42,hotel'), /date column/);
});
test('JSON export and plain activity arrays retain fields without inferring times', () => {
  const result = parser.parseDocument({ name: 'backup.json', trip, text: JSON.stringify({ itinerary: [{ item_date: '2027-01-03', title: 'Osaka → Mishima', activity_type: 'Train', address: 'Shin-Osaka Station', notes: 'Car 7', map_url: 'javascript:alert(1)' }] }) });
  assert.equal(result[0].activity_type, 'Train');
  assert.equal(result[0].item_time, '');
  assert.equal(result[0].address, 'Shin-Osaka Station');
  assert.equal(result[0].map_url, '');
  assert.equal(result[0].warnings.some(warning => /no time was assumed/i.test(warning)), true);
  assert.throws(() => parser.parseDocument({ name: 'bad.json', text: '{}', trip }), /array/);
});
test('extracts flight departure rather than booking issue date and preserves booking ref', () => {
  const result = parser.parseDocument({ name: 'Air India Flight.pdf', type: 'Flight', trip, text: 'Issued: 2026-11-15\nDeparture date: 2026-12-26\nDeparture time: 13:40\nArrival time: 23:10\nDEL → NRT\nFlight AI-358\nBooking reference: ABC123' });
  assert.equal(result.length, 1);
  assert.equal(result[0].item_date, '2026-12-26');
  assert.equal(result[0].item_time, '13:40');
  assert.equal(result[0].end_time, '23:10');
  assert.match(result[0].title, /DEL → NRT/);
  assert.match(result[0].notes, /ABC123/);
});
test('hotels produce check-in and check-out entries with explicitly printed times', () => {
  const result = parser.parseDocument({ name: 'Tokyo hotel.pdf', type: 'Hotel', trip, text: 'Booking date: 2026-09-15\nCheck-in: 27 Dec 2026\nCheck-in time: 15:00\nCheck-out: 30 Dec 2026\nCheck-out time: 11:00' });
  assert.equal(result.length, 2);
  assert.equal(result[0].item_date, '2026-12-27');
  assert.equal(result[0].item_time, '15:00');
  assert.equal(result[1].item_date, '2026-12-30');
  assert.equal(result[1].item_time, '11:00');
  assert.match(result[0].title, /Check in/);
  assert.match(result[1].title, /Check out/);
});
test('does not invent hotel dates from multiple unlabeled dates or scanned PDFs', () => {
  const dates = parser.parseDocument({ name: 'Tokyo hotel.pdf', trip, text: '2026-12-27 2026-12-30' });
  assert.equal(dates.length, 1);
  assert.equal(dates[0].item_date, '');
  assert.equal(dates[0].item_time, '');
  const scanned = parser.parseDocument({ name: 'Attraction.pdf', trip, text: '' });
  assert.equal(scanned[0].item_date, '');
  assert.equal(scanned[0].warnings.some(warning => /readable text/i.test(warning)), true);
});
test('skips visa and insurance documents when not an activity', () => {
  assert.deepEqual(parser.parseDocument({ name: 'visa.pdf', type: 'Visa', trip, text: 'Valid until 2027-02-06' }), []);
  assert.deepEqual(parser.parseDocument({ name: 'insurance.pdf', type: 'Insurance', trip, text: '2026-12-26' }), []);
});
test('marks duplicates against existing plans and within a newly imported batch', () => {
  const existing = [{ item_date: '2026-12-28', item_time: '09:00', title: 'DisneySea · Tokyo' }];
  const rows = parser.markDuplicates([
    { item_date: '2026-12-28', item_time: '09:00', title: 'DisneySea Tokyo' },
    { item_date: '2026-12-29', item_time: '', title: 'Tokyo Skytree' },
    { item_date: '2026-12-29', item_time: '', title: 'Tokyo Skytree' },
    { item_date: '2026-12-28', item_time: '18:00', title: 'DisneySea Tokyo' }
  ], existing);
  assert.deepEqual(rows.map(row => row.duplicate), [true, false, true, false]);
});
test('flags a structured date outside the trip while leaving it editable', () => {
  const result = parser.candidate({ date: '2027-02-01', title: 'Delayed flight' }, { trip });
  assert.equal(result.item_date, '2027-02-01');
  assert.equal(result.warnings.some(warning => /outside the trip/i.test(warning)), true);
});
