// Returns the current shared report (if anyone has uploaded one via the
// dashboard's "Load new report" panel) so every visitor sees the same data.
// Falls back to { found: false } when nothing has been uploaded yet, in
// which case the dashboard just keeps showing the default dataset baked
// into index.html.
import { getStore } from "@netlify/blobs";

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

export const handler = async () => {
  try {
    const store = openStore();
    const data = await store.get("current", { type: "json" });
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        data ? { found: true, rows: data.rows, label: data.label, savedAt: data.savedAt } : { found: false }
      ),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        found: false,
        error: String((err && err.message) || err),
        diagnostics: envDiagnostics(),
      }),
    };
  }
};
