import { scopedKey, canUsePacking } from "../accountScope";
import { validPackingState, cleanPackingReferences } from '../packly/schema';
import { retainChecklist, validate } from '../storage';
export const LOCAL_EVENT = 'eldly-local-save';
export const REMOTE_EVENT = 'eldly-cloud-update';
const KEY = 'checkly-data-v1';
export type Snapshot = Record<string, unknown>;
export function writeLocal(key: string, value: unknown) {
  if (key === 'packly-v1' && !canUsePacking()) return;
  const text = JSON.stringify(value);
  if (localStorage.getItem(scopedKey(key)) === text) return;
  localStorage.setItem(scopedKey(key), text);
  window.dispatchEvent(new Event(LOCAL_EVENT));
}
export function snapshot(): Snapshot {
  const raw = localStorage.getItem(scopedKey(KEY));
  const packing = canUsePacking() ? localStorage.getItem(scopedKey('packly-v1')) : null;
  return retainSnapshot({ ...(raw ? { [KEY]: JSON.parse(raw) } : {}), ...(packing ? { 'packly-v1': JSON.parse(packing) } : {}) });
}
export function validateSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const s = value as Snapshot;
  if (Object.keys(s).some(k => k !== KEY && k !== 'packly-v1')) return false;
  return (s[KEY] === undefined || validate(s[KEY])) && (!canUsePacking() || s['packly-v1'] === undefined || validPackingState(cleanPackingReferences(s['packly-v1'])));
}
export function retainSnapshot(s: Snapshot, advance = true): Snapshot {
  if (!validateSnapshot(s)) throw Error('Cloud data is incompatible. Your local data has been kept.');
  const checklist = s[KEY];
  return { ...(validate(checklist) ? { [KEY]: retainChecklist(checklist, advance) } : {}), ...(canUsePacking() && validPackingState(cleanPackingReferences(s['packly-v1'])) ? { 'packly-v1': cleanPackingReferences(s['packly-v1']) } : {}) };
}
export function pruneLocalHistory() {
  if (!canUsePacking()) {
    localStorage.removeItem(scopedKey('packly-v1'));
    localStorage.removeItem(scopedKey('packly-recovery-v1'));
  }
  const backupKey = scopedKey('eldly-before-shared-v2');
  const previousBackup = localStorage.getItem(backupKey);
  if (previousBackup) {
    let backup;
    try { backup = JSON.parse(previousBackup); } catch { /* Preserve unreadable recovery data. */ }
    if (validateSnapshot(backup?.data)) {
      const retained = JSON.stringify({ ...backup, data: retainSnapshot(backup.data) });
      if (retained !== previousBackup) localStorage.setItem(backupKey, retained);
    }
  }
  const previous = localStorage.getItem(scopedKey(KEY));
  if (!previous) return;
  const data = JSON.parse(previous);
  if (validate(data)) {
    const retained = retainChecklist(data);
    if (retained !== data) localStorage.setItem(scopedKey(KEY), JSON.stringify(retained));
  }
}
export function restore(s: Snapshot) {
  const retained = retainSnapshot(s);
  let changed = false;
  for (const name of [KEY, 'packly-v1']) {
    const key = scopedKey(name);
    const next = name in retained ? JSON.stringify(retained[name]) : null;
    if (localStorage.getItem(key) === next) continue;
    if (next === null) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
    changed = true;
  }
  if (!changed) return;
  window.dispatchEvent(new Event(REMOTE_EVENT));
}
export function exportDevice() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1, savedAt:new Date().toISOString(),data:snapshot()},null,2)],{type:'application/json'}));
  const a = document.createElement('a'); a.href=url; a.download='eldly-all-device-data.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
