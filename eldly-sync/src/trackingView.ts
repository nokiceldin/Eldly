import { scopedKey } from './accountScope';
export type TrackingView = 'weekly' | 'monthly' | 'daily';
export function readTrackingView(): TrackingView {
  try {
    const saved = localStorage.getItem(scopedKey('track-view-v2'));
    return saved === 'daily' || saved === 'monthly' ? saved : 'weekly';
  }
  catch { return 'weekly'; }
}
export function rememberTrackingView(view: TrackingView) {
  try { localStorage.setItem(scopedKey('track-view-v2'), view); } catch { /* The view still works when storage is unavailable. */ }
}
