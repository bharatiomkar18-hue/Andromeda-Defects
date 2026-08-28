# Andromeda Defect Review

## What's new in this build

## Uploads are now shared with everyone, not just your browser

Previously, "Load new report" only updated the browser tab that used it --
by design, since a plain static site has no server, an upload could only
ever be a personal preview. That's no longer true: this site now includes
two small Netlify Functions (`netlify/functions/get-report.js` and
`save-report.js`) backed by Netlify Blobs (included free with your site),
so an upload is published centrally and shows up for **every** visitor on
their next page load.

(These are regular -- "Lambda-compatible" -- Netlify Functions, not Edge
Functions. An earlier build of this feature used Edge Functions, but their
npm-module support is still experimental and failed to bundle `@netlify/blobs`
at deploy time. Regular Functions fully support npm dependencies via
`package.json`, so that's what this uses. `netlify.toml` redirects
`/api/report` and `/api/save-report` to the actual function URLs, so nothing
in `index.html` needed to change.)

What this changes in practice:

- Uploading a file or pasting rows now calls `save-report`, which checks
  the password server-side and stores the (already deduped/normalized)
  rows in Netlify Blobs.
- Every page load calls `get-report` first; if a shared report exists, it
  takes priority over both the default data baked into `index.html` and
  this browser's own local cache.
- If the shared backend is unreachable for any reason (offline, functions
  not deployed yet), the dashboard quietly falls back to this browser's
  last upload (if any), then to the default dataset -- it never breaks.
- The password (`Cops@2026!`) is now a real server-side gate, not just a
  client-side deterrent -- update it in **both** `index.html`
  (`UPLOAD_PASSWORD`) and `netlify/functions/save-report.js`
  (`UPLOAD_PASSWORD`) together if you want to change it.
- `netlify.toml` now explicitly declares `[functions] directory =
  "netlify/functions"`. This directory is Netlify's documented default and
  shouldn't need declaring, but a deploy on this site built successfully
  while silently not registering the functions at all -- most likely a
  site-level Functions-directory setting (Site settings → Build & deploy →
  Functions) left over from however this site was first created,
  overriding the default. An explicit `netlify.toml` declaration takes
  precedence over that.
- **One-time manual setup required for Netlify Blobs on this site.**
  Netlify is supposed to auto-inject the site ID and an access token that
  Blobs needs into every Function -- but that auto-injection turns out to
  be unreliable on some sites (a known, long-standing Netlify platform
  issue: `MissingBlobsEnvironmentError` even with correct code and a
  successful deploy -- see multiple unresolved reports on Netlify's own
  support forum). To work around it, both functions now check for a
  manually-configured Personal Access Token first, and only fall back to
  auto-injection if one isn't set. **To finish enabling shared uploads:**
  1. In Netlify, click your avatar (top right) → **User settings** →
     **Applications** → **Personal access tokens** → **New access token**.
     Give it any name, generate it, and copy the token (you won't be able
     to see it again).
  2. In this site: **Site settings** → **Environment variables** → **Add a
     variable** → **Add a single variable**. Key: `BLOBS_TOKEN`. Value:
     the token you just copied. Save.
  3. Trigger a redeploy (**Deploys** → **Trigger deploy** → **Deploy
     site**) so the new environment variable is picked up -- environment
     variable changes don't apply retroactively to an already-built
     deploy.
  4. Try uploading a report again. If it still fails, the response now
     includes the underlying error message from Netlify Blobs itself,
     which is the next thing to share for debugging.

  You do **not** need to manually add `SITE_ID` -- Netlify provides it to
  every Function automatically, and it's a reserved variable name that
  can't be set or overridden through the environment variables UI anyway.
  If that automatic value ever turns out to be unreliable too (the same
  way the Blobs token's auto-injection was), there's a manual override for
  it: add a variable named `BLOBS_SITE_ID` (a different name, since
  `SITE_ID` itself is reserved) with your site's actual Site ID as the
  value -- found under **Site settings** → **General** → **Site details**
  (labeled "Site ID", sometimes "Project ID"). Only add this if `SITE_ID`
  turns out not to be enough on its own.
- **This feature needs one deploy to take effect** (Functions are bundled
  with the site on `git push`, same as everything else -- Netlify runs
  `npm install` automatically because of the new `package.json`). After
  that one deploy, uploads publish live with no further pushes needed.

## Native Excel (.xlsx / .xls) upload support

"Load new report" now accepts real Excel workbooks directly, not just CSV/TSV
exports. Pick an `.xlsx` or `.xls` file and the dashboard parses it entirely
in your browser (via SheetJS, loaded from a CDN) — no need to re-save as CSV
first. Excel's native date and number cells are read and converted the same
way a Formatted CSV export is, so results match either file type.

## Fix: dates and numbers from Metabase's "Formatted" export

Metabase's download panel defaults to "Formatted" (dates like
`August 4, 2026, 2:52 PM`, numbers like `1,298` with thousands separators).
The date/number parser previously only understood the "Unformatted" style
(`2026-08-04 14:52:59`, plain numbers) -- a Formatted upload silently produced
blank dates on every row, which broke the date filter and day-level summary
without any error message. Both parsers are now tolerant of either export
style.

## Local upload now survives a refresh

The "Load new report" panel always updated only the browser tab that used it
(by design -- an upload can't silently change what other viewers see). It used
to also disappear the moment that same tab was refreshed or reopened, which
looked like a bug. It now saves the uploaded data to that browser's
`localStorage` and restores it automatically on the next page load -- still
only in that browser, never for anyone else who opens the link.

## Uploads are password-protected

Loading a new report (file or paste) now requires a password
(`Cops@2026!`, set in `index.html` as `UPLOAD_PASSWORD`). **This is a soft
deterrent, not real security** -- the page has no backend, so the password is
readable by anyone who views the page source. It stops casual/accidental
uploads, not a determined viewer. Change it by editing `UPLOAD_PASSWORD` near
the top of the `<script>` block and redeploying if you want a different one.

There is no "Reset to original report" button anymore -- once a browser has
an uploaded/restored report, the only way back to the data baked into this
file is to clear that browser's `localStorage` for this site (or open it in
a different browser/incognito window).

## "Last updated" indicator

The header now shows when the currently-displayed data was generated --
either when this file was built (for the default dataset), or when the
active browser uploaded/restored a report.

- **Date filter** (From/To, plus Today / Last 7 days / Full MTD chips) alongside the
  existing RM filter — scopes every KPI, chart and table.
- **Day-level defect summary** — a trend chart (genuine/defect volume + defect-rate line)
  and a sortable day-by-day table.
- **RM summary** — a dedicated sortable table across all RMs, independent of the active
  RM filter.
- **Duplicate-attempt fix** — the source report can join one tracking ID to more than one
  OR/AT timestamp pair on the same operational day (an upstream reporting bug). The
  dashboard now keeps only the latest-AT-time line per (tracking ID, AT date) and drops
  the rest, both for the data baked into this file and for anything loaded via
  "Load new report."
- The default dataset baked into `index.html` is a live MTD pull from velsights
  (question 2234), deduplicated as above.


A single-file, self-contained dashboard for station-wise invalid-delivery-attempt
review across Andromeda stations — defect breakdown, escalation-distance and
fast-turnaround diagnostics, an RM-wise filter, and escalation contacts (RM/AM/POC)
per station. No backend, no build step: `index.html` is the entire site.

## Before you deploy — read this

This page embeds real data in the page source (visible to anyone with the URL,
via "View Source"):

- the invalid-attempt report (consignment IDs, timestamps, GPS distances)
- the escalation matrix (RM/AM/POC **names, email addresses, and personal
  mobile numbers**)

A default Netlify deploy is a **public URL** — anyone who has the link can open
it and read the page source, whether or not it's listed anywhere. Before you
share the link widely:

1. **Keep the GitHub repo private.** Don't publish this repo publicly.
2. **Restrict the Netlify site**, if the intended audience is narrower than
   "anyone with the link": Site settings → Sharing / Visitor access → Password
   protection, or Netlify Identity / SSO, depending on your Netlify plan.
3. `robots.txt` and the `X-Robots-Tag` header in `netlify.toml` already keep
   the page out of search engine indexes, but that is not access control —
   it only stops it from being *findable*, not from being *opened*.

If none of that applies (e.g. this is going on an internal network already
behind SSO, or the audience is fine seeing this data), you can ignore this
section.

## Deploy to Netlify via GitHub

1. Create a new GitHub repository and push this folder to it:
   ```bash
   git remote add origin <your-repo-url>
   git branch -M main
   git push -u origin main
   ```
   (This folder is already a git repo with one commit — see below.)

2. In Netlify: **Add new site → Import an existing project → GitHub** → pick
   the repo.

3. Build settings — `netlify.toml` in this repo sets these already, but if
   Netlify asks:
   - Build command: *(leave blank)*
   - Publish directory: `.`

4. Deploy. Netlify gives you a `*.netlify.app` URL immediately; attach a
   custom domain under Site settings → Domain management if you want one.

Every future `git push` to the connected branch triggers an automatic
redeploy — no other setup needed.

## Updating the data

Two different things can mean "update the data," and they work differently:

- **Day to day, for everyone:** use the "Load new report" panel inside the
  dashboard (top right, password required). It reads a CSV/TSV/Excel file or
  pasted rows entirely in your browser, then publishes the result to the
  shared backend (Netlify Edge Function + Blobs) — every visitor sees it on
  their next page load, with no git push needed.
- **Changing the default baked-in dataset** (what a *brand-new* visitor sees
  before any report has ever been uploaded, or what things fall back to if
  the shared backend is ever wiped): replace the `RAW_DATA` in `index.html`
  with a newer export baked in (ask Claude to rebuild it with the new file,
  the same way this one was built), commit, and push.

## Local preview

No build step — open `index.html` directly in a browser, or serve the folder
with any static file server, e.g.:

```bash
npx serve .
```
