/* ==========================================================================
   data.js - single place for Firestore subscriptions + backup/restore.
   Collections used by the app (unchanged from the original project):
   documents, labours, labourExpenses, labourPayments, labourWorks, sites, clientPayments, siteExpenses, counters
   ========================================================================== */
import { db, collection, onSnapshot, doc, setDoc, runTransaction } from "./firebase.js";

export const COLLECTIONS = {
  documents: "documents", labours: "labours", expenses: "labourExpenses",
  payments: "labourPayments", works: "labourWorks", sites: "sites", clientPayments: "clientPayments", siteExpenses: "siteExpenses",
};

/** Firestore doc -> plain object. The Firestore doc id always wins over any stale `id` field. */
export const mapDoc = (d) => ({ ...d.data(), id: d.id });

/** createdAt may be a Firestore Timestamp, ISO string or number. */
export function tsMillis(v) {
  if (!v) return 0;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v.seconds === "number") return v.seconds * 1000;
  const t = typeof v === "number" ? v : Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

/**
 * Subscribe to several collections at once.
 * @param keys  e.g. ["documents","labours"] (keys of COLLECTIONS)
 * @param onData  (state, readyKeys) - state[key] is an array (empty until first snapshot)
 * @param onError (err, key)
 * @returns unsubscribe()
 */
export function subscribe(keys, onData, onError) {
  const state = {}; const ready = new Set(); const unsubs = [];
  keys.forEach((k) => {
    state[k] = [];
    unsubs.push(onSnapshot(collection(db, COLLECTIONS[k]),
      (snap) => { state[k] = snap.docs.map(mapDoc); ready.add(k); onData(state, ready); },
      (err) => { console.error("Firestore listener failed:", k, err); if (onError) onError(err, k); }));
  });
  return () => unsubs.forEach((u) => u());
}

/* ---------- Backup / restore ---------- */
export function buildBackup(state) {
  return {
    app: "Kanifnath Construction ERP", exportedAt: new Date().toISOString(),
    documents: state.documents || [], labours: state.labours || [],
    labourExpenses: state.expenses || [], labourPayments: state.payments || [], labourWorks: state.works || [],
    sites: state.sites || [], clientPayments: state.clientPayments || [], siteExpenses: state.siteExpenses || [],
  };
}
/** Accepts both the dashboard backup keys and the labour-page keys (expenses/payments/works). */
export function normaliseBackup(data) {
  if (!data || typeof data !== "object") throw new Error("Not a backup file");
  const arr = (...names) => { for (const n of names) if (Array.isArray(data[n])) return data[n]; return []; };
  const out = {
    documents: arr("documents"), labours: arr("labours"),
    labourExpenses: arr("labourExpenses", "expenses"), labourPayments: arr("labourPayments", "payments"), labourWorks: arr("labourWorks", "works"),
    sites: arr("sites"), clientPayments: arr("clientPayments"), siteExpenses: arr("siteExpenses"),
  };
  const total = Object.values(out).reduce((s, a) => s + a.length, 0);
  if (!total) throw new Error("Backup file contains no records");
  return out;
}
/* Firestore document ids cannot contain "/", be "." / "..", or look like __reserved__. */
export const validDocId = (id) => { const t = String(id); return t.length > 0 && t.length <= 1500 && !t.includes("/") && t !== "." && t !== ".." && !/^__.*__$/.test(t); };
/** Small deterministic 53-bit string hash (cyrb53). Gives id-less records from very old backups a stable id so restoring twice never duplicates them. */
function hash53(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/**
 * Plans a restore without touching the database: [{col, id, data}] plus the records that were skipped (and why).
 * Records that already carry an id are written back to that SAME id. Records without one get a deterministic id.
 */
export function planRestore(data) {
  const n = normaliseBackup(data); const jobs = [], skipped = [];
  Object.entries(n).forEach(([col, records]) => records.forEach((r, i) => {
    if (!r || typeof r !== "object" || Array.isArray(r)) { skipped.push({ col, index: i, reason: "not a record" }); return; }
    const { id, ...rest } = r;
    const hasId = id !== undefined && id !== null && String(id) !== "";
    if (hasId && !validDocId(id)) { skipped.push({ col, index: i, reason: `invalid id "${String(id).slice(0, 40)}"` }); return; }
    jobs.push({ col, id: hasId ? String(id) : "legacy_" + hash53(col + JSON.stringify(rest)), data: rest });
  }));
  return { jobs, skipped };
}
/** Invoice / quotation counters must never be lower than the highest restored number, or the next save would reuse a number. Only ever raises a counter. */
async function syncCounters(documents) {
  let maxInv = 0, maxQuo = 0;
  documents.forEach((d) => { const num = String((d && d.number) || ""); let m;
    if (d && d.type === "Invoice" && (m = /^KC-(\d+)$/.exec(num))) maxInv = Math.max(maxInv, +m[1]);
    if (d && d.type === "Quotation" && (m = /^KC\/(\d+)$/.exec(num))) maxQuo = Math.max(maxQuo, +m[1]); });
  for (const [name, max] of [["invoice", maxInv], ["quotation", maxQuo]]) {
    if (!max) continue;
    await runTransaction(db, async (t) => {
      const ref = doc(db, "counters", name); const snap = await t.get(ref);
      const cur = snap.exists() ? (Number(snap.data().value) || 0) : 0;
      if (max > cur) t.set(ref, { value: max });
    });
  }
}
/**
 * Idempotent restore: every record is written back to the SAME document id (setDoc), so restoring twice never creates
 * duplicates. Existing documents with the same id are overwritten by the backup copy; nothing is ever deleted.
 * Returns { written, skipped: [...], counterWarning }.
 */
export async function restoreBackup(data, onProgress) {
  const { jobs, skipped } = planRestore(data);
  let done = 0;
  for (let i = 0; i < jobs.length; i += 15) {
    await Promise.all(jobs.slice(i, i + 15).map(async (j) => { await setDoc(doc(db, j.col, j.id), j.data); done++; }));
    if (onProgress) onProgress(done, jobs.length);
  }
  let counterWarning = "";
  try { await syncCounters(jobs.filter((j) => j.col === "documents").map((j) => j.data)); }
  catch (err) { counterWarning = "Records restored, but the invoice/quotation counters could not be updated: " + ((err && err.message) || err); }
  return { written: done, skipped, counterWarning };
}
export const backupCounts = (data) => { const n = normaliseBackup(data); return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v.length])); };
