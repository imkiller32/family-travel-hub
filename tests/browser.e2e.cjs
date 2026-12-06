/* Run against an isolated in-memory Supabase fixture; no real account or cloud writes. */
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, mkdir, mkdtemp, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');

function bookingPDF() {
  const lines = ['Flight AI-358', 'DEL -> NRT', 'Departure date: 2027-01-02', 'Departure time: 13:40', 'Arrival time: 23:10', 'Booking reference: PDF123'];
  const content = `BT /F1 12 Tf 50 750 Td 18 TL ${lines.map(line => `(${line}) Tj T*`).join(' ')} ET`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

function installFixture() {
  localStorage.setItem('active_traveler_skip', '1');
  localStorage.setItem('active_traveler', 'person-a');
  const trip = { id: 'trip-a', name: 'Japan with the family', destination: 'Tokyo · Osaka', start_date: '2027-01-01', end_date: '2027-01-04', currency: 'INR', drive_folder_url: 'https://drive.google.com/drive/folders/example' };
  const second = { ...trip, id: 'trip-b', name: 'A weekend away' };
  const first = { id: 'activity-a', trip_id: trip.id, title: 'Explore Tokyo', item_date: '2027-01-01', item_time: '09:00', end_time: '11:00', activity_type: 'Sightseeing', location: 'Asakusa', address: '', map_url: '', notes: 'Meet by the entrance' };
  const secondActivity = { ...first, id: 'activity-b', title: 'Train to Osaka', item_date: '2027-01-02', activity_type: 'Train', location: 'Tokyo Station' };
  const doc = { id: 'doc-a', trip_id: trip.id, title: 'Tokyo tickets', document_type: 'Attraction', url: 'https://example.com/ticket', itinerary_item_id: first.id, reference: 'ABC123', notes: '', traveler_ids: [] };
  window.__db = { family_access: [{ user_id: 'test-user' }], trips: [trip, second], itinerary_items: [first, secondActivity], trip_documents: [doc, { ...doc, id: 'doc-b', title: 'Osaka train booking', itinerary_item_id: null, document_type: 'Transport' }, { ...doc, id: 'doc-c', title: 'Air India Flight', original_filename: 'Air India Flight.pdf', document_type: 'Flight', reference: '', storage_path: 'trip-a/doc-c/flight.pdf', mime_type: 'application/pdf', itinerary_item_id: null }], packing_items: [], expenses: [], expense_document_links: [], family_members: [] };
  window.__writes = [];
  window.__uploads = [];
  window.__avatarUploads = [];
  window.__removed = [];
  window.__db.family_members = [{ id: 'person-a', label: 'Alex', avatar_path: null }, { id: 'person-b', label: 'Bella', avatar_path: null }, { id: 'person-c', label: 'Casey', avatar_path: null }];
  function query(table) {
    let action = 'select', payload, single = false;
    const filters = [];
    const builder = {
      select() { return builder; }, order() { return builder; },
      eq(key, value) { filters.push(row => row[key] === value); return builder; },
      is(key, value) { filters.push(row => (row[key] ?? null) === value); return builder; },
      in(key, values) { filters.push(row => values.includes(row[key])); return builder; },
      insert(value) { action = 'insert'; payload = value; return builder; },
      upsert(value) { action = 'upsert'; payload = value; return builder; },
      update(value) { action = 'update'; payload = value; return builder; },
      delete() { action = 'delete'; return builder; },
      single() { single = true; return builder; }, maybeSingle() { single = true; return builder; },
      then(resolve, reject) {
        return (async () => {
          if (action !== 'select' && window.__delayNextWrite) {
            const delay = window.__delayNextWrite; window.__delayNextWrite = 0;
            await new Promise(done => setTimeout(done, delay));
          }
          if (action !== 'select' && window.__failNextWrite) {
            const message = window.__failNextWrite; window.__failNextWrite = '';
            return { data: null, error: { message } };
          }
          const rows = window.__db[table] || [];
          let affected = rows.filter(row => filters.every(filter => filter(row)));
          if (action === 'insert' || action === 'upsert') {
            const input = Array.isArray(payload) ? payload : [payload];
            affected = input.map(row => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }));
            for (const row of affected) {
              const existing = rows.find(existing => existing.id === row.id);
              if (existing && action === 'insert') return { data: null, error: { message: 'Duplicate key', code: '23505' } };
              if (existing) Object.assign(existing, row); else rows.push(row);
            }
          } else if (action === 'update') {
            affected.forEach(row => Object.assign(row, payload));
          } else if (action === 'delete') {
            window.__db[table] = rows.filter(row => !affected.includes(row));
            if (table === 'itinerary_items') window.__db.trip_documents.forEach(doc => { if (affected.some(row => row.id === doc.itinerary_item_id)) doc.itinerary_item_id = null; });
          }
          if (action !== 'select') window.__writes.push({ table, action, payload, ids: affected.map(row => row.id) });
          return { data: JSON.parse(JSON.stringify(single ? affected[0] || null : affected)), error: single && !affected.length ? { message: 'No matching row' } : null };
        })().then(resolve, reject);
      }
    };
    return builder;
  }
  const channel = { on() { return channel; }, subscribe(callback) { callback('SUBSCRIBED'); return channel; } };
  window.__mockClient = {
    from: query, channel: () => channel, removeChannel() {},
    auth: { getSession: async () => ({ data: { session: { user: { id: 'test-user' } } } }), onAuthStateChange() {}, signOut: async () => ({}) },
    storage: { from: bucket => ({
      upload: async (filePath, file) => {
        if (bucket === 'family-avatars') {
          const image = await createImageBitmap(file);
          window.__avatarUploads.push({ path: filePath, type: file.type, size: file.size, width: image.width, height: image.height }); image.close();
        } else window.__uploads.push({ path: filePath, filename: file.name });
        await new Promise(done => setTimeout(done, 40)); return { error: null };
      },
      remove: async paths => { window.__removed.push({ bucket, paths }); return { error: null }; },
      createSignedUrl: async () => ({ data: { signedUrl: bucket === 'family-avatars' ? '/icon-192.png' : '/fixture.pdf' }, error: null })
    }) }
  };
}

async function checkPersonalDocuments(page, artifactDir) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(async () => {
    const base = window.__db.trip_documents[0];
    window.__db.trip_documents.push(
      { ...base, id: 'personal-a', title: 'Alex visa', document_type: 'Visa', traveler_ids: ['person-a'], created_at: '2030-01-01' },
      { ...base, id: 'personal-b', title: 'Bella insurance', document_type: 'Insurance', traveler_ids: ['person-b'], created_at: '2030-01-02' },
      { ...base, id: 'other-trip-doc', trip_id: 'trip-b', title: 'Other trip ticket' }
    );
    await loadAll(true);
    renderNextDocs({ id: 'activity-a' });
  });
  assert.equal(await page.locator('#documentsList [data-document-id="personal-a"]').count(), 1);
  assert.equal(await page.locator('#documentsList [data-document-id="personal-b"]').count(), 0);
  assert.equal(await page.locator('#documentsList [data-document-id="other-trip-doc"]').count(), 0);
  assert.equal(await page.locator('#walletQuick [data-preview-doc="personal-b"],#nextDocs [data-preview-doc="personal-b"]').count(), 0);
  assert.equal(await page.locator('#walletQuick [data-preview-doc="personal-a"],#nextDocs [data-preview-doc="personal-a"]').count(), 2);
  assert.equal(await page.locator('#itineraryList [data-it-doc="personal-b"]').count(), 0);
  assert.match(await page.locator('#walletViewTitle').textContent(), /Alex/);
  assert.equal(await page.locator('a[href="https://drive.google.com/drive/folders/example"]').count(), 1, 'Drive folder has one entry point');
  await page.locator('#docSearch').fill('Bella');
  assert.equal(await page.locator('#documentsList .document-card').count(), 0, 'Search respects profile');
  await page.locator('#docSearch').fill('');
  await page.locator('#docFilter').selectOption('Visa');
  assert.equal(await page.locator('#documentsList .document-card').count(), 1);
  await page.locator('#docFilter').selectOption('');
  const colors = await page.locator('#documentsList .document-card').evaluateAll(cards => cards.map(card => getComputedStyle(card).borderLeftColor));
  assert.ok(new Set(colors).size >= 3, 'Document categories have distinct colours');
  await page.screenshot({ path: path.join(artifactDir, 'wallet-desktop.png'), fullPage: true });

  await page.locator('#openAllDocs').click();
  const card = page.locator('#allDocsList [data-document-id="personal-b"]');
  assert.equal(await card.count(), 1, 'Management library includes other profiles');
  await card.locator('.document-manage > summary').click();
  await card.locator('[data-doc-category]').selectOption('Hotel');
  await page.waitForFunction(() => window.__db.trip_documents.find(doc => doc.id === 'personal-b').document_type === 'Hotel');
  assert.equal(await card.locator('.document-manage').getAttribute('open') !== null, true, 'Editing preserves the open manager');
  await card.locator('[data-select-all-travelers]').click();
  await page.waitForFunction(() => !window.__db.trip_documents.find(doc => doc.id === 'personal-b').traveler_ids.length);
  assert.equal(await card.locator('[data-traveler-option]:checked').count(), 3);
  assert.equal(await page.locator('#documentsList [data-document-id="personal-b"]').count(), 1, 'Shared document appears immediately');
  await card.locator('[data-traveler-option][value="person-a"]').uncheck();
  await page.waitForFunction(() => window.__db.trip_documents.find(doc => doc.id === 'personal-b').traveler_ids.length === 2);
  await card.locator('[data-traveler-option][value="person-c"]').uncheck();
  await page.waitForFunction(() => window.__db.trip_documents.find(doc => doc.id === 'personal-b').traveler_ids.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__db.trip_documents.find(doc => doc.id === 'personal-b').traveler_ids), ['person-b']);
  assert.equal(await page.locator('#documentsList [data-document-id="personal-b"]').count(), 0);
  await page.evaluate(() => { window.__failNextWrite = 'People update interrupted'; });
  await card.locator('[data-select-all-travelers]').click();
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('People update interrupted'));
  await page.waitForFunction(() => document.querySelectorAll('#allDocsList [data-document-id="personal-b"] [data-traveler-option]:checked').length === 1);
  assert.deepEqual(await page.evaluate(() => window.__db.trip_documents.find(doc => doc.id === 'personal-b').traveler_ids), ['person-b']);
  await page.locator('#allDocsTraveler').selectOption('person-a');
  assert.equal(await card.count(), 0);
  await page.locator('#allDocsModal [data-close]').click();

  await page.locator('#walletProfileBtn').click();
  await page.locator('[data-who="person-b"]').click();
  assert.equal(await page.locator('#documentsList [data-document-id="personal-b"]').count(), 1);
  assert.equal(await page.locator('#documentsList [data-document-id="personal-a"]').count(), 0);
  await page.evaluate(() => setTraveler(''));
  assert.equal(await page.locator('#documentsList [data-document-id^="personal-"]').count(), 0, 'No profile shows shared documents only');
  await page.evaluate(() => setTraveler('person-a'));
  const uploadPeople = page.locator('#docTravelers');
  await uploadPeople.locator('[data-traveler-option][value="person-b"]').uncheck();
  assert.deepEqual(await page.evaluate(() => selectedTravelers().traveler_ids), ['person-a', 'person-c']);
  await page.locator('#docSearch').fill('Tokyo');
  assert.equal(await uploadPeople.locator('[data-traveler-option]:checked').count(), 2, 'Upload selection survives filtering');
  await page.locator('#docSearch').fill('');
  await uploadPeople.locator('[data-select-all-travelers]').click();
  assert.deepEqual(await page.evaluate(() => selectedTravelers()), { traveler_ids: [] });
  await page.setViewportSize({ width: 390, height: 844 });
}

async function checkProfilePictures(page, artifactDir) {
  await page.locator('#whoBtn').click();
  const picture = { name: 'portrait.png', mimeType: 'image/png', buffer: await page.screenshot() };
  let chooser = page.waitForEvent('filechooser');
  await page.locator('[data-avatar-upload="person-a"]').click();
  await (await chooser).setFiles(picture);
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent === 'Picture saved for Alex.');
  const firstPath = await page.evaluate(() => window.__db.family_members[0].avatar_path);
  assert.match(firstPath, /^person-a\/.+\.jpg$/);
  assert.deepEqual(await page.evaluate(() => ({ width: window.__avatarUploads[0].width, height: window.__avatarUploads[0].height, type: window.__avatarUploads[0].type })), { width: 256, height: 256, type: 'image/jpeg' });
  await page.waitForFunction(() => document.querySelector('#whoBtn .profile-avatar img')?.complete);
  await page.screenshot({ path: path.join(artifactDir, 'profile-pictures-mobile.png') });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Profile chooser fits mobile');
  const audit = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(audit.violations.filter(v => ['critical', 'serious'].includes(v.impact)).map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], 'Profile chooser accessibility audit');

  await page.evaluate(() => { window.__failNextWrite = 'Picture update interrupted'; });
  chooser = page.waitForEvent('filechooser');
  await page.locator('[data-avatar-upload="person-a"]').click();
  await (await chooser).setFiles(picture);
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent.includes('Picture update interrupted'));
  assert.equal(await page.evaluate(() => window.__db.family_members[0].avatar_path), firstPath, 'Failed replacement keeps the current picture');
  assert.equal(await page.evaluate(() => window.__removed.some(row => row.paths.includes(window.__avatarUploads[1].path))), true, 'Failed replacement cleans up the new upload');
  assert.equal(await page.evaluate(path => window.__removed.some(row => row.paths.includes(path)), firstPath), false);

  chooser = page.waitForEvent('filechooser');
  await page.locator('[data-avatar-upload="person-a"]').click();
  await (await chooser).setFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent.includes('could not be opened'));
  assert.equal(await page.evaluate(() => window.__avatarUploads.length), 2, 'Invalid picture never uploads');
  chooser = page.waitForEvent('filechooser');
  await page.locator('[data-avatar-upload="person-a"]').click();
  await (await chooser).setFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent.includes('up to 5 MB'));
  assert.equal(await page.evaluate(() => window.__avatarUploads.length), 2, 'Oversize picture never uploads');

  chooser = page.waitForEvent('filechooser');
  await page.locator('[data-avatar-upload="person-a"]').click();
  await (await chooser).setFiles(picture);
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent === 'Picture saved for Alex.');
  assert.notEqual(await page.evaluate(() => window.__db.family_members[0].avatar_path), firstPath);
  assert.equal(await page.evaluate(path => window.__removed.some(row => row.paths.includes(path)), firstPath), true, 'Successful replacement removes the old picture');
  await page.evaluate(async () => { avatarUrls.clear(); await loadAll(true); });
  await page.waitForFunction(() => document.querySelector('#whoList [data-who="person-a"] img')?.complete);

  await page.locator('[data-avatar-upload="person-b"]').click();
  await page.locator('#profilePhotoFile').setInputFiles(picture);
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent === 'Picture saved for Bella.');
  assert.match(await page.evaluate(() => window.__db.family_members[1].avatar_path), /^person-b\//, 'Pictures are stored per profile');
  await page.evaluate(() => { offlineMode = true; render(); });
  assert.equal(await page.locator('[data-avatar-upload="person-a"]').isDisabled(), true);
  assert.equal(await page.locator('[data-avatar-remove="person-b"]').isDisabled(), true);
  assert.equal(await page.locator('#docTravelers [data-select-all-travelers]').isDisabled(), true);
  await page.evaluate(() => { offlineMode = false; render(); });
  await page.locator('[data-avatar-remove="person-a"]').click();
  await page.waitForFunction(() => document.getElementById('profilePhotoStatus').textContent === 'Picture removed for Alex.');
  assert.equal(await page.locator('#whoBtn .profile-avatar img').count(), 0, 'Initials return after removal');
  assert.ok(await page.evaluate(() => window.__db.family_members[1].avatar_path), 'Another profile keeps its picture');
  await page.locator('#whoSkip').click();
}

async function run() {
  const root = path.resolve(__dirname, '../public');
  const server = createServer(async (req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (name === '/fixture.pdf') { res.writeHead(200, { 'content-type': 'application/pdf' }); res.end(bookingPDF()); return; }
      const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
      if (!file.startsWith(root + path.sep)) throw new Error('Invalid path');
      const body = await readFile(file);
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': mime }); res.end(body);
    } catch { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    await context.addInitScript(installFixture);
    await context.route('https://**/*', route => {
      if (route.request().url().includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: 'window.supabase={createClient:()=>window.__mockClient};' });
      if (/pdfjs-dist@4\.10\.38\/build\/pdf(?:\.worker)?\.min\.mjs/.test(route.request().url())) {
        const file = route.request().url().includes('pdf.worker') ? 'pdf.worker.min.mjs' : 'pdf.min.mjs';
        return route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, path: require.resolve(`pdfjs-dist/build/${file}`) });
      }
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    const page = await context.newPage();
    const artifactDir = process.env.FTH_ARTIFACT_DIR || '/tmp/fth-ui-review';
    await mkdir(artifactDir, { recursive: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.goto(address);
    await page.waitForFunction(() => document.getElementById('heroTitle').textContent === 'Japan with the family');
    await page.locator('[data-tab="itinerary"]').click();
    await page.locator('[data-planner-day="2027-01-03"]').click();
    await page.locator('[data-planner-add="2027-01-03"]').click();
    assert.equal(await page.locator('#itDate').inputValue(), '2027-01-03');
    await page.locator('#itTitle').fill('Visit Osaka Castle');
    await page.locator('#itLocation').fill('Osaka');
    await page.locator('#itSubmit').click();
    await page.waitForFunction(() => window.__db.itinerary_items.some(row => row.title === 'Visit Osaka Castle'));
    await page.locator('[data-planner-day=""]').click();
    await page.locator('[data-edit-it="activity-a"]').click();
    await page.locator('#itDate').fill('2027-01-04');
    await page.locator('#itSubmit').click();
    await page.waitForFunction(() => window.__db.itinerary_items[0].item_date === '2027-01-04');
    assert.equal(await page.evaluate(() => window.__db.trip_documents[0].itinerary_item_id), 'activity-a');
    await page.locator('[data-copy-it="activity-a"]').click();
    assert.match(await page.locator('#itTitle').inputValue(), /copy/);
    await page.locator('#itCancelEdit').click();
    assert.equal(await page.evaluate(() => editingItineraryId), null);
    await page.locator('[data-edit-it="activity-a"]').click();
    await page.locator('#itTitle').fill('Recovered activity');
    await page.evaluate(() => { window.__failNextWrite = 'Connection interrupted'; });
    await page.locator('#itSubmit').click();
    await page.waitForFunction(() => document.getElementById('itineraryFormStatus').textContent.includes('Connection interrupted'));
    assert.equal(await page.locator('#itTitle').inputValue(), 'Recovered activity');
    await page.locator('#itCancelEdit').click();
    await page.locator('[data-link-it="activity-a"]').click();
    await page.locator('[data-planner-document="doc-b"]').check();
    await page.locator('#itineraryDocumentSave').click();
    await page.waitForFunction(() => window.__db.trip_documents[1].itinerary_item_id === 'activity-a');
    await page.locator('#itinerarySearch').fill('ABC123');
    assert.equal(await page.locator('#itineraryList .it-activity').count(), 1);
    await page.locator('#itinerarySearch').fill('');

    await page.locator('#buildItineraryBtn').click();
    await page.locator('#importFiles').setInputFiles({ name: 'plans.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([{ date: '2027-01-02', time: '15:00', title: 'Tea ceremony', type: 'Sightseeing', location: 'Kyoto' }, { date: '2027-01-04', time: '09:00', title: 'Explore Tokyo' }])) });
    await page.waitForFunction(() => document.querySelectorAll('[data-import-row]').length === 2);
    assert.equal(await page.locator('[data-import-selected]:checked').count(), 1, 'Existing activity should be unselected as duplicate');
    assert.equal(await page.evaluate(() => window.__db.itinerary_items.some(row => row.title === 'Tea ceremony')), false, 'Import review must not save automatically');
    await page.locator('[data-import-row]').first().locator('[data-import-field="title"]').fill('Family tea ceremony');
    await page.locator('#importSave').click();
    await page.waitForFunction(() => window.__db.itinerary_items.some(row => row.title === 'Family tea ceremony'));
    assert.equal(await page.evaluate(() => window.__db.itinerary_items.filter(row => row.title === 'Family tea ceremony').length), 1);
    await page.locator('#itineraryImportModal [data-import-close]').first().click();

    await page.locator('#buildItineraryBtn').click();
    await page.locator('#importWallet').click();
    await page.waitForFunction(() => document.querySelector('[data-import-field="item_date"]')?.value === '2027-01-02');
    assert.equal(await page.locator('[data-import-field="item_time"]').inputValue(), '13:40', 'Actual PDF text must be extracted');
    assert.match(await page.locator('[data-import-field="notes"]').inputValue(), /PDF123/);
    await page.screenshot({ path: path.join(artifactDir, 'document-import-desktop.png') });
    const importAudit = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(importAudit.violations.filter(v => ['critical', 'serious'].includes(v.impact)).map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], 'Import dialog accessibility audit');
    await page.evaluate(() => { window.__failNextWrite = 'Import interrupted'; });
    await page.locator('#importSave').click();
    await page.waitForFunction(() => document.getElementById('importStatus').textContent.includes('1 failed'));
    assert.equal(await page.locator('[data-import-field="item_time"]').inputValue(), '13:40');
    await page.locator('#importSave').click();
    await page.waitForFunction(() => window.__db.trip_documents.find(doc => doc.id === 'doc-c').itinerary_item_id);
    assert.equal(await page.evaluate(() => window.__db.itinerary_items.filter(row => row.notes.includes('PDF123')).length), 1, 'Import retry must not create duplicates');
    assert.equal(await page.locator('.import-saved [data-import-field="title"]').isDisabled(), true);
    await page.locator('#itineraryImportModal [data-import-close]').first().click();

    await page.locator('[data-edit-it="activity-a"]').click();
    await page.locator('#tripSelect').selectOption('trip-b');
    assert.equal(await page.evaluate(() => editingItineraryId), null);
    assert.equal(await page.locator('#itineraryForm').evaluate(el => el.classList.contains('collapsed')), true);
    await page.locator('#tripSelect').selectOption('trip-a');
    await page.evaluate(() => { offlineMode = true; render(); });
    assert.equal(await page.locator('#itinerarySearch').isEnabled(), true);
    assert.equal(await page.locator('[data-planner-day="2027-01-01"]').isEnabled(), true);
    assert.equal(await page.locator('[data-edit-it="activity-a"]').isDisabled(), true);
    await page.locator('#itinerarySearch').fill('Osaka');
    assert.ok(await page.locator('#itineraryList .it-activity').count() >= 1);
    await page.evaluate(() => { offlineMode = false; render(); });
    await page.locator('#itinerarySearch').fill('');

    const desktopAudit = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(desktopAudit.violations.filter(v => ['critical', 'serious'].includes(v.impact)).map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], 'Planner accessibility audit');
    assert.ok(await page.locator('.skip-link').evaluate(el => el.getBoundingClientRect().bottom < 0), 'Skip link remains hidden until focused');
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo({ top: 0, behavior: 'instant' }); });
    await page.screenshot({ path: path.join(artifactDir, 'itinerary-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifactDir, 'itinerary-mobile.png'), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mobile planner must not overflow horizontally');
    await page.locator('[data-tab="documents"]').click();
    assert.equal(await page.locator('#docCentreDetails').getAttribute('open') !== null, true);
    await page.locator('#documentsList .document-manage').first().locator('summary').click();
    await page.locator('#documentsList [data-doc-title]').first().fill('Family Tokyo tickets');
    await page.locator('#documentsList [data-save-doc]').first().click();
    await page.waitForFunction(() => window.__db.trip_documents[0].title === 'Family Tokyo tickets');
    await page.locator('#documentUploadDetails > summary').click();
    await checkPersonalDocuments(page, artifactDir);
    const folder = await mkdtemp(path.join(tmpdir(), 'fth-folder-test-'));
    await writeFile(path.join(folder, 'hotel-tokyo.pdf'), 'fixture');
    await writeFile(path.join(folder, 'train-osaka.pdf'), 'fixture');
    await page.locator('#docFolder').setInputFiles(folder);
    await page.locator('#docFolderUploadBtn').click();
    await page.waitForFunction(() => window.__uploads.length === 2 && !document.getElementById('tripSelect').disabled);
    assert.ok(await page.evaluate(() => window.__uploads.every(row => row.path.startsWith('trip-a/'))));
    assert.equal(await page.evaluate(() => window.__db.trip_documents.find(row => row.original_filename === 'hotel-tokyo.pdf').document_type), 'Hotel');
    await page.screenshot({ path: path.join(artifactDir, 'wallet-mobile.png'), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Mobile Wallet must not overflow horizontally');
    await page.setViewportSize({ width: 320, height: 720 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Wallet remains usable on narrow phones');
    const walletAudit = await new AxeBuilder({ page }).analyze();
    assert.deepEqual(walletAudit.violations.filter(v => ['critical', 'serious'].includes(v.impact)).map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], 'Wallet accessibility audit');
    await checkProfilePictures(page, artifactDir);
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#exportBtn').click();
    const backup = JSON.parse(await readFile(await (await downloadPromise).path(), 'utf8'));
    assert.ok(backup.itinerary.length > 0 && backup.documents.length > 0 && Array.isArray(backup.packing), 'Backup includes plans and document metadata');
    await page.locator('[data-tab="itinerary"]').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Planner remains usable on narrow phones');
    await page.locator('#buildItineraryBtn').click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(artifactDir, 'document-import-mobile.png') });
    await page.evaluate(() => { activeTrip = 'trip-b'; render(); });
    assert.equal(await page.locator('#importSave').isDisabled(), true, 'Trip switch disables a stale import');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#itineraryImportModal').isVisible(), false);
    await page.locator('#tripSelect').selectOption('trip-a');
    await page.locator('[data-del-it="activity-a"]').click();
    await page.waitForFunction(() => !window.__db.itinerary_items.some(item => item.id === 'activity-a'));
    assert.equal(await page.evaluate(() => window.__db.trip_documents.find(doc => doc.id === 'doc-a').itinerary_item_id), null, 'Deleting activity keeps original documents');
    assert.deepEqual(errors, [], 'No browser runtime errors');
    console.log('Passed browser workflows: day planning, edit/reschedule/delete, duplicate draft, failure recovery, document linking, profile document filtering, select all people, category editing and colours, single Drive link, profile picture upload/resize/replace/remove/recovery, search, JSON and actual PDF import, review/duplicates/retries, trip switching, offline controls, folder upload, complete backup, mobile overflow, and accessibility.');
    console.log(`Screenshots: ${artifactDir}`);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
