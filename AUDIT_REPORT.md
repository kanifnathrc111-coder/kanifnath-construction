# Kanifnath ERP - Audit & Test Report (13 Dec 2026)

**Test environment (important):** the sandbox cannot reach Firebase, so every browser test ran in headless Chromium against an
in-memory MOCK of Firebase Auth/Firestore (real app code, fake backend). Nothing was run against your live Firebase project, and no
production data was touched. Real-Firebase behaviour (security rules, latency, billing) is NOT verified. Edge / Safari / a real phone were not tested (Chromium only; phone sizes emulated).

## Bugs found and fixed
| # | Area | Problem | Fix |
|---|------|---------|-----|
| 1 | CSS build | `app.css` was stale: it lacked the grid classes used by Quotation/Invoice, so the Quotation table rendered as a broken stack on desktop. The Invoice fix had been hand-pasted into the compiled file and would be wiped by the next `npm run build:css`. | Layout moved into `input.css`; CSS rebuilt. One shared grid for both pages. |
| 2 | Quotation | Header order (Description, L, W, H) did not match the field order (L, W, H, Description) when L/W/H was on. | Explicit column order; verified header/field drift = 0.0px at 1280/1366/1440/1920, all 4 layout variants. |
| 3 | Invoice/Quotation | Delete button overflowed its column; header text not aligned to input text. | Column widths + padding fixed. |
| 4 | Invoice | Opening a saved invoice re-computed every amount (history could silently change). | Stored amount shown exactly; recalculates only when qty/rate/L/W/H is edited. |
| 5 | Invoice | Old items without a unit were silently given "Cum". | Unit kept as saved. |
| 6 | Both | No validation: negative qty/rate, empty document, GST outside 0-100, advance > total. | Blocked with clear messages; advance warning shown live. |
| 7 | Quotation | Empty date saved as ""; site/validity not trimmed. | Defaults to today; trimmed. |
| 8 | Invoice | Share text said "Total" but sent the balance. | Now "Balance due". |
| 9 | Labour work | Client-rate snapshot was lost if quantity was typed before the description (first autosave had no match, then it stayed unpriced forever). | Snapshot taken when the work description is set/changed to a rated type; saved snapshots are otherwise never re-priced. |
| 10 | Labour work | "Site" box in a work row was silently ignored on save. | Saved value is honoured (falls back to the labour's site). |
| 11 | Labour work | Amounts stored with float noise (0.1x3). | Rounded to paise. |
| 12 | Site / Dashboard finance | Gross margin = priced client value minus labour cost of ALL entries (including unpriced ones) -> margin/net understated. | Margin uses labour cost of the same priced entries; unpriced labour cost shown separately and still counts in labour payable. |
| 13 | Labour page | Back button icon name wrong (`arrow-left`) -> no icon. | Fixed. |
| 14 | Sites | Native `confirm()` for delete; legacy sites (no profile) could not be deleted; duplicate site names allowed; no way to delete a wrong client payment / site expense / rate; double-click could double-submit. | Styled confirmation with record counts; legacy sites deletable; duplicate check; delete buttons with confirmation; buttons disabled while saving; rates saved with `updateDoc` (no stale overwrite). |
| 15 | Sites | Photo `src` not escaped. | Escaped. |
| 16 | Backup restore | Id-less records created duplicates on every restore; invalid ids aborted midway; restoring into an empty DB reset invoice numbering (duplicate numbers). | Deterministic ids, invalid records skipped and reported, counters only ever raised to the highest restored number. Restore twice = no duplicates (tested). |
| 17 | Dashboard | "Total Sites" ignored sites that exist only on records; every Firestore snapshot redrew everything and re-ran counters. | Union of sites; one redraw per frame; counters animate only when a value changed. |
| 18 | Service worker | CSS was stale-while-revalidate, so the first load after deploy would mix new HTML with old CSS. | CSS network-first, cache version v7, `?v=7` on stylesheets. |
| 19 | Accessibility | Closed mobile drawer was still keyboard-focusable; no skip link; tabs lacked roles. | `inert` drawer, skip link, tab roles, site modal Escape/focus handling. |
| 20 | Security | Public "Create an account" on a single-owner finance app. | Hidden by default (still available at `login.html?signup=1`). Also disable sign-up in Firebase Console. |

## Tests actually run
* Finance unit tests: **26 passed, 0 failed** (invoice/quotation totals, GST rounding, advance clamp, merged site names, date/site filters, overdue, per-entry labour/client/margin).
* Browser suite (mock Firebase, Chromium): **154 passed, 0 failed** - smoke of 10 page URLs with no JS errors; layout alignment/overflow at 1280/1366/1440/1920 in 4 variants x 2 documents; mobile/tablet card layout intact at 390/768/1100; calculations; save/edit/delete/double-click for quotation and invoice; labour rate snapshot; site delete/duplicate/transactions/rates; restore idempotency; auth redirect/invalid login; reduced motion.
* Syntax check of all inline module scripts and JS files: all OK.
* Print: invoice print view content verified and an A4 PDF rendered; **not** visually proof-read page by page.
* Measured (mock): dashboard DOM mutations for 40 rapid writes 840 -> 191; KPI numbers identical before/after. Labour page no longer listens to 2 unused collections (11 -> 9 reads on the tiny test data; the saving grows with real data).

## Not tested / limitations
Live Firebase, Firestore security rules (not in the ZIP - please review them yourself), Edge/Safari/real devices, load time on a real network (preload hints were added but not measured), `icon-1922.png` / `icon-5122.png` are not in the ZIP (404 until you add them; logo falls back to "KC").

## Decisions you should confirm
1. Site/Dashboard **net profit uses only priced work entries** (rule 3). Unpriced entries' labour cost is shown separately.
2. The older Dashboard "Profit" card (invoiced revenue incl. GST minus labour paid out) is unchanged but includes GST; it is a different measure from the site-based net profit. Left as-is and relabelled "invoice view".
3. L/W/H columns now come after Description on desktop for both documents (Invoice previously had them before Description).
4. Persistent Firestore cache (would cut reads further) was NOT enabled because it cannot be verified without the live project.

## Deploy
`npm install && npm run build:css` is only needed if you edit styles; `app.css` is already rebuilt. Upload everything (exclude `node_modules`). Never hand-edit `app.css` - use `input.css`.
