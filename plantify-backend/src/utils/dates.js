// All HR dates are calendar dates in Pakistan time, stored as strings ("YYYY-MM-DD", "YYYY-MM")
// so a timezone shift can never move a day or a month.
export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });

// "2026-11-28"
export const todayKey = (date = new Date()) => fmt.format(date);
export const monthOf = (dateKey) => dateKey.slice(0, 7);
export const currentMonth = () => monthOf(todayKey());

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const monthStart = (month) => `${month}-01`;
export const monthEnd = (month) => `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;

// Real calendar date check ("2026-02-31" matches the regex but does not exist)
export function isRealDate(dateKey) {
  if (!DATE_REGEX.test(dateKey)) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
