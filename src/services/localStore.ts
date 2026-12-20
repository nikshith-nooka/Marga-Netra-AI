// Everything the user adds stays in this browser (IndexedDB) and can be exported as JSON.
//  * reports:  incidents the user reported on the Live Radar
//  * feedback: confirmations ("I see this too") and "was this forecast right?" answers

import type { TrafficIncident } from '../types';

export interface FeedbackEntry {
  id?: number;
  kind: 'confirm_incident' | 'forecast';
  target: string; // incident id or road segment id
  value: string; // e.g. 'confirmed', 'right', 'too_slow', 'too_fast'
  detail?: Record<string, unknown>;
  at: string; // ISO time
}

const DB_NAME = 'marganetra';
const DB_VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('reports')) db.createObjectStore('reports', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('feedback')) db.createObjectStore('feedback', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveReport = (r: TrafficIncident) => run('reports', 'readwrite', (s) => s.put(r)).then(() => undefined);
export const listReports = () =>
  run<TrafficIncident[]>('reports', 'readonly', (s) => s.getAll()).then((rs) =>
    rs.sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
  );
export const addFeedback = (f: Omit<FeedbackEntry, 'id' | 'at'> & { at?: string }) =>
  run('feedback', 'readwrite', (s) => s.add({ ...f, at: f.at || new Date().toISOString() })).then(() => undefined);
export const listFeedback = () => run<FeedbackEntry[]>('feedback', 'readonly', (s) => s.getAll());

/** Reports within `km` of a point (straight-line), newest first. */
export function reportsNear(reports: TrafficIncident[], lat: number, lng: number, km: number): TrafficIncident[] {
  const kmPerDegLat = 111.32;
  return reports.filter((r) => {
    const dy = (r.lat - lat) * kmPerDegLat;
    const dx = (r.lng - lng) * kmPerDegLat * Math.cos((lat * Math.PI) / 180);
    return Math.hypot(dx, dy) <= km;
  });
}

export async function exportAll(): Promise<string> {
  const [reports, feedback] = await Promise.all([listReports(), listFeedback()]);
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'MargaNetra', reports, feedback }, null, 2);
}

/** Download the export as a file (browser only). */
export async function downloadExport(): Promise<void> {
  const blob = new Blob([await exportAll()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `marganetra-my-reports-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Delete everything MargaNetra keeps in this browser: the database and the theme choice. */
export function deleteAll(): Promise<void> {
  localStorage.removeItem('marganetra_theme');
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve(); // finishes once other tabs close the database
  });
}
