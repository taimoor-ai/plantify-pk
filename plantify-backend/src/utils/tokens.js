import crypto from 'node:crypto';

// Random URL-safe token (sent to the user) + its SHA-256 hash (stored in the database).
// A database leak therefore never exposes usable reset/verification links.
export function createToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
