/* Review document-derived plans before writing itinerary records. */
(function () {
  "use strict";
  const parser = window.FTHImportParser;
  if (!parser) return;
  const MAX_FILES = 100, MAX_ROWS = 500, MAX_BYTES = 20 * 1024 * 1024;
  let session = null, pdfLibrary = null, sequence = 0;
  const shortError = error => String(error?.message || error || "Please try again.");
  const fileName = source => source.name || source.title || source.original_filename || "Document";
  const mutationAllowed = current => session === current && current.tripId === activeTrip && !offlineMode && Boolean(sb);
  const isCurrent = current => session === current && current.tripId === activeTrip;

  const modal = document.createElement("div");
  modal.id = "itineraryImportModal";
  modal.className = "modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "importTitle");
  modal.innerHTML = `<div class="dialog import-dialog">
    <div class="dialog-head"><div><div class="section-kicker">FROM BOOKINGS TO PLANS</div><h2 id="importTitle">Build your itinerary</h2><p class="muted" id="importTripName"></p></div><button type="button" class="close" data-import-close aria-label="Close itinerary import">✕</button></div>
    <p class="import-help">Read your bookings, review the suggested activities, then add the ones you want. Nothing is added until you save.</p>
    <div class="import-sources no-print">
      <section class="import-source"><h3>From your Travel Wallet</h3><p class="muted">Choose the saved documents to read. Existing activity links stay in place.</p><div id="importWalletSources" class="import-wallet-sources"></div><button type="button" id="importWallet" class="outline">Read selected documents</button></section>
      <section class="import-source"><h3>From your files or docs folder</h3><p class="muted">PDF, TXT, CSV or JSON · up to 20 MB per file. Images can be added as activities you fill in.</p><label class="import-file-label">Choose files<input id="importFiles" type="file" multiple accept=".pdf,.txt,.csv,.json,.jpg,.jpeg,.png,.webp" aria-label="Choose itinerary documents"></label><label class="import-file-label">Or choose a folder<input id="importFolder" type="file" multiple webkitdirectory directory aria-label="Choose a local docs folder"></label><p class="import-help">Local files import activities only. To keep the originals in your Wallet, upload them there first. PDF text is read in your browser; scanned pages need manual entry.</p></section>
    </div>
    <details class="import-format"><summary>CSV and JSON format</summary><p>Use <code>date</code> (YYYY-MM-DD) and <code>title</code>. Optional: <code>time</code>, <code>end_time</code>, <code>type</code>, <code>location</code>, <code>address</code> and <code>notes</code>. JSON accepts an array or an object with an <code>itinerary</code> array. Times use HH:MM and remain in each booking’s local time.</p><button type="button" id="importExample" class="secondary small">Download CSV template</button></details>
    <div id="importStatus" class="import-status" role="status" aria-live="polite"></div>
    <div class="import-review-head"><h3>Review activities <span id="importReviewCount" class="pill">0</span></h3><button type="button" id="importManual" class="outline small">＋ Add a blank activity</button></div>
    <div id="importCandidates"><div class="empty">Choose documents above to start, or add an activity yourself.</div></div>
    <div class="import-footer"><div id="importSelection" class="muted">No activities selected</div><div class="import-footer-actions"><button type="button" class="secondary" data-import-close>Close</button><button type="button" id="importSave" disabled>Add selected to itinerary</button></div></div>
  </div>`;
  document.body.appendChild(modal);

  function status(message, error = false) {
    $("importStatus").textContent = message;
    $("importStatus").classList.toggle("import-warning", error);
  }
  function setBusy(current, busy) {
    current.busy = busy;
    modal.setAttribute("aria-busy", busy ? "true" : "false");
    const blocked = busy || !mutationAllowed(current);
    modal.querySelectorAll("input,select,textarea,button").forEach(element => {
      if (element.matches("[data-import-close], #importExample, [data-import-preview]")) return;
      element.disabled = blocked || Boolean(element.closest(".import-saved"));
    });
    updateSelection();
  }
  function updateSelection() {
    if (!session) return;
    const selected = session.rows.filter(row => row.selected && !row.saved);
    const saved = session.rows.filter(row => row.saved).length;
    $("importReviewCount").textContent = session.rows.length;
    $("importSelection").textContent = `${selected.length} selected${saved ? ` · ${saved} already added` : ""}`;
    $("importSave").disabled = session.busy || !mutationAllowed(session) || !selected.length;
    $("importSave").textContent = session.saving ? "Adding activities…" : "Add selected to itinerary";
    const chosen = modal.querySelectorAll("[data-import-source]:checked").length;
    $("importWallet").disabled = session.busy || !mutationAllowed(session) || !chosen;
    const stale = session.tripId !== activeTrip;
    if (stale && !session.busy) status("The active trip changed. Close this window and start again for the selected trip.", true);
  }
  function walletChoices(current) {
    const docs = documents.filter(doc => doc.trip_id === current.tripId && !/^(visa|insurance)$/i.test(doc.document_type || ""));
    $("importWalletSources").innerHTML = docs.length ? docs.map(doc => `<label class="import-wallet-choice"><input type="checkbox" data-import-source="${esc(doc.id)}" ${doc.itinerary_item_id ? "" : "checked"}><span><b>${esc(doc.title)}</b><small>${esc(doc.document_type || "Other")}${doc.itinerary_item_id ? " · Already linked to an activity" : " · Not linked yet"}</small></span></label>`).join("") : '<p class="muted">No bookings saved yet. Upload documents in Wallet, or choose local files here.</p>';
  }
  function openImport() {
    if (!activeTrip) return notify("Choose a trip first.");
    if (session?.busy) return notify("Please wait for the current import to finish.");
    const trip = trips.find(item => item.id === activeTrip);
    session = { id: ++sequence, tripId: activeTrip, trip: { ...trip }, rows: [], seenSources: new Set(), busy: false, saving: false, opener: document.activeElement };
    $("importTripName").textContent = trip?.name || "Selected trip";
    $("importFiles").value = ""; $("importFolder").value = "";
    walletChoices(session); renderRows();
    status(offlineMode ? "You’re viewing cached data. Reconnect before reading or saving documents." : "Dates, times and places need your review before saving.", offlineMode);
    openModal("itineraryImportModal");
    setBusy(session, false);
    $("importWallet").focus();
  }
  function closeImport() {
    if (session?.saving) { status("Finishing the current save. Keep this window open until the result appears."); return; }
    if (session?.busy) {
      // Cancel the session token. In-flight file reads finish without changing UI or data.
      session.busy = false;
    }
    const opener = session?.opener;
    session = null;
    closeModal("itineraryImportModal");
    opener?.focus?.();
  }
  modal.querySelectorAll("[data-import-close]").forEach(button => button.onclick = closeImport);
  modal.addEventListener("click", event => { if (event.target === modal) closeImport(); });
  modal.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeImport(); }
  });

  const buildButton = document.createElement("button");
  buildButton.type = "button"; buildButton.id = "buildItineraryBtn"; buildButton.className = "outline no-print";
  buildButton.textContent = "▣ Build from documents"; buildButton.onclick = openImport;
  (document.querySelector(".planner-primary-actions") || $("itineraryTools") || document.querySelector("#itineraryPanel .itinerary-heading") || $("itineraryPanel")).appendChild(buildButton);
  const walletLaunch = document.createElement("div");
  walletLaunch.className = "import-launch no-print";
  walletLaunch.innerHTML = '<div><b>Your bookings, ready to plan</b><p>Turn saved tickets and confirmations into activities you can edit.</p></div><button type="button" id="buildFromWalletBtn" class="outline">Build itinerary →</button>';
  const walletBody = document.querySelector("#documentsPanel .doc-centre-body") || $("documentsPanel");
  walletBody.prepend(walletLaunch);
  $("buildFromWalletBtn").onclick = openImport;
  window.FTHDocumentImport = { open: openImport, refresh() { if (session) setBusy(session, session.busy); } };

  function renderRows() {
    if (!session) return;
    $("importCandidates").innerHTML = session.rows.length ? session.rows.map((row, index) => {
      const disabled = row.saved || !mutationAllowed(session) || session.busy ? "disabled" : "";
      const label = (name, field, type = "text", extra = "") => `<label ${extra ? `class="${extra}"` : ""}><span>${name}</span><input type="${type}" data-import-field="${field}" value="${esc(row[field])}" ${disabled}${field === "title" ? " maxlength=500" : ""}></label>`;
      return `<article class="import-candidate${row.saved ? " import-saved" : ""}" data-import-row="${row.key}">
        <div class="import-candidate-head"><label><input type="checkbox" data-import-selected ${row.selected && !row.saved ? "checked" : ""} ${disabled} aria-label="Select activity ${index + 1}"><span><b>${row.saved ? "✓ Added to itinerary" : `Activity ${index + 1}`}</b><small>${esc(row.sourceName)}${row.sourceDocId ? " · Saved Wallet document" : " · Local activity only"}</small></span></label>${row.sourceDocId ? `<button type="button" class="outline small" data-import-preview="${esc(row.sourceDocId)}">View original</button>` : ""}${row.saved ? "" : '<button type="button" class="secondary small" data-import-remove aria-label="Remove this suggested activity">Remove</button>'}</div>
        ${row.duplicate ? '<p class="import-warning">Possible duplicate — left unselected. Check the existing itinerary before adding it.</p>' : ""}
        ${row.warnings.length ? `<p class="import-help">${row.warnings.map(esc).join(" ")}</p>` : ""}
        ${row.error ? `<p class="import-warning" role="alert">${esc(row.error)}</p>` : ""}
        <div class="import-fields">${label("Date", "item_date", "date")}${label("Start time", "item_time", "time")}${label("End time", "end_time", "time")}<label><span>Activity type</span><select data-import-field="activity_type" ${disabled}>${parser.TYPES.map(type => `<option ${type === row.activity_type ? "selected" : ""}>${esc(type)}</option>`).join("")}</select></label>${label("Activity / place", "title", "text", "import-wide")}${label("Location", "location", "text", "import-wide")}${label("Address (optional)", "address", "text", "import-full")}<label class="import-full"><span>Notes / booking reference</span><textarea rows="2" data-import-field="notes" ${disabled}>${esc(row.notes)}</textarea></label></div>
      </article>`;
    }).join("") : '<div class="empty">Choose documents above to start, or add an activity yourself.</div>';
    updateSelection();
  }
  $("importCandidates").addEventListener("input", event => {
    const card = event.target.closest("[data-import-row]");
    const row = session?.rows.find(item => item.key === card?.dataset.importRow);
    if (!row || row.saved || session.busy) return;
    if (event.target.hasAttribute("data-import-field")) { row[event.target.dataset.importField] = event.target.value; row.error = ""; }
    if (event.target.hasAttribute("data-import-selected")) row.selected = event.target.checked;
    updateSelection();
  });
  $("importCandidates").addEventListener("click", event => {
    const preview = event.target.closest("[data-import-preview]");
    if (preview) { openDocumentPreview(preview.dataset.importPreview); return; }
    const button = event.target.closest("[data-import-remove]");
    if (!button || !session || session.busy) return;
    const key = button.closest("[data-import-row]").dataset.importRow;
    session.rows = session.rows.filter(row => row.key !== key); renderRows();
  });
  $("importWalletSources").addEventListener("change", updateSelection);
  $("importManual").onclick = () => {
    if (!session || session.busy || !mutationAllowed(session)) return;
    addCandidates(session, [parser.candidate({}, { trip: session.trip, name: "New activity" })], { key: `manual:${++sequence}`, name: "Manual entry" });
    renderRows(); $("importCandidates").lastElementChild?.querySelector('input[type="date"]')?.focus();
  };
  $("importExample").onclick = () => downloadFile("itinerary-template.csv", 'date,time,end_time,title,type,location,notes\n2027-01-01,09:00,11:00,Explore the city,Sightseeing,City centre,Meet at the hotel lobby\n', "text/csv");

  async function ensurePDF() {
    if (!pdfLibrary) pdfLibrary = import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs").then(library => {
      library.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
      return library;
    }).catch(error => { pdfLibrary = null; throw new Error("PDF reader could not load. Check your connection, or enter details manually. " + shortError(error)); });
    return pdfLibrary;
  }
  async function readPDF(bytes) {
    const library = await ensurePDF();
    const pdf = await library.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, stopAtErrors: false }).promise;
    try {
      if (pdf.numPages > 150) throw new Error("This PDF has more than 150 pages. Choose a smaller booking file.");
      let text = "";
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber), content = await page.getTextContent();
        let lastY = null;
        for (const item of content.items) {
          if (!item.str) continue;
          const y = item.transform?.[5];
          if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 3) text += "\n";
          text += item.str + (item.hasEOL ? "\n" : " "); lastY = y;
        }
        text += "\n"; page.cleanup();
        if (text.length > 1500000) throw new Error("This PDF contains too much text. Choose a smaller booking file.");
      }
      return text;
    } finally { await pdf.destroy(); }
  }
  function addCandidates(current, parsed, source) {
    const existing = itinerary.filter(row => row.trip_id === current.tripId);
    const comparison = [...existing, ...current.rows];
    for (const activity of parser.markDuplicates(parsed, comparison)) {
      if (current.rows.length >= MAX_ROWS) break;
      current.rows.push({ ...activity, key: `candidate-${++sequence}`, sourceKey: source.key, sourceName: source.name, sourceDocId: source.docId || null, selected: !activity.duplicate, saved: false, insertedId: null, error: "" });
    }
  }
  async function readSources(sources) {
    const current = session;
    if (!current || current.busy || !mutationAllowed(current)) return;
    const selected = sources.slice(0, MAX_FILES);
    setBusy(current, true);
    let added = 0, skipped = sources.length - selected.length, manual = 0;
    try {
      for (let index = 0; index < selected.length; index++) {
        if (!isCurrent(current)) break;
        const source = selected[index];
        if (current.seenSources.has(source.key)) { skipped++; continue; }
        status(`Reading ${index + 1} of ${selected.length}: ${source.name}`);
        let text = "", warning = "", parsed = [];
        try {
          const extension = source.name.split(".").pop().toLowerCase();
          const pdf = source.mimeType === "application/pdf" || extension === "pdf";
          const textFile = /^(txt|csv|json)$/.test(extension);
          if (source.size > MAX_BYTES) throw new Error("File is larger than 20 MB. Add its details manually.");
          if (source.file) {
            if (pdf) text = await readPDF(await source.file.arrayBuffer());
            else if (textFile) text = await source.file.text();
            else warning = "Images and scanned documents need manual details; text recognition is not available.";
          } else if (source.path && pdf) {
            const result = await sb.storage.from("trip-documents").createSignedUrl(source.path, 120);
            if (result.error) throw result.error;
            const response = await fetch(result.data.signedUrl);
            if (!response.ok) throw new Error(`Document download failed (${response.status}).`);
            const length = Number(response.headers.get("content-length"));
            if (length > MAX_BYTES) throw new Error("File is larger than 20 MB.");
            const buffer = await response.arrayBuffer();
            if (buffer.byteLength > MAX_BYTES) throw new Error("File is larger than 20 MB.");
            text = await readPDF(buffer);
          } else {
            text = source.notes || "";
            warning = source.path ? "This image needs manual details; text recognition is not available." : "External links cannot be read here. Enter the activity details from the original document.";
          }
          parsed = parser.parseDocument({ text, name: source.name, title: source.title, type: source.type, trip: current.trip, notes: source.notes, reference: source.reference });
          if (!parsed.length) { skipped++; current.seenSources.add(source.key); continue; }
        } catch (error) {
          warning = shortError(error);
          parsed = [parser.candidate({}, { name: source.name, type: source.type, trip: current.trip })];
        }
        if (!isCurrent(current)) break;
        if (warning) { parsed.forEach(row => row.warnings.push(warning)); manual++; }
        const before = current.rows.length;
        addCandidates(current, parsed, source);
        added += current.rows.length - before;
        current.seenSources.add(source.key);
        renderRows();
      }
      if (isCurrent(current)) {
        status(`${added} suggested ${added === 1 ? "activity" : "activities"} ready to review.${manual ? ` ${manual} ${manual === 1 ? "file needs" : "files need"} manual details.` : ""}${skipped ? ` ${skipped} skipped (already read, not an activity, or over the ${MAX_FILES}-file limit).` : ""}${current.rows.length >= MAX_ROWS ? ` Review is limited to ${MAX_ROWS} activities at a time.` : ""}`);
      }
    } finally {
      if (session === current) { setBusy(current, false); renderRows(); }
    }
  }
  function localSources(fileList) {
    return Array.from(fileList || []).filter(file => /\.(pdf|txt|csv|json|jpe?g|png|webp)$/i.test(file.name)).map(file => ({ key: `local:${file.webkitRelativePath || file.name}:${file.size}:${file.lastModified}`, name: file.webkitRelativePath || file.name, mimeType: file.type, size: file.size, file }));
  }
  $("importFiles").onchange = event => readSources(localSources(event.target.files));
  $("importFolder").onchange = event => {
    const sources = localSources(event.target.files);
    if (!sources.length) return status("No supported PDF, TXT, CSV, JSON or image files were found in that folder.", true);
    readSources(sources);
  };
  $("importWallet").onclick = () => {
    if (!session) return;
    const ids = new Set([...modal.querySelectorAll("[data-import-source]:checked")].map(input => input.dataset.importSource));
    const sources = documents.filter(doc => ids.has(doc.id) && doc.trip_id === session.tripId).map(doc => ({ key: `wallet:${doc.id}`, docId: doc.id, name: doc.original_filename || doc.title, title: doc.title, type: doc.document_type, notes: doc.notes, reference: doc.reference, size: doc.file_size, path: doc.storage_path, mimeType: doc.mime_type }));
    readSources(sources);
  };

  function validateRow(row) {
    if (!parser.validDate(row.item_date)) return "Choose a valid activity date.";
    if (!String(row.title).trim()) return "Enter an activity name.";
    if (row.item_time && !parser.parseTime(row.item_time)) return "Use a valid start time (HH:MM).";
    if (row.end_time && !parser.parseTime(row.end_time)) return "Use a valid end time (HH:MM).";
    return "";
  }
  $("importSave").onclick = async () => {
    const current = session;
    if (!current || current.busy || !mutationAllowed(current)) return;
    const selected = current.rows.filter(row => row.selected && !row.saved);
    if (!selected.length) return;
    selected.forEach(row => { row.error = validateRow(row); });
    if (selected.some(row => row.error)) {
      renderRows(); status("Fix the highlighted activities, or unselect them, before saving.", true);
      $("importCandidates").querySelector('[role="alert"]')?.closest("article")?.scrollIntoView({ block: "center", behavior: "smooth" }); return;
    }
    current.saving = true; setBusy(current, true);
    let saved = 0, failures = 0, linksFailed = 0;
    try {
      // Recheck all current trip rows so another family member’s recent save is included.
      const latest = await sb.from("itinerary_items").select("*").eq("trip_id", current.tripId);
      if (latest.error) throw latest.error;
      const comparison = latest.data || [];
      for (const row of selected) {
        if (!mutationAllowed(current)) { status("The trip changed or the app went offline. Completed activities were kept; reopen import for the current trip.", true); break; }
        status(`Adding ${saved + failures + 1} of ${selected.length}: ${row.title}`);
        try {
          if (!row.insertedId) {
            const duplicate = comparison.find(other => parser.isDuplicate(row, other));
            if (duplicate && !row.duplicate) { row.duplicate = true; row.selected = false; row.error = "A matching activity was just added. Left unselected to avoid another copy."; continue; }
            // A stable client-generated ID makes retries safe if a network response is lost.
            row.insertedId = crypto.randomUUID();
          }
          const payload = { id: row.insertedId, trip_id: current.tripId, item_date: row.item_date, item_time: row.item_time || "", end_time: row.end_time || "", title: row.title.trim(), activity_type: row.activity_type, location: row.location.trim(), address: row.address.trim(), map_url: row.map_url || "", notes: row.notes.trim() };
          const result = await sb.from("itinerary_items").upsert(payload, { onConflict: "id" }).select("id");
          if (result.error) throw result.error;
          if (!result.data?.some(record => record.id === row.insertedId)) throw new Error("No saved activity was returned. Check your connection and retry.");
          row.saved = true; row.selected = false; row.error = ""; saved++; comparison.push(payload);
          if (row.sourceDocId) {
            // Conditional update preserves links made manually or by another traveller.
            const linked = await sb.from("trip_documents").update({ itinerary_item_id: row.insertedId }).eq("id", row.sourceDocId).eq("trip_id", current.tripId).is("itinerary_item_id", null).select("id");
            if (linked.error) { linksFailed++; row.warnings.push("Activity saved, but document linking failed. Use Manage documents on its itinerary card."); }
            else if (!linked.data?.length) row.warnings.push("The document already has an activity link. Use Manage documents to change it if needed.");
          }
        } catch (error) { failures++; row.error = shortError(error); }
      }
      await loadAll(true);
      if (session === current) {
        status(`${saved} ${saved === 1 ? "activity added" : "activities added"}.${failures ? ` ${failures} failed; fix the error and retry the selected activities.` : ""}${linksFailed ? ` ${linksFailed} document links need attention in the itinerary.` : ""}${saved ? " You can edit, move or attach documents from the itinerary." : ""}`, failures > 0 || linksFailed > 0);
        if (saved) notify(`${saved} ${saved === 1 ? "activity added" : "activities added"} to the itinerary.`);
      }
    } catch (error) { if (session === current) status("Could not save activities: " + shortError(error), true); }
    finally {
      current.saving = false;
      if (session === current) { setBusy(current, false); renderRows(); }
    }
  };
})();
