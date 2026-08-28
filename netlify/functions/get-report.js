// Returns the current shared report (if anyone has uploaded one via the
// dashboard's "Load new report" panel) so every visitor sees the same data.
// Falls back to { found: false } when nothing has been uploaded yet, in
// which case the dashboard just keeps showing the default dataset baked
// into index.html.
//
// This is a standard (Lambda-compatible) Netlify Function, not an Edge
// Function -- @netlify/blobs needs npm dependency resolution, and npm
// support in Edge Functions is still experimental and failed to bundle
// (see https://ntl.fyi/edge-functions-npm). Regular Functions fully
// support npm packages via package.json, so this is the reliable path.
import { getStore } from "@netlify/blobs";

export const handler = async () => {
  try {
    const store = getStore({ name: "andromeda-reports", consistency: "strong" });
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
      body: JSON.stringify({ found: false, error: String((err && err.message) || err) }),
    };
  }
};
