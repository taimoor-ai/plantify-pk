import Subscriber from '../models/Subscriber.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { sendConfirmation, tokenOk } from '../services/newsletter.js';

// Same answer whether or not the address was already known (no way to probe the list)
export const subscribe = asyncHandler(async (req, res) => {
  const { email, name } = req.body;
  let sub = await Subscriber.findOne({ email: email.toLowerCase() });
  if (!sub) {
    try { sub = await Subscriber.create({ email, name }); } catch (e) { if (e.code !== 11000) throw e; sub = await Subscriber.findOne({ email: email.toLowerCase() }); }
  }
  // Already confirmed and active: nothing to send. Otherwise (new, pending, or came back after unsubscribing) ask for confirmation.
  if (sub && !(sub.confirmed && sub.isActive)) await sendConfirmation(sub.email);
  res.json({ success: true, message: 'If that address is valid, a confirmation link is on its way. Click it to start receiving updates.' });
});

export const confirm = asyncHandler(async (req, res) => {
  const { email, token } = req.body;
  if (!tokenOk('confirm', email.toLowerCase(), token)) throw ApiError.badRequest('This link is not valid');
  const s = await Subscriber.findOneAndUpdate({ email: email.toLowerCase() }, { $set: { confirmed: true, isActive: true, confirmedAt: new Date() }, $unset: { unsubscribedAt: 1 } }, { new: true });
  if (!s) throw ApiError.badRequest('This link is not valid');
  res.json({ success: true, message: 'You are subscribed. We will e-mail you about new plants and products.' });
});

export const unsubscribe = asyncHandler(async (req, res) => {
  const { email, token } = req.body;
  if (!tokenOk('unsub', email.toLowerCase(), token)) throw ApiError.badRequest('This link is not valid');
  await Subscriber.updateOne({ email: email.toLowerCase() }, { $set: { isActive: false, unsubscribedAt: new Date() } });
  res.json({ success: true, message: 'You have been unsubscribed.' });
});

// Staff: who is on the list
export const listSubscribers = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query);
  const filter = { confirmed: true, isActive: true };
  const [items, total] = await Promise.all([Subscriber.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit), Subscriber.countDocuments(filter)]);
  res.json({ success: true, data: items, meta: pageMeta(pg, total) });
});
