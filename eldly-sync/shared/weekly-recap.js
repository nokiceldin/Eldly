export const WEEKLY_RECAP_HOUR = 18;

export function weeklyRecapReady(weekEnd, today, hour) {
 const release = new Date(weekEnd + 'T12:00:00Z');
 release.setUTCDate(release.getUTCDate() + 1);
 const releaseDay = release.toISOString().slice(0, 10);
 return today > releaseDay || (today === releaseDay && hour >= WEEKLY_RECAP_HOUR);
}
