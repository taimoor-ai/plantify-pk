import crypto from 'node:crypto';

// 0/O aur 1/I/L nahi: print/QR ke neeche likha code parhne mein confusion na ho (31 characters).
// 8 characters => 31^8 ≈ 850 arab possibilities, isliye code guess karna practically namumkin hai.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const group = () => Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

// PP-7K4M-9QXE
export function generatePassportCode() {
  return `PP-${group()}-${group()}`;
}

export const PASSPORT_CODE_REGEX = /^PP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

// "pp 7k4m 9qxe", "PP7K4M9QXE", "pp-7k4m-9qxe" -> "PP-7K4M-9QXE"
export function normalizePassportCode(value) {
  if (typeof value !== 'string') return value;
  const compact = value.toUpperCase().replace(/[\s_-]/g, '');
  const m = /^PP([A-Z0-9]{8})$/.exec(compact);
  return m ? `PP-${m[1].slice(0, 4)}-${m[1].slice(4)}` : value.trim().toUpperCase();
}

// ---------------------------------------------------------------- bill share code
// One secret code per bill. The single QR printed on the bill encodes it and opens every plant of that
// bill. 10 characters from a 31-letter alphabet (~8e14 combinations): unguessable, unlike the
// sequential bill number, so it can safely act as the "key" to the customer's page.
export const SHARE_CODE_REGEX = /^[2-9A-HJKMNP-Z]{10}$/;

export function generateShareCode() {
  return Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
}

// "7k4m-9qxe-2p" -> "7K4M9QXE2P"
export const normalizeShareCode = (value) =>
  typeof value === 'string' ? value.toUpperCase().replace(/[\s_-]/g, '') : value;
