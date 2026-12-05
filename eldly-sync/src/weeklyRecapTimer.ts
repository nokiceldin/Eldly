import { WEEKLY_RECAP_HOUR } from "../shared/weekly-recap";

export function onWeeklyRecapRelease(refresh: () => void) {
 let timer: ReturnType<typeof setTimeout>;
 const schedule = () => {
  clearTimeout(timer);
  const now = new Date();
  const daysUntilMonday = (8 - now.getDay()) % 7;
  const release = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMonday, WEEKLY_RECAP_HOUR);
  if (release <= now) release.setDate(release.getDate() + 7);
  timer = setTimeout(() => {
   refresh();
   schedule();
  }, release.getTime() - now.getTime());
 };
 schedule();
 window.addEventListener("focus", schedule);
 return () => {
  clearTimeout(timer);
  window.removeEventListener("focus", schedule);
 };
}
