// Accepts an already-normalized/deduped report (the same shape the dashboard's
// own normalizeRows() produces) from the "Load new report" panel and stores it
// centrally, so the NEXT load by ANY visitor shows this data. The password is
// re-checked here -- this is the real gate, the client-side check is only a
// fast first pass.
//
// Standard (Lambda-compatible) Netlify Function -- see the note in
// get-report.js for why this isn't an Edge Function.
import { getStore } from "@netlify/blobs";

const UPLOAD_PASSWORD = "Cops@2026!";
const MAX_ROWS = 200000;

// See the matching comment in get-report.js -- Blobs' automatic site/token
// injection is unreliable on some sites, so fall back to an explicit
// Personal Access Token (env var BLOBS_TOKEN) when one has been configured.
function envDiagnostics() {
  const t = process.env.BLOBS_TOKEN || "";
  const s = process.env.BLOBS_SITE_ID || process.env.SITE_ID || "";
  return {
    hasBlobsToken: Boolean(process.env.BLOBS_TOKEN),
    blobsTokenLength: t.length,
    hasSiteId: Boolean(s),
    siteIdSource: process.env.BLOBS_SITE_ID ? "BLOBS_SITE_ID" : (process.env.SITE_ID ? "SITE_ID" : "none"),
    siteIdLength: s.length,
  };
}

function openStore() {
  const opts = { name: "andromeda-reports", consistency: "strong" };
  const siteID = process.env.BLOBS_SITE_ID || process.env.SITE_ID;
  if (process.env.BLOBS_TOKEN && siteID) {
    opts.siteID = siteID;
    opts.token = process.env.BLOBS_TOKEN;
  }
  return getStore(opts);
}

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid request body" }) };
  }

  if (!body || body.password !== UPLOAD_PASSWORD) {
    return { statusCode: 401, body: JSON.stringify({ error: "Incorrect password" }) };
  }
  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    return { statusCode: 400, body: JSON.stringify({ error: "No rows provided" }) };
  }
  if (body.rows.length > MAX_ROWS) {
    return { statusCode: 400, body: JSON.stringify({ error: "Too many rows in one upload" }) };
  }

  const payload = {
    rows: body.rows,
    label: String(body.label || "Uploaded report").slice(0, 200),
    savedAt: new Date().toISOString(),
  };

  try {
    const store = openStore();
    await store.setJSON("current", payload);
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ok: true, savedAt: payload.savedAt }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        error: String((err && err.message) || err),
        diagnostics: envDiagnostics(),
      }),
    };
  }
};
