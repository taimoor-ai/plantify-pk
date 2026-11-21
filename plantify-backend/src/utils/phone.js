// Pakistani phone numbers ko ek shakal dena taake ek hi customer do baar na bane:
//   "+92 300 1234567", "0300-1234567", "3001234567"  ->  "03001234567"
export function normalizePhone(value) {
  if (typeof value !== 'string') return value;
  let digits = value.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('0092')) digits = digits.slice(4);
  else if (digits.startsWith('92') && digits.length >= 12) digits = digits.slice(2);

  if (!digits.startsWith('0')) digits = `0${digits}`;
  return digits;
}

// 0 + 9 ya 10 digits (mobile: 03xx xxxxxxx, landline: 051 xxxxxxx)
export const PHONE_REGEX = /^0\d{9,10}$/;
