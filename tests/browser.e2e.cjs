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
  const trip = { id: 'trip-a', name: 'Japan with the family', destination: 'Tokyo · Osaka', start_date: '2027-01-01', end_date: '2027-01-04', currency: 'INR' };
  const second = { ...trip, id: 'trip-b', name: 'A weekend away' };
  const first = { id: 'activity-a', trip_id: trip.id, title: 'Explore Tokyo', item_date: '2027-01-01', item_time: '09:00', end_time: '11:00', activity_type: 'Sightseeing', location: 'Asakusa', address: '', map_url: '', notes: 'Meet by the entrance' };
  const secondActivity = { ...first, id: 'activity-b', title: 'Train to Osaka', item_date: '2027-01-02', activity_type: 'Train', location: 'Tokyo Station' };
  const doc = { id: 'doc-a', trip_id: trip.id, title: 'Tokyo tickets', document_type: 'Attraction', url: 'https://example.com/ticket', itinerary_item_id: first.id, reference: 'ABC123', notes: '', traveler_ids: [] };
  window.__db = { family_access: [{ user_id: 'test-user' }], trips: [trip, second], itinerary_items: [first, secondActivity], trip_documents: [doc, { ...doc, id: 'doc-b', title: 'Osaka train booking', itinerary_item_id: null, document_type: 'Transport' }, { ...doc, id: 'doc-c', title: 'Air India Flight', original_filename: 'Air India Flight.pdf', document_type: 'Flight', reference: '', storage_path: 'trip-a/doc-c/flight.pdf', mime_type: 'application/pdf', itinerary_item_id: null }], packing_items: [], expenses: [], expense_document_links: [], family_members: [] };
  window.__writes = [];
  window.__uploads = [];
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
    storage: { from: () => ({
      upload: async (filePath, file) => { window.__uploads.push({ path: filePath, filename: file.name }); await new Promise(done => setTimeout(done, 40)); return { error: null }; },
      remove: async () => ({ error: null }),
      createSignedUrl: async () => ({ data: { signedUrl: '/fixture.pdf' }, error: null })
    }) }
  };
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
    console.log('Passed browser workflows: day planning, edit/reschedule/delete, duplicate draft, failure recovery, document linking, search, JSON and actual PDF import, review/duplicates/retries, trip switching, offline controls, folder upload, complete backup, mobile overflow, and accessibility.');
    console.log(`Screenshots: ${artifactDir}`);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
