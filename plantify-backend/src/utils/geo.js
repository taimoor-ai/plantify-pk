// Great-circle distance in km
export function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// Is a branch open right now (Pakistan time)? Handles closing after midnight (e.g. 18:00 - 02:00 is not supported: shortcut).
// shortcut: opening hours must not cross midnight; upgrade when a 24h/night branch exists.
export function isOpenNow(branch, date = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  if (branch.weeklyOff?.includes(WEEKDAYS.indexOf(p.weekday))) return false;
  const now = `${p.hour}:${p.minute}`;
  return now >= branch.openTime && now < branch.closeTime;
}
