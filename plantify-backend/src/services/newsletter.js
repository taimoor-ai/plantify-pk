import crypto from 'node:crypto';
import env from '../config/env.js';
import Subscriber from '../models/Subscriber.js';
import { sendMail } from './mailer.js';

// Stateless links: the token is an HMAC of the address, so nothing extra is stored and nobody can unsubscribe or
// confirm an address they cannot read mail for.
const sign = (purpose, email) => crypto.createHmac('sha256', env.JWT_SECRET).update(`${purpose}:${email}`).digest('hex');
export const makeToken = sign;
export function tokenOk(purpose, email, token) {
  const a = Buffer.from(sign(purpose, email));
  const b = Buffer.from(String(token));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const site = (path, email, purpose) =>
  `${env.CLIENT_URL.replace(/\/$/, '')}${path}?email=${encodeURIComponent(email)}&token=${sign(purpose, email)}`;

export const sendConfirmation = (email) =>
  sendMail({
    to: email,
    subject: 'Confirm your Plantify.pk subscription',
    text: `Please confirm that you want e-mails about new plants and products:\n${site('/subscribe/confirm', email, 'confirm')}\n\nIf this was not you, ignore this message and nothing will be sent.`,
  });

/**
 * Tells every confirmed subscriber about something newly in stock. Returns how many mails were queued;
 * the sending itself continues in the background (a mail failure never breaks the request).
 * shortcut: one mail at a time, fine for a few thousand subscribers; use a queue or a mail service's bulk API beyond that.
 */
export async function announceNewStock({ kind, name, price, description, path }) {
  let subs;
  try {
    subs = await Subscriber.find({ confirmed: true, isActive: true }).select('email name').lean();
  } catch (e) {
    console.error('[newsletter] could not load subscribers:', e.message); // the stock change itself already succeeded
    return 0;
  }
  const url = `${env.CLIENT_URL.replace(/\/$/, '')}${path}`;
  const run = async () => {
    for (const s of subs) {
      await sendMail({
        to: s.email,
        subject: `New at Plantify.pk: ${name}`,
        text:
          `Hello ${s.name || 'plant lover'},\n\nA new ${kind} is now in stock:\n\n${name}${price !== undefined ? `\nPrice: Rs ${price}` : ''}` +
          `${description ? `\n\n${description}` : ''}\n\nSee it here: ${url}\n\n` +
          `You get this because you subscribed to Plantify.pk updates. Unsubscribe: ${site('/unsubscribe', s.email, 'unsub')}`,
      });
    }
  };
  run().catch((e) => console.error('[newsletter]', e.message));
  return subs.length;
}
