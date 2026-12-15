import { supabase } from './sync/client';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { setAccountScope } from './accountScope';
import { load, persist, validate } from './storage';
import { recordAppVisit } from './appVisit';
import { trackingStreak } from '../shared/streak';
import { flatten, inflate, apply, diff } from './sync/records';

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  vi.spyOn(supabase,'rpc').mockResolvedValue({data:true});
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-05T18:00:00Z'));
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) });
  vi.stubGlobal('window', new EventTarget());
  setAccountScope('guest');
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); setAccountScope('guest'); });

it('records opening once per day without adding a habit or changing its entries', () => {
  recordAppVisit();
  const saved = load();
  recordAppVisit();
  expect(load()).toEqual(saved);
  expect(saved.mapping?.entries).toEqual({});
  expect(saved.mapping?.habits).toEqual([]);
  expect(trackingStreak(saved.mapping, '2026-12-05').streak).toBe(1);
  vi.setSystemTime(new Date('2026-12-06T18:00:00Z'));
  recordAppVisit();
  expect(trackingStreak(load().mapping, '2026-12-06').streak).toBe(2);
  expect(validate(load())).toBe(true);
});
it('keeps visits when an already-open editor saves and keeps accounts isolated', () => {
  const oldEditor = load();
  recordAppVisit();
  persist({ ...oldEditor, sound: !oldEditor.sound });
  expect(load().mapping?.visits).toEqual({ '2026-12-05': true });
  setAccountScope('someone-else');
  expect(load().mapping?.visits).toBeUndefined();
});
it('merges different devices’ per-day visit records through the existing cloud record format', () => {
  const original = flatten({ 'checkly-data-v1': load() });
  recordAppVisit();
  const first = flatten({ 'checkly-data-v1': load() });
  const secondData = load();
  secondData.mapping!.visits = { '2026-12-06': true };
  const second = flatten({ 'checkly-data-v1': secondData });
  const merged = inflate(apply(first, diff(original, second))) as { 'checkly-data-v1': ReturnType<typeof load> };
  expect(merged['checkly-data-v1'].mapping?.visits).toEqual({ '2026-12-05': true, '2026-12-06': true });
  expect(trackingStreak(merged['checkly-data-v1'].mapping, '2026-12-06').streak).toBe(2);
});

it('celebrates the first visible daily visit once, including when the visit was already recorded before mount', async () => {
  const { claimVisitCelebration } = await import('./appVisit');
  expect(await claimVisitCelebration()).toBeNull();
  recordAppVisit();
  expect(await claimVisitCelebration()).toEqual({from:0,to:1});
  recordAppVisit();
  expect(await claimVisitCelebration()).toBeNull();
  vi.setSystemTime(new Date('2026-12-06T18:00:00Z'));
  recordAppVisit();
  expect(await claimVisitCelebration()).toEqual({from:1,to:2});
  expect(await claimVisitCelebration()).toBeNull();
  setAccountScope('other-person');
  recordAppVisit();
  expect(await claimVisitCelebration()).toEqual({from:0,to:1});
});

it('keeps dismissed recaps when an older task or tracker snapshot is saved', () => {
  const stale = load();
  persist({...stale, recapSeen:{'week:2026-11-23':true}});
  persist({...stale, sound:!stale.sound});
  expect(load().recapSeen).toEqual({'week:2026-11-23':true});
  persist({...stale, recapSeen:{'week:2026-11-30':true}});
  expect(load().recapSeen).toEqual({'week:2026-11-23':true,'week:2026-11-30':true});
  setAccountScope('other-person');
  expect(load().recapSeen).toBeUndefined();
});
