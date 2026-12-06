/* Itinerary workspace. Uses the authenticated data and helpers in index.html. */
(function () {
  "use strict";

  const TYPES = ["Sightseeing", "Flight", "Train", "Hotel", "Local transport", "Restaurant / meal", "Shopping", "Other"];
  const ICONS = { Flight: "✈", Train: "🚆", Hotel: "▰", "Local transport": "↗", Sightseeing: "⌖", "Restaurant / meal": "☕", Shopping: "◇", Other: "•" };
  let renderedTrip = null;
  let selectedDay = "";
  let formTrip = null;
  let formSession = 0;
  let saving = false;
  let documentContext = null;
  let savingDocuments = false;
  const deleting = new Set();

  const panel = $("itineraryPanel");
  const form = $("itineraryForm");
  const list = $("itineraryList");
  if (!panel || !form || !list) return;

  const tools = document.createElement("div");
  tools.id = "itineraryTools";
  tools.className = "planner-toolbar no-print";
  tools.innerHTML = `
    <div class="planner-primary-actions"></div>
    <div class="planner-filters">
      <label class="planner-search"><span>Search your plans</span><input id="itinerarySearch" type="search" placeholder="Place, booking or document…" autocomplete="off"></label>
      <label><span>Activity type</span><select id="itineraryTypeFilter"><option value="">All activities</option>${TYPES.map(type => `<option>${esc(type)}</option>`).join("")}</select></label>
    </div>`;
  panel.insertBefore(tools, $("itToggle"));
  tools.querySelector(".planner-primary-actions").appendChild($("itToggle"));
  $("itToggle").removeAttribute("style");
  const dayNav = document.createElement("div");
  dayNav.id = "itineraryDays";
  dayNav.className = "planner-days no-print";
  dayNav.setAttribute("aria-label", "Choose an itinerary day");
  const summary = document.createElement("div");
  summary.id = "itinerarySummary";
  summary.className = "planner-summary";
  summary.setAttribute("role", "status");
  panel.insertBefore(dayNav, list);
  panel.insertBefore(summary, list);
  const formStatus = document.createElement("div");
  formStatus.id = "itineraryFormStatus";
  formStatus.className = "planner-form-status wide";
  formStatus.setAttribute("role", "status");
  form.insertBefore(formStatus, form.firstChild);

  const modal = document.createElement("div");
  modal.id = "itineraryDocumentModal";
  modal.className = "modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "itineraryDocumentTitle");
  modal.innerHTML = `<div class="dialog planner-doc-dialog">
    <div class="dialog-head"><div><h2 id="itineraryDocumentTitle">Manage activity documents</h2><p id="itineraryDocumentSubtitle" class="tiny muted"></p></div><button type="button" class="close" aria-label="Close document manager" id="itineraryDocumentClose">✕</button></div>
    <p class="tiny muted">Choose tickets and bookings from your Wallet. Moving a document from another activity changes where it appears.</p>
    <div id="itineraryDocumentChoices" class="feature-list"></div>
    <p id="itineraryDocumentStatus" class="planner-form-status" role="status"></p>
    <div class="form-actions"><button type="button" class="secondary" id="itineraryDocumentWallet">Open Wallet</button><button type="button" id="itineraryDocumentSave">Save document links</button></div>
  </div>`;
  document.body.appendChild(modal);

  function localDate(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
    const date = new Date(`${value}T12:00:00`);
    return !Number.isNaN(date.getTime()) && localDate(date) === value;
  }

  function httpUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function directions(item) {
    const direct = httpUrl(item.map_url);
    if (direct) return direct;
    const destination = item.address || item.location;
    return destination ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}` : "";
  }

  function canWrite() {
    if (offlineMode || !sb) {
      notify("Reconnect to make changes. You can still browse your saved itinerary.");
      return false;
    }
    return Boolean(activeTrip);
  }

  function resetEditor() {
    editingItineraryId = null;
    formTrip = null;
    formSession += 1;
    form.reset();
    $("itSubmit").textContent = "＋ Add activity";
    $("itCancelEdit").textContent = "Cancel";
    $("itCancelEdit").hidden = true;
    formStatus.textContent = "";
    setItForm(false);
  }

  function setItForm(open) {
    form.classList.toggle("collapsed", !open);
    $("itToggle").setAttribute("aria-expanded", String(open));
    $("itToggle").textContent = open ? "Close activity form" : "＋ Add activity";
    if (open) {
      formTrip = activeTrip;
      $("itCancelEdit").hidden = false;
      $("itDate").focus({ preventScroll: true });
    }
  }

  function addActivity(date) {
    if (!canWrite() || saving) return;
    resetEditor();
    const trip = trips.find(item => item.id === activeTrip);
    $("itDate").value = validDate(date) ? date : selectedDay || trip?.start_date || localDate();
    formStatus.textContent = "New activity · add the details you know. You can update them later.";
    setItForm(true);
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function editActivity(id, duplicate = false) {
    if (!canWrite() || saving) return;
    const item = itinerary.find(entry => entry.id === id && entry.trip_id === activeTrip);
    if (!item) return;
    resetEditor();
    editingItineraryId = duplicate ? null : item.id;
    const values = { itDate: item.item_date, itTime: item.item_time, itEndTime: item.end_time, itType: item.activity_type || "Other", itTitle: duplicate ? `${item.title} (copy)` : item.title, itLocation: item.location, itAddress: item.address, itMap: item.map_url, itNotes: item.notes };
    Object.entries(values).forEach(([id, value]) => { $(id).value = value || ""; });
    if (!$("itType").value) $("itType").value = "Other";
    $("itSubmit").textContent = duplicate ? "Add activity copy" : "Save changes";
    formStatus.textContent = duplicate ? "Activity copy · review the date and time before adding. Documents stay with the original." : "Editing activity · change the date or time to reschedule. Linked documents move with it.";
    setItForm(true);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    $("itTitle").focus({ preventScroll: true });
  }

  function availableDates(items) {
    const dates = new Set(items.map(item => item.item_date).filter(validDate));
    const trip = trips.find(item => item.id === activeTrip);
    if (validDate(trip?.start_date) && validDate(trip?.end_date)) {
      let cursor = new Date(`${trip.start_date}T12:00:00`);
      // Keep very long trips usable without creating an unbounded navigation strip.
      const duration = (new Date(`${trip.end_date}T12:00:00`) - cursor) / 86400000;
      if (duration >= 0 && duration <= 365) {
        while (localDate(cursor) <= trip.end_date) {
          dates.add(localDate(cursor));
          cursor.setDate(cursor.getDate() + 1);
        }
      }
    }
    return [...dates].sort();
  }

  function renderActivity(item, tripDocs) {
    const allLinked = tripDocs.filter(doc => doc.itinerary_item_id === item.id);
    const linked = allLinked.filter(doc => !(doc.traveler_ids || []).length || !activeTraveler || doc.traveler_ids.includes(activeTraveler));
    const map = directions(item);
    const disabled = offlineMode || saving || deleting.has(item.id) ? "disabled" : "";
    const note = esc(item.notes).replace(/\n/g, "<br>");
    return `<article class="it-activity" data-activity-id="${esc(item.id)}">
      <div class="it-activity-time">${esc(item.item_time || "Any time")}${item.end_time ? `<small>to ${esc(item.end_time)}</small>` : ""}</div>
      <div class="it-activity-main">
        <div class="it-activity-title"><span aria-hidden="true">${ICONS[item.activity_type] || "•"}</span> ${esc(item.title)}</div>
        <div class="it-activity-meta"><span class="pill">${esc(item.activity_type || "Other")}</span>${item.location ? ` <span>${esc(item.location)}</span>` : ""}${item.address ? `<div>${esc(item.address)}</div>` : ""}${item.notes ? `<div class="planner-notes">${note}</div>` : ""}</div>
        ${linked.length ? `<div class="it-doc-links">${linked.map(doc => `<button type="button" class="outline" data-it-doc="${esc(doc.id)}" aria-label="Open document ${esc(doc.title)}">▣ ${esc(doc.title)}</button>`).join("")}</div>` : ""}
        <div class="it-activity-actions no-print">
          ${map ? `<a href="${esc(map)}" target="_blank" rel="noopener noreferrer">Directions ↗</a>` : ""}
          <button type="button" class="secondary" data-edit-it="${esc(item.id)}" aria-label="Edit / reschedule ${esc(item.title)}" ${disabled}>Edit / reschedule</button>
          <button type="button" class="outline" data-link-it="${esc(item.id)}" aria-label="Manage documents for ${esc(item.title)}" ${disabled}>Documents (${allLinked.length})</button>
          <button type="button" class="outline" data-copy-it="${esc(item.id)}" aria-label="Duplicate ${esc(item.title)}" ${disabled}>Duplicate</button>
          <button type="button" class="danger" data-del-it="${esc(item.id)}" aria-label="Delete ${esc(item.title)}" ${disabled}>${deleting.has(item.id) ? "Deleting…" : "Delete"}</button>
        </div>
      </div>
    </article>`;
  }

  function renderItinerary() {
    if (renderedTrip !== activeTrip) {
      renderedTrip = activeTrip;
      selectedDay = "";
      $("itinerarySearch").value = "";
      $("itineraryTypeFilter").value = "";
      resetEditor();
      closeModal("itineraryDocumentModal");
      documentContext = null;
    }
    if (editingItineraryId && !itinerary.some(item => item.id === editingItineraryId && item.trip_id === activeTrip)) resetEditor();
    const items = itinerary.filter(item => item.trip_id === activeTrip).sort((a, b) => (a.item_date || "").localeCompare(b.item_date || "") || (a.item_time || "99:99").localeCompare(b.item_time || "99:99") || (a.created_at || "").localeCompare(b.created_at || "") || (a.title || "").localeCompare(b.title || ""));
    const tripDocs = documents.filter(doc => doc.trip_id === activeTrip);
    const dates = availableDates(items);
    if (selectedDay && !dates.includes(selectedDay)) selectedDay = "";
    const counts = items.reduce((result, item) => { result[item.item_date] = (result[item.item_date] || 0) + 1; return result; }, {});
    dayNav.innerHTML = `<button type="button" class="planner-day-chip${selectedDay ? "" : " active"}" aria-pressed="${!selectedDay}" data-planner-day=""><strong>All days</strong><small>${items.length} ${items.length === 1 ? "activity" : "activities"}</small></button>${dates.map((date, index) => `<button type="button" class="planner-day-chip${date === selectedDay ? " active" : ""}${date === localDate() ? " today" : ""}" aria-pressed="${date === selectedDay}" data-planner-day="${date}"><strong>Day ${index + 1}</strong><span>${esc(fmtDate(date))}</span><small>${counts[date] || 0} ${(counts[date] || 0) === 1 ? "activity" : "activities"}</small></button>`).join("")}`;
    const query = $("itinerarySearch").value.trim().toLocaleLowerCase();
    const type = $("itineraryTypeFilter").value;
    const visible = items.filter(item => (!selectedDay || item.item_date === selectedDay) && (!type || (item.activity_type || "Other") === type) && [item.title, item.location, item.address, item.notes, item.activity_type, ...tripDocs.filter(doc => doc.itinerary_item_id === item.id).map(doc => `${doc.title} ${doc.reference || ""}`)].join(" ").toLocaleLowerCase().includes(query));
    const linkedCount = tripDocs.filter(doc => items.some(item => item.id === doc.itinerary_item_id)).length;
    summary.innerHTML = `<span class="planner-counts">${items.length} ${items.length === 1 ? "activity" : "activities"} · ${Object.keys(counts).length} planned ${Object.keys(counts).length === 1 ? "day" : "days"} · ${linkedCount} linked ${linkedCount === 1 ? "document" : "documents"}</span>${selectedDay || query || type ? `<span>${visible.length} matching ${visible.length === 1 ? "activity" : "activities"} <button type="button" class="outline small no-print" data-planner-clear>Clear filters</button></span>` : ""}${offlineMode ? '<span class="planner-offline">Offline · browsing saved plans</span>' : ""}`;
    if (!visible.length) {
      const filtered = Boolean(query || type);
      list.innerHTML = `<div class="empty planner-empty"><span class="planner-empty-icon" aria-hidden="true">${filtered ? "⌕" : "▦"}</span><h3>${filtered ? "No matching activities" : selectedDay ? "A little room for adventure" : "Your next adventure starts here"}</h3><p>${filtered ? "Try another search or clear your filters to see more plans." : selectedDay ? `Nothing planned for ${esc(fmtDate(selectedDay))} yet. Add a stop or bring in a booking.` : "Build your itinerary from your travel documents, or add your first activity."}</p>${filtered ? '<button type="button" class="outline" data-planner-clear>Clear filters</button>' : `<button type="button" data-planner-add="${esc(selectedDay)}" ${offlineMode ? "disabled" : ""}>＋ Add ${selectedDay ? "a stop for this day" : "first activity"}</button><button type="button" class="outline" data-goto="documents">Open travel Wallet</button>`}</div>`;
    } else {
      const groups = visible.reduce((result, item) => { (result[item.item_date] ||= []).push(item); return result; }, {});
      list.innerHTML = Object.entries(groups).map(([date, entries]) => `<section class="it-day"><div class="it-day-head"><div><span class="planner-day-number">Day ${Math.max(1, dates.indexOf(date) + 1)}</span><b>${esc(new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" }))}</b></div><div><small>${entries.length} ${entries.length === 1 ? "activity" : "activities"}</small><button type="button" class="outline small no-print" data-planner-add="${esc(date)}" ${offlineMode ? "disabled" : ""}>＋ Add stop</button></div></div>${entries.map(item => renderActivity(item, tripDocs)).join("")}</section>`).join("");
    }
    $("itToggle").disabled = offlineMode || saving;
    form.querySelectorAll("input, select, textarea, button").forEach(control => { control.disabled = offlineMode || saving; });
    form.setAttribute("aria-busy", String(saving));
  }

  async function submitActivity(event) {
    event.preventDefault();
    if (!canWrite() || saving) return;
    if (formTrip !== activeTrip) { resetEditor(); return notify("The selected trip changed. Open the activity form again."); }
    const payload = { trip_id: activeTrip, item_date: $("itDate").value, item_time: $("itTime").value || "", end_time: $("itEndTime").value || "", activity_type: $("itType").value || "Other", title: $("itTitle").value.trim(), location: $("itLocation").value.trim(), address: $("itAddress").value.trim(), map_url: $("itMap").value.trim(), notes: $("itNotes").value.trim() };
    if (!validDate(payload.item_date) || !payload.title) return notify("Enter a valid date and an activity name.");
    if (payload.map_url && !httpUrl(payload.map_url)) { $("itMap").focus(); return notify("Use a complete https:// or http:// map link."); }
    const editId = editingItineraryId;
    if (editId && !itinerary.some(item => item.id === editId && item.trip_id === activeTrip)) return notify("This activity is no longer available. Refresh your itinerary.");
    const session = formSession;
    saving = true;
    $("itSubmit").textContent = "Saving…";
    formStatus.textContent = "Saving your activity…";
    renderItinerary();
    try {
      const result = editId
        ? await sb.from("itinerary_items").update(payload).eq("id", editId).eq("trip_id", payload.trip_id).select("id").single()
        : await sb.from("itinerary_items").insert(payload).select("id").single();
      if (result.error) throw result.error;
      if (!result.data?.id) throw new Error("The activity was not saved. Check your access and try again.");
      if (formSession === session && activeTrip === payload.trip_id) resetEditor();
      await loadAll(true);
      notify(offlineMode ? "Activity saved. Reconnect to refresh your itinerary." : editId ? "Activity updated. Linked documents stay attached." : "Activity added to your itinerary.");
    } catch (error) {
      if (formSession === session) formStatus.textContent = `Could not save: ${error.message || "Please try again."} Your changes are still here.`;
      notify(`Could not save activity: ${error.message || "Please try again."}`);
    } finally {
      saving = false;
      if (formSession === session) $("itSubmit").textContent = editingItineraryId ? "Save changes" : "＋ Add activity";
      renderItinerary();
    }
  }

  async function deleteActivity(id) {
    if (!canWrite() || deleting.has(id)) return;
    const item = itinerary.find(entry => entry.id === id && entry.trip_id === activeTrip);
    if (!item || !confirm(`Delete “${item.title}”? Its documents will stay in your Wallet.`)) return;
    const tripId = activeTrip;
    deleting.add(id);
    renderItinerary();
    try {
      const result = await sb.from("itinerary_items").delete().eq("id", id).eq("trip_id", tripId).select("id").single();
      if (result.error) throw result.error;
      if (!result.data?.id) throw new Error("No activity was deleted. It may have changed on another device.");
      if (editingItineraryId === id) resetEditor();
      await loadAll(true);
      notify("Activity deleted. Its documents remain in your Wallet.");
    } catch (error) { notify(`Could not delete activity: ${error.message || "Please try again."}`); }
    finally { deleting.delete(id); renderItinerary(); }
  }

  function manageDocuments(id) {
    if (!canWrite()) return;
    const item = itinerary.find(entry => entry.id === id && entry.trip_id === activeTrip);
    if (!item) return;
    const available = documents.filter(doc => doc.trip_id === activeTrip).sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    documentContext = { id, tripId: activeTrip, available: available.map(doc => ({ id: doc.id, previous: doc.itinerary_item_id || null })) };
    $("itineraryDocumentSubtitle").textContent = `${fmtDate(item.item_date)} · ${item.title}`;
    $("itineraryDocumentChoices").innerHTML = available.length ? available.map(doc => {
      const previous = itinerary.find(entry => entry.id === doc.itinerary_item_id);
      return `<div class="feature-row planner-doc-choice"><label class="check-row"><input type="checkbox" data-planner-document="${esc(doc.id)}" ${doc.itinerary_item_id === id ? "checked" : ""}><span><b>${esc(doc.title)}</b><small>${esc(doc.document_type || "Other")}${doc.reference ? ` · ${esc(doc.reference)}` : ""}</small>${previous && previous.id !== id ? `<small class="planner-doc-warning">Currently on: ${esc(previous.title)}</small>` : ""}</span></label><button type="button" class="outline small" data-it-doc="${esc(doc.id)}" aria-label="Preview ${esc(doc.title)}">Preview ↗</button></div>`;
    }).join("") : '<div class="empty">No documents in this trip yet. Upload your tickets in Wallet first.</div>';
    $("itineraryDocumentStatus").textContent = "Documents for every traveller are listed here.";
    $("itineraryDocumentSave").disabled = !available.length;
    openModal("itineraryDocumentModal");
  }

  async function saveDocuments() {
    if (!canWrite() || savingDocuments || !documentContext) return;
    const context = documentContext;
    if (context.tripId !== activeTrip || !itinerary.some(item => item.id === context.id && item.trip_id === context.tripId)) {
      closeModal("itineraryDocumentModal");
      return notify("The trip or activity changed. Open the document manager again.");
    }
    const checked = new Set([...$("itineraryDocumentChoices").querySelectorAll("input:checked")].map(input => input.dataset.plannerDocument));
    const changes = context.available.flatMap(doc => {
      if (checked.has(doc.id) && doc.previous !== context.id) return [{ ...doc, next: context.id }];
      if (!checked.has(doc.id) && doc.previous === context.id) return [{ ...doc, next: null }];
      return [];
    });
    if (!changes.length) { closeModal("itineraryDocumentModal"); return; }
    savingDocuments = true;
    $("itineraryDocumentSave").disabled = true;
    $("itineraryDocumentSave").textContent = "Saving…";
    $("itineraryDocumentChoices").querySelectorAll("input").forEach(input => { input.disabled = true; });
    let completed = 0;
    try {
      for (const change of changes) {
        let query = sb.from("trip_documents").update({ itinerary_item_id: change.next }).eq("id", change.id).eq("trip_id", context.tripId);
        query = change.previous ? query.eq("itinerary_item_id", change.previous) : query.is("itinerary_item_id", null);
        const result = await query.select("id").single();
        if (result.error) throw result.error;
        if (!result.data?.id) throw new Error("A document changed on another device. Reopen the manager and try again.");
        completed += 1;
      }
      closeModal("itineraryDocumentModal");
      await loadAll(true);
      notify("Activity documents updated.");
    } catch (error) {
      await loadAll(true);
      // Rebuild from saved rows after a partial failure; retrying must not undo
      // successful changes or overwrite another device's newer association.
      if (activeTrip === context.tripId && !offlineMode) manageDocuments(context.id);
      $("itineraryDocumentStatus").textContent = `${completed ? `${completed} document link(s) saved. ` : ""}Could not finish: ${error.message || "Please try again."}`;
      notify(`Could not finish updating document links: ${error.message || "Please try again."}`);
    } finally {
      savingDocuments = false;
      $("itineraryDocumentSave").disabled = offlineMode || !documents.some(doc => doc.trip_id === activeTrip);
      $("itineraryDocumentSave").textContent = "Save document links";
      $("itineraryDocumentChoices").querySelectorAll("input").forEach(input => { input.disabled = offlineMode; });
    }
  }

  function clearFilters() {
    selectedDay = "";
    $("itinerarySearch").value = "";
    $("itineraryTypeFilter").value = "";
    renderItinerary();
  }

  function previewDocument(id) {
    const doc = documents.find(entry => entry.id === id && entry.trip_id === activeTrip);
    if (!doc) return;
    if (!doc.storage_path && !httpUrl(doc.url)) return notify("This document has no valid web link. Update it in your Wallet.");
    openDocumentPreview(id);
  }

  $("itToggle").onclick = () => form.classList.contains("collapsed") ? addActivity() : resetEditor();
  $("itCancelEdit").onclick = resetEditor;
  form.onsubmit = submitActivity;
  $("itinerarySearch").addEventListener("input", renderItinerary);
  $("itineraryTypeFilter").addEventListener("change", renderItinerary);
  dayNav.addEventListener("click", event => {
    const button = event.target.closest("[data-planner-day]");
    if (!button) return;
    selectedDay = button.dataset.plannerDay;
    renderItinerary();
    dayNav.querySelector(`[data-planner-day="${selectedDay}"]`)?.focus({ preventScroll: true });
  });
  panel.addEventListener("click", event => {
    const add = event.target.closest("[data-planner-add]");
    const edit = event.target.closest("[data-edit-it]");
    const copy = event.target.closest("[data-copy-it]");
    const remove = event.target.closest("[data-del-it]");
    const link = event.target.closest("[data-link-it]");
    const preview = event.target.closest("[data-it-doc]");
    if (add) addActivity(add.dataset.plannerAdd);
    else if (edit) editActivity(edit.dataset.editIt);
    else if (copy) editActivity(copy.dataset.copyIt, true);
    else if (remove) deleteActivity(remove.dataset.delIt);
    else if (link) manageDocuments(link.dataset.linkIt);
    else if (preview) previewDocument(preview.dataset.itDoc);
    else if (event.target.closest("[data-planner-clear]")) clearFilters();
  });
  $("itineraryDocumentChoices").addEventListener("click", event => {
    const button = event.target.closest("[data-it-doc]");
    if (button) previewDocument(button.dataset.itDoc);
  });
  $("itineraryDocumentClose").onclick = () => closeModal("itineraryDocumentModal");
  $("itineraryDocumentWallet").onclick = () => { closeModal("itineraryDocumentModal"); showTab("documents"); };
  $("itineraryDocumentSave").onclick = saveDocuments;
  modal.addEventListener("click", event => { if (event.target === modal) closeModal("itineraryDocumentModal"); });

  window.setItForm = setItForm;
  window.renderItinerary = renderItinerary;
  window.FTHPlanner = { render: renderItinerary, addActivity, editActivity, reset: resetEditor };
  setItForm(false);
})();
