/* Local, deterministic itinerary parsing. No document text leaves the browser. */
(function (root) {
  "use strict";
  const TYPES = ["Sightseeing", "Flight", "Train", "Hotel", "Local transport", "Restaurant / meal", "Shopping", "Other"];
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const clean = value => String(value ?? "").trim();
  const normalize = value => clean(value).normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T12:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  function dateParts(year, month, day) {
    year = Number(year); month = Number(month); day = Number(day);
    if (year < 100) year += 2000;
    const result = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return validDate(result) ? result : "";
  }
  function parseDate(value, trip = {}) {
    const input = clean(value);
    if (validDate(input.slice(0, 10)) && /^\d{4}-/.test(input)) return input.slice(0, 10);
    let match = input.match(/^(\d{1,2})[\s./-]+([a-z]{3,9})[\s,./-]+(\d{4}|\d{2})$/i);
    if (match) return dateParts(match[3], MONTHS[match[2].slice(0, 3).toLowerCase()], match[1]);
    match = input.match(/^([a-z]{3,9})[\s./-]+(\d{1,2})(?:st|nd|rd|th)?[\s,./-]+(\d{4}|\d{2})$/i);
    if (match) return dateParts(match[3], MONTHS[match[1].slice(0, 3).toLowerCase()], match[2]);
    match = input.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
    if (match) {
      // Ambiguous numeric dates require review instead of silently choosing a locale.
      if (+match[1] <= 12 && +match[2] <= 12 && +match[1] !== +match[2]) return "";
      return +match[1] > 12 ? dateParts(match[3], match[2], match[1]) : dateParts(match[3], match[1], match[2]);
    }
    match = input.match(/^(\d{1,2})[\s-]+([a-z]{3,9})$/i);
    if (match && trip.start_date && trip.end_date) {
      const firstYear = Number(trip.start_date.slice(0, 4)), lastYear = Number(trip.end_date.slice(0, 4));
      if (lastYear - firstYear > 1) return "";
      for (let year = firstYear; year <= lastYear; year++) {
        const result = dateParts(year, MONTHS[match[2].slice(0, 3).toLowerCase()], match[1]);
        if (result && result >= trip.start_date && result <= trip.end_date) return result;
      }
    }
    return "";
  }
  function parseTime(value) {
    const input = clean(value), match = input.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
    if (!match) return "";
    let hour = +match[1];
    if (+match[2] > 59 || hour > (match[3] ? 12 : 23) || (match[3] && !hour)) return "";
    if (match[3]) hour = hour % 12 + (match[3].toLowerCase() === "pm" ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${match[2]}`;
  }
  function inferType(value, name = "") {
    const explicit = TYPES.find(type => normalize(type) === normalize(value));
    if (explicit && explicit !== "Other") return explicit;
    const text = `${value || ""} ${name}`.toLowerCase();
    if (/visa|insurance/.test(text)) return "Skip";
    if (/flight|airline|boarding|airways|\bair india\b/.test(text)) return "Flight";
    if (/hotel|check.?in|accommodation|resort|hostel/.test(text)) return "Hotel";
    if (/train|rail|shinkansen/.test(text)) return "Train";
    if (/transport|bus|transfer|cruise|ferry/.test(text)) return "Local transport";
    if (/attraction|museum|disney|universal|skytree|ticket/.test(text)) return "Sightseeing";
    if (/restaurant|dinner|lunch|breakfast/.test(text)) return "Restaurant / meal";
    return "Other";
  }
  function candidate(row = {}, context = {}) {
    const field = (...keys) => keys.map(key => row[key]).find(value => value !== undefined && value !== null && value !== "") ?? "";
    const rawDate = field("item_date", "date", "start_date", "departure_date");
    const date = parseDate(rawDate, context.trip);
    const type = inferType(field("activity_type", "type", "category") || context.type, context.name);
    const time = parseTime(field("item_time", "time", "start_time", "departure_time"));
    const end = parseTime(field("end_time", "arrival_time"));
    const warnings = Array.isArray(row.warnings) ? row.warnings.map(clean) : [];
    if (!date) warnings.push(rawDate ? `Check the date: ${rawDate}. Use YYYY-MM-DD for ambiguous numeric dates.` : "Add a date before saving.");
    if (!time) warnings.push("Start time needs review; no time was assumed.");
    if (date && context.trip?.start_date && context.trip?.end_date && (date < context.trip.start_date || date > context.trip.end_date)) warnings.push("This date is outside the trip dates.");
    return {
      item_date: date, item_time: time, end_time: end,
      title: clean(field("title", "activity", "name", "place")) || clean(context.name).replace(/\.[^.]+$/, "") || "Travel activity",
      activity_type: type === "Skip" ? "Other" : type,
      location: clean(field("location", "destination", "venue")), address: clean(field("address")),
      map_url: /^https?:\/\//i.test(clean(field("map_url", "map_link"))) ? clean(field("map_url", "map_link")) : "",
      notes: clean(field("notes", "reference", "booking_reference")), warnings
    };
  }
  function parseCSV(text) {
    const rows = [], row = []; let value = "", quoted = false;
    const input = String(text).replace(/^\uFEFF/, "");
    for (let i = 0; i <= input.length; i++) {
      const char = input[i];
      if (char === '"') {
        if (quoted && input[i + 1] === '"') { value += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && (char === "," || char === "\n" || char === "\r" || i === input.length)) {
        row.push(value); value = "";
        if (char !== ",") { if (row.some(cell => cell.trim())) rows.push(row.splice(0)); else row.length = 0; if (char === "\r" && input[i + 1] === "\n") i++; }
      } else if (char !== undefined) value += char;
    }
    if (quoted) throw new Error("A CSV quoted field is not closed.");
    if (rows.length < 2) throw new Error("CSV needs a header row and at least one activity.");
    const headers = rows.shift().map(header => normalize(header).replace(/ /g, "_"));
    if (!headers.some(header => ["date", "item_date", "start_date", "departure_date"].includes(header))) throw new Error("CSV needs a date column (YYYY-MM-DD).");
    if (!headers.some(header => ["title", "activity", "name", "place"].includes(header))) throw new Error("CSV needs a title or activity column.");
    return rows.map(cells => Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""])));
  }
  function findDates(text, trip) {
    const pattern = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[\s./-]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s,./-]+(?:\d{4}|\d{2})\b|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\s./-]+\d{1,2}(?:st|nd|rd|th)?[\s,./-]+(?:\d{4}|\d{2})\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{4}\b/gi;
    return [...text.matchAll(pattern)].map(match => ({
      date: parseDate(match[0], trip), raw: match[0], index: match.index,
      before: text.slice(Math.max(0, match.index - 65), match.index),
      after: text.slice(match.index + match[0].length, match.index + match[0].length + 80)
    }));
  }
  function labeledTime(text, labels) {
    const match = text.match(new RegExp(`(?:${labels})[^\\n]{0,35}?\\b(\\d{1,2}:\\d{2}\\s*(?:AM|PM)?)`, "i"));
    return match ? parseTime(match[1]) : "";
  }
  function parseText(context) {
    const text = String(context.text || "").replace(/\u00a0/g, " ");
    const type = inferType(context.type, `${context.name} ${text.slice(0, 800)}`);
    if (type === "Skip") return [];
    const dates = findDates(text, context.trip);
    const useful = dates.filter(date => !/(?:issued|issue date|booking date|booked on|invoice date|payment date|purchased on|date of birth|dob)[\s:.-]*$/i.test(date.before));
    const title = clean(context.title || context.name).split(/[\\/]/).pop().replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");
    const ref = context.reference || text.match(/(?:booking\s*(?:ref(?:erence)?|number|no\.?|id)|confirmation\s*(?:number|no\.?|code)|PNR)\s*[:#-]?\s*([A-Z0-9-]{5,20})\b/i)?.[1] || "";
    const flightNumber = text.match(/\bflight(?:\s+(?:number|no\.?))?\s*[:#]?\s*([A-Z0-9]{2}[ -]?\d{2,4})\b/i)?.[1] || text.match(/\b[A-Z]{2}-?\d{2,4}\b/)?.[0] || "";
    const route = text.match(/\b([A-Z]{3})\s*(?:→|->|–|—|\bto\b)\s*([A-Z]{3})\b/i);
    const notes = [ref && `Booking reference: ${ref}`, context.notes].filter(Boolean).join("\n");
    if (type === "Hotel") {
      const checkIn = useful.find(date => /check[ -]?in(?:\s+date)?[\s:.-]*$/i.test(date.before));
      const checkOut = useful.find(date => /check[ -]?out(?:\s+date)?[\s:.-]*$/i.test(date.before));
      const make = (label, date, time) => candidate({ title: `${label} · ${title || "Hotel"}`, item_date: date?.date || "", item_time: time, activity_type: "Hotel", notes, warnings: date?.date ? [] : ["Check the stay date against the original booking."] }, context);
      if (checkIn || checkOut) return [checkIn && make("Check in", checkIn, labeledTime(text, "check[ -]?in(?: time)?")), checkOut && make("Check out", checkOut, labeledTime(text, "check[ -]?out(?: time)?"))].filter(Boolean);
      // An unlabelled pair may be booking dates; leave them for a person to confirm.
      return [make("Check in", useful.filter(date => date.date).length === 1 ? useful.find(date => date.date) : null, "")];
    }
    const uniqueDates = [...new Set(useful.map(date => date.date).filter(Boolean))];
    const departure = useful.find(date => /(?:depart(?:ure|ing)?|travel|journey|activity|visit|event)(?:\s+date)?[\s:.-]*$/i.test(date.before));
    const date = departure?.date || (uniqueDates.length === 1 ? uniqueDates[0] : "");
    const warnings = [];
    if (uniqueDates.length > 1 && !departure) warnings.push("Several dates were found. Choose the activity date from the original document.");
    if (!text.trim()) warnings.push("No readable text was found. Enter the details from the original file.");
    const name = type === "Flight" ? [route ? `${route[1].toUpperCase()} → ${route[2].toUpperCase()}` : title, flightNumber].filter(Boolean).join(" · ") : title;
    return [candidate({ title: name, item_date: date, item_time: labeledTime(text, "departure(?: time)?|depart(?:s)?(?: at)?|start(?: time)?|entry(?: time)?"), end_time: labeledTime(text, "arrival(?: time)?|arrives?(?: at)?|end(?: time)?"), activity_type: type, notes, warnings }, context)];
  }
  function parseDocument(context) {
    const extension = clean(context.name).split(".").pop().toLowerCase();
    if (extension === "json") {
      const data = JSON.parse(String(context.text).replace(/^\uFEFF/, ""));
      const rows = Array.isArray(data) ? data : data.itinerary || data.activities || data.items;
      if (!Array.isArray(rows)) throw new Error("JSON needs an array of activities, or an itinerary / activities array.");
      if (!rows.every(row => row && typeof row === "object" && !Array.isArray(row))) throw new Error("Each JSON activity must be an object.");
      return rows.map(row => candidate(row, context));
    }
    if (extension === "csv") return parseCSV(context.text).map(row => candidate(row, context));
    return parseText(context);
  }
  function isDuplicate(left, right) {
    if (!left.item_date || left.item_date !== right.item_date) return false;
    if (left.item_time && right.item_time && left.item_time !== right.item_time) return false;
    const a = normalize(left.title), b = normalize(right.title);
    return Boolean(a && b && a === b);
  }
  function markDuplicates(candidates, existing) {
    const seen = [...existing];
    return candidates.map(row => {
      const duplicate = seen.some(other => isDuplicate(row, other));
      seen.push(row);
      return { ...row, duplicate };
    });
  }
  const api = { TYPES, validDate, parseDate, parseTime, parseCSV, inferType, candidate, parseDocument, isDuplicate, markDuplicates };
  root.FTHImportParser = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window === "object" ? window : globalThis);
