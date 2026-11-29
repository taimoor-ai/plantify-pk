import { EventEmitter } from 'node:events';
import Branch, { DAYS } from '../models/Branch.js';
import Counter from '../models/Counter.js';

// In-process event bus for the live map (Server-Sent Events).
// shortcut: single server instance only, run several instances -> publish through Redis/Mongo change streams.
export const branchEvents = new EventEmitter();
branchEvents.setMaxListeners(0);

export async function nextBranchCode() {
  const c = await Counter.findOneAndUpdate({ _id: 'BR' }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return `BR-${String(c.seq).padStart(3, '0')}`;
}

const karachiParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

// Is the branch open right now (Pakistan time)? null when no opening hours are configured.
export function isOpenNow(branch, now = new Date()) {
  if (branch.status !== 'active') return false;
  if (!branch.hours?.length) return null;
  const parts = Object.fromEntries(karachiParts.formatToParts(now).map((p) => [p.type, p.value]));
  const day = parts.weekday.toLowerCase().slice(0, 3);
  const today = branch.hours.find((h) => h.day === day);
  if (!today || today.closed || !today.open || !today.close) return false;
  const time = `${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`;
  return time >= today.open && time < today.close;
}

// Public representation (no internal ids of staff; manager only by name when populated)
export function toPublicBranch(b, now = new Date()) {
  const o = typeof b.toObject === 'function' ? b.toObject() : b;
  return {
    _id: o._id,
    code: o.code,
    name: o.name,
    description: o.description,
    isMain: o.isMain,
    status: o.status,
    isOpenNow: isOpenNow(o, now),
    address: o.address,
    city: o.city,
    province: o.province,
    lat: o.lat,
    lng: o.lng,
    phone: o.phone,
    whatsapp: o.whatsapp,
    email: o.email,
    services: o.services,
    hours: o.hours,
    images: o.images,
  };
}

// GeoJSON for map libraries (Leaflet, Mapbox, Google Maps data layer). Coordinates are [lng, lat].
export const toFeature = (b, now) => {
  const p = toPublicBranch(b, now);
  return { type: 'Feature', id: String(p._id), geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties: p };
};

// Great-circle distance in km
export function distanceKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export const publishBranch = (type, branch) => branchEvents.emit('change', { type, branch: toFeature(branch) });
export { DAYS, Branch };
