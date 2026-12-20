# YashFlow CA Connect — test MVP (v0.1)

A self-contained, email-first browser demo for a CA with 25 fictional clients. No n8n, Hermes, paid dependencies or live mailbox access are required.

## Run locally

From this directory run `python3 -m http.server 8000` or `npm run dev`, then visit http://localhost:8000. Use a local HTTP server, not file://, for browser storage and clipboard features.

Run `npm test` for workflow tests. The demo is statically hosted, with one optional serverless function.

## Deploy to Vercel

Import this folder as a new project (Other framework), with no framework build command; the root contains the site. Alternatively install Vercel CLI, log in, then run `vercel` inside the folder and use `vercel --prod` when ready. The `api/interpret.js` file is an optional Vercel Node function. No credentials required for initial rules-only demo.

For the optional AI feature, set environment variables in the Vercel project (server-side only):
- OPENROUTER_API_KEY: provider key
- OPENROUTER_MODEL: model identifier that supports JSON output
- DEMO_AI_TOKEN: a unique long random access token, shared only with authorised testers

After deployment, enter the **demo access token** in Settings. Never enter the provider key in the app. AI calls only run on explicit request and confirmation, and classify supplied synthetic document text or interpret a reply. If disabled or unavailable, local rules remain usable. A model-backed run requires configured credentials and is not part of the default demo. Set provider spend limits before enabling this endpoint.

## Test workflow

1. See 25 sample clients and current-month requests.
2. Add/edit a client or import a CSV (download sample from Import).
3. Start a collection cycle for another month; existing requests are skipped.
4. Open a request, inspect checklist and create an email draft.
5. Prepare outstanding reminders in Email centre; open in a mail client or copy text; explicitly mark sent after actual sending.
6. Upload a **synthetic** text/CSV file with date in its filename (e.g. bank_statement_2026-12.txt), suggest classification and add it to review.
7. Approve, or request correction with a note. Verify the checklist status changes. Log an example reply and promised date; reminders respect that date and configured interval.
8. Export collection status as CSV. Approved plain-text invoices with extracted fields can export as XLSX using the previous prototype's local parser. Inspect and validate financial values independently.
9. Reset demo when finished.

## Scope and limitations

- **Demo only, not production-ready. Use synthetic/fictional information.** No multi-user login, server database, secure vault or actual Gmail/Outlook ingestion. Client metadata persists in localStorage; original uploaded files in IndexedDB. The page is not a secure customer portal. Browser storage can be lost or accessed by another user of the same browser profile.
- Emails are editable drafts/links; no real automatic send, mailbox sync, or WhatsApp messages. A user manually records sent state and replies. The scheduler is represented by the collection-cycle and reminder-preparation buttons, not a background service.
- PDF/images/XLSX are retained as attachments for manual review; automated content extraction only handles readable text, CSV/JSON and text invoice patterns. OCR/DocStrange integration is not wired to this web demo yet.
- Suggestions are not financial verification. All files require explicit human approval.
- Production needs account/tenant authentication and authorisation, durable DB and storage, encrypted credentials, controlled intake mailbox via provider OAuth/webhooks, attachment malware checks, retry/idempotency and scheduled jobs, retention/audit controls, and optional approved WhatsApp message templates. Build those only after validation.
- Default example.test emails are fictional and deliberately undeliverable.

## Included test evidence

Fourteen Node tests cover seed data, checklist status, reminders, classifications, CSV output, rendering all six pages, modal rendering, draft generation, and API access guards. A Playwright browser test is included for use where a Chromium binary is installed. This workspace's Chromium executable was unavailable, so a real-browser end-to-end run has not yet been verified.

Use the fictional files in `samples/` to test correct-period and wrong-period handling. The standalone HTML preview (provided separately) is useful for a quick look; use the local HTTP server or Vercel for consistent file storage, clipboard and optional API functionality.
