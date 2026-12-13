# Kanifnath Construction ERP

Static HTML + JavaScript app (Firebase Auth + Firestore), styled with Tailwind CSS. No framework, no bundler at runtime.

## Run / deploy
* **Deploy (GitHub Pages or any static host):** upload the folder as is. `app.css` is pre-built and committed, so no build step is needed. All paths are relative, so it works from a sub-folder (`/repo/`).
* **Local:** serve the folder over HTTP (`npx serve .` or `python3 -m http.server`). Opening via `file://` will not work (ES modules + Firebase).
* **Changing styles:** `npm install` then `npm run build:css` (or `npm run watch:css`). Tailwind scans `*.html` and `*.js`. Colours/theme live in `tailwind.config.js` and `input.css`. `print.css` is hand-written on purpose (A4 print layout) and is separate from Tailwind.

## Files
| File | Purpose |
|---|---|
| `login.html` | Firebase email/password sign-in, then 4-digit PIN screen-lock |
| `index.html` | Owner Dashboard (real Firestore data, filters, KPIs, charts, backup/restore) |
| `sites.html` | Site cards and full Site Profile: photo, client, Labour, Work Entries, Client Rates, combined Transactions (Income + / Expense −), invoices and quotations |
| `Billing Calculator Page.html` | Invoice create / edit / print. Open an existing one with `?id=<docId>` |
| `quotation.html` | Quotation create / edit / print (`?id=<docId>`) |
| `labour-management.html` | Existing Labour Register, work log, expenses, payments and reports (`?labour=<id>`); opened from a Site profile |
| `history.html` | All records, search / filters / CSV / view / edit / print / delete |
| `common.js` | Auth guard, app shell (sidebar, mobile drawer), toasts, modals, formatting |
| `data.js` | Firestore subscriptions, backup / idempotent restore |
| `finance.js` | Pure finance calculations shared by Dashboard and History |
| `firebase.js` | **Unchanged** Firebase config + helpers |
| `sw.js`, `manifest.json` | PWA |

## Firestore data and new Site records
Collections: `documents` (Invoice + Quotation), `counters`, `labours`, `labourWorks`, `labourExpenses`, `labourPayments`, plus new `sites`, `clientPayments`, and `siteExpenses`. Existing records are not deleted or bulk-migrated. Legacy site names are shown as Site cards from existing Labour / Work / Invoice records; open a legacy Site and add its profile photo and details. New site metadata and client rates are stored in `sites`; client receipts and non-labour site costs are stored separately, but displayed together in the Site Transactions area. Client mobile and optional alternate numbers are stored on the Site Profile. New fields are additive only: invoices gain `terms`, `gstPercent` (already written by the old page), `updatedAt`; quotations gain `scope`, `specs`, `terms`, `payment`, `docTitle`, `gstIncluded`, `showAmounts`, `updatedAt`. Older records without these still open (defaults are used).

## How the money figures are defined
* **Invoice total** = `subtotal + gstAmount` (older records: `amount + advance`). `amount` on an invoice is the **balance after advance** (as the original app saved it).
* **Pending** = `amount` of invoices with status *Pending*. **Received** = total - pending.
* **Revenue (invoiced)** = sum of invoice totals. *(The old dashboard summed `amount`, i.e. the balance only, which under-reported revenue whenever an advance was taken.)*
* **GST:** Revenue and Profit include GST collected (GST is not netted out). Invoice GST = round(subtotal x GST% to the paise); quotation GST is fixed 18% (can be switched off per quotation). All totals are computed in whole paise so the printed subtotal + GST always equals the printed total.
* **Site Profile finance:** new Work Entries snapshot the Client Rate configured for the Site and Work Type. Company Work Value = quantity × saved Client Rate; Labour Work Cost = quantity × Labour Rate; Gross Margin = Work Value − Labour Work Cost. Net Profit/Loss subtracts Site Expenses. Client cash receipts and actual labour/site cash outflows are tracked separately for Cash Balance. Older Work Entries without a saved Client Rate remain unpriced; they are not silently re-rated.
* **Legacy Dashboard KPI:** the original Dashboard summary still provides the legacy invoice / labour view. Use the Site Profile for the newer Client Rate-based work margin, Net Profit/Loss, and cash balance.
* Site names from existing records are matched case-insensitively with extra spaces ignored. A new `sites` collection stores the Site Profile (photo, client, address, status and rate card). Existing Labour Add form and Labour Register layout remain unchanged; Site profiles display the assigned Labour list.

## Known limitations / needs Firebase Console access
* New Firestore collections `sites`, `clientPayments`, and `siteExpenses` must be allowed by your existing authenticated-owner Security Rules. Rules are not included in this ZIP and were not changed.
* Site profile photos are resized JPEG data URLs stored in the `sites` document. Keep images small; the app scales them down before saving.
* Client Rate matching uses the Site Rate card Work Type compared case-insensitively with the Labour Work Entry Description. For a new Work Entry, the matched Client Rate is saved as a snapshot. Changing the Site Rate later affects only new entries. Existing historical Work Entries with no saved Client Rate remain unpriced.
* **Firestore Security Rules and Auth settings are not in the ZIP and were not verified.** The `apiKey` in `firebase.js` is a public identifier by design; real protection is the rules. Please check that rules require authentication (ideally restrict to your own user ids).
* **Account sign-up is open in the UI** (login page offers "Create an account"). Unless sign-up is disabled in Firebase Authentication, anyone could register and, depending on your rules, read data. The app does not change any Firebase setting. To fix it yourself: Firebase Console > Authentication > Settings > User actions > untick "Enable create (sign-up)", **after** all legitimate users already exist.
* **Firestore Rules (do this in Firebase Console > Firestore Database > Rules):** require sign-in and, ideally, only your own user ids, e.g. `allow read, write: if request.auth != null && request.auth.uid in ["<YOUR_UID_1>", "<YOUR_UID_2>"];` inside `match /databases/{database}/documents { match /{document=**} { ... } }`. Use the Rules Playground to confirm a signed-out request is denied. Not verified by this project.
* **The 4-digit PIN is client-side only**: it is visible in the page source (`login.html`) and does not protect any data. It is a screen-lock convenience, not authentication. Change it by editing `correctPin` in `login.html`.
* Offline: the PWA caches the app shell only; data needs a connection (Firestore offline persistence is not enabled).
* **Logo icons:** `icon-1922.png` and `icon-5122.png` are referenced (manifest, favicon, headers, print) but were **not included in the uploaded ZIP**. Put your real files next to `index.html`. Until then a neutral "KC" placeholder (`logo-placeholder.svg`, not the real logo, only used on-screen as an `onerror` fallback) is shown, and Chrome will not offer "Install" without the two PNGs (192x192 and 512x512).
* Offline: the service worker also caches the versioned Firebase SDK files after the first online visit; data itself still needs a connection.

## Site-centric navigation update
- Main sidebar now shows **Sites Management**. Site cards are built from existing Site names in Labour, Work and Invoice records as well as saved Site Profiles; existing records are not bulk-moved.
- Each Site Profile has Overview, Labour, Work Entries, Client Rates, Transactions, and Reports & History sections. The existing Labour Add form and Labour Register workflow are retained.
- Client Mobile Number and optional Alternate Number are saved in the Site Profile. The Site name remains locked while editing an existing profile to protect links to old records.
- Transactions is one UI area for Income (+) and Expense (−). New client receipts continue to be stored in `clientPayments`; new site costs continue to be stored in `siteExpenses`, preserving the existing backup/data structure. Existing labour payments and labour expenses are also shown in this combined list, while labour earned/payable is calculated separately.
- Dashboard includes an all-sites owner summary. Its Work Value / Net Profit use priced Work Entries; the legacy invoice KPIs and invoice collection view remain available and are not added again to Work Value.

## Validation notes
- Inline JavaScript syntax checks passed for the HTML pages, and the existing finance calculation smoke test completed.
- A full browser + Firebase integration test was not possible in this environment. New Firestore collections `sites`, `clientPayments`, and `siteExpenses` require authenticated-owner read/write permission in Firebase Security Rules. The current Firebase Rules were not part of the ZIP and were not verified.
- Tailwind CSS rebuild was not run because `node_modules` was not included in the upload. The existing compiled `app.css` is retained.
