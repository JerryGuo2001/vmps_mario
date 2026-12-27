// ===============================
//   SAVE SWITCH (LOCAL vs VERCEL)
// ===============================
const SAVE_MODE = "vercel"; // "local" | "vercel"
const VERCEL_BASE_URL = "https://mario-data.vercel.app"; // <-- change if needed

function RUNSHEET_KEY(id, suffix = "") {
  const base = suffix ? `${suffix}_${id}.csv` : `participant_data_${id}.csv`;
  return base;
}

function RUNSHEET_UPLOAD_URL(key) {
  return `${VERCEL_BASE_URL}/api/upload-runsheet?key=${encodeURIComponent(key)}`;
}

function RUNSHEET_GET_URL(key, existsOnly = false) {
  const url = new URL(`${VERCEL_BASE_URL}/api/fetch-runsheet`);
  url.searchParams.set("key", key);
  if (existsOnly) url.searchParams.set("exists", "1");
  return url.toString();
}

function SURVEY_FILE_KEY(id) {
  return `survey_${id}.csv`;
}

function START_FILE_KEY(id) {
  return `started_${id}.csv`;
}

function CLOSED_FILE_KEY(id) {
  return `closed_${id}.csv`;
}

function TRIALS_FILE_KEY(id) {
  return `data_${id}.csv`;
}

// ===============================
//   EXISTENCE / RESUME HELPERS
// ===============================
// Bound network waits and retry transient failures with the same file key
// and body. Do not treat an unavailable server as an unused participant ID.
async function runsheetRequest(url, options, timeoutMs) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const transient = [408, 429].includes(response.status) || response.status >= 500;
      if (!transient || attempt === 2) return response;
    } catch (error) {
      if (attempt === 2) throw error;
    } finally {
      clearTimeout(timer);
    }
    await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
  }
}

async function fileExistsOnServer(key) {
  if (SAVE_MODE !== "vercel" || !key) return false;
  const url = RUNSHEET_GET_URL(key, true);
  const res = await runsheetRequest(url, { method: "GET", cache: "no-store" }, 8000);
  if (res.status === 200) return true;
  if (res.status === 404) return false;
  throw new Error(`Could not verify session (HTTP ${res.status})`);
}

async function participantHasCompletedSurvey(id) {
  return !!id && fileExistsOnServer(SURVEY_FILE_KEY(id));
}

async function participantHasBlockedSession(id) {
  return (await checkAndMaybeResume(id)) !== "none";
}

async function checkAndMaybeResume(id) {
  if (!id || SAVE_MODE !== "vercel") return "none";
  if (await participantHasCompletedSurvey(id)) return "completed";
  if (await fileExistsOnServer(CLOSED_FILE_KEY(id))) return "closed";
  if (await fileExistsOnServer(START_FILE_KEY(id))) return "started";
  if (await fileExistsOnServer(TRIALS_FILE_KEY(id))) return "started";
  if (await fileExistsOnServer(RUNSHEET_KEY(id, "participant_data"))) return "started";
  return "none";
}

function buildSessionMarkerCSV(row) {
  return buildTrialsCSVString([row], row.id);
}

async function saveStartMarkerCSV(id) {
  if (!id) return null;

  const csvString = buildSessionMarkerCSV({
    id,
    trial_type: "session_started",
    status: "started",
    started_at: new Date().toISOString(),
    block_reentry: 1
  });

  return await saveCSVString(csvString, START_FILE_KEY(id));
}

// Save a tiny marker file so the same participant ID cannot restart.
async function saveForceQuitMarkerCSV(id, reason = "inactive_5min") {
  if (!id) return null;

  const csvString = buildSessionMarkerCSV({
    id,
    trial_type: "session_closed",
    end_reason: reason,
    status: "force_quit",
    ended_at: new Date().toISOString(),
    block_reentry: 1
  });

  return await saveCSVString(csvString, CLOSED_FILE_KEY(id));
}


// ===============================
//   CORE HELPERS
// ===============================
function downloadCSVString(csvString, filename) {
  const blob = new Blob([csvString], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function uploadCSVStringToVercel(csvString, filename) {
  const blob = new Blob([csvString], { type: "text/csv" });
  const formData = new FormData();
  formData.append("file", blob, filename);

  const res = await runsheetRequest(RUNSHEET_UPLOAD_URL(filename), {
    method: "POST",
    body: formData,
  }, 30000);

  if (!res.ok) throw new Error(`Upload failed (HTTP ${res.status})`);
  return { status: res.status };
}

async function saveCSVString(csvString, filename) {
  if (SAVE_MODE === "local") {
    downloadCSVString(csvString, filename);
    return { mode: "local", filename };
  }

  const result = await uploadCSVStringToVercel(csvString, filename);
  console.log("Vercel upload response:", result);
  return { mode: "vercel", filename, result };
}


// ===============================
//   YOUR DATA OBJECT
// ===============================
let participantData = {
  id: null,
  trials: [],
  startTime: null
};


// ===============================
//   TRIAL CSV
// ===============================
function buildTrialsCSVString(data, participantId = participantData.id) {
  if (!data || !data.length) return null;

  // CSV quotes are doubled, including in written answers and embedded JSON.
  const csvCell = value => {
    if (value == null) return "";
    if (typeof value === "number" || typeof value === "boolean") return JSON.stringify(value);
    const text = typeof value === "string" ? value : JSON.stringify(value);
    return '"' + text.replace(/"/g, '""') + '"';
  };

  const flatten = (obj) => {
    const flat = {};
    for (let key in obj) {
      const value = obj[key];
      if (Array.isArray(value)) {
        value.forEach((v, i) => {
          flat[`${key}_${i + 1}`] = v;
        });
      } else if (typeof value === "object" && value !== null) {
        for (let subKey in value) {
          flat[`${key}_${subKey}`] = value[subKey];
        }
      } else {
        flat[key] = value;
      }
    }
    flat["id"] = participantId;
    return flat;
  };

  const flattenedData = data.map(flatten);

  const headerSet = new Set();
  flattenedData.forEach((row) => Object.keys(row).forEach((k) => headerSet.add(k)));
  const headers = Array.from(headerSet);

  const csv = [
    headers.join(","),
    ...flattenedData.map((row) =>
      headers.map((field) => csvCell(row[field])).join(",")
    ),
  ].join("\r\n");

  return csv;
}

async function saveParticipantTrialsCSV(data, filename = null) {
  const csvString = buildTrialsCSVString(data);
  if (!csvString) throw new Error("No trials to save.");
  const finalName = filename || RUNSHEET_KEY(participantData.id, "participant_data");
  return saveCSVString(csvString, finalName);
}

// ===============================
//   MUSHROOM SET CSV
// ===============================
function buildMushroomSetCSVString(mushroomSets, participantId) {
  if (!mushroomSets || typeof mushroomSets !== "object") return null;

  const rows = [];
  for (const setKey in mushroomSets) {
    const mushrooms = mushroomSets[setKey];
    if (!Array.isArray(mushrooms)) {
      console.warn(`Expected array for set "${setKey}", got`, mushrooms);
      continue;
    }

    mushrooms.forEach((m, i) => {
      rows.push({
        id: participantId,
        set: setKey,
        index: i,
        name: m?.name || "",
        image: m?.imagefilename || "",
        value: m?.value ?? "",
      });
    });
  }

  if (rows.length === 0) return null;

  const headers = ["id", "set", "index", "name", "image", "value"];
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => JSON.stringify(row[h] ?? "")).join(",")),
  ].join("\r\n");

  return csv;
}

async function saveMushroomSetCSV(mushroomSets, participantId, filename = null) {
  const csvString = buildMushroomSetCSVString(mushroomSets, participantId);
  if (!csvString) return;

  const finalName = filename || RUNSHEET_KEY(participantId, "mushroomSets");
  try {
    const out = await saveCSVString(csvString, finalName);
    console.log("Saved mushroomSets CSV:", out);
    return out;
  } catch (err) {
    console.error("Save failed:", err);
    alert("Save failed: " + err.message);
    throw err;
  }
}
