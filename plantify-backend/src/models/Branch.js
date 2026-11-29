import mongoose from 'mongoose';
import { normalizePhone, PHONE_REGEX } from '../utils/phone.js';

export const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Kashmir'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

// Rough bounding box of Pakistan: rejects swapped or foreign coordinates
export const PK_BOUNDS = { minLat: 23.5, maxLat: 37.1, minLng: 60.8, maxLng: 77.9 };

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: [/^[A-Z0-9-]{2,12}$/, 'Code: 2-12 letters/digits/dashes'] },
    isMain: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },

    address: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, required: true, trim: true, maxlength: 80, index: true },
    province: { type: String, enum: PROVINCES },
    phone: { type: String, trim: true, set: normalizePhone, match: [PHONE_REGEX, 'Invalid phone number'] },
    email: { type: String, trim: true, lowercase: true, maxlength: 120 },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },

    // Shown on the live map
    location: {
      lat: { type: Number, required: true, min: PK_BOUNDS.minLat, max: PK_BOUNDS.maxLat },
      lng: { type: Number, required: true, min: PK_BOUNDS.minLng, max: PK_BOUNDS.maxLng },
    },
    openTime: { type: String, match: HHMM, default: '09:00' },
    closeTime: { type: String, match: HHMM, default: '20:00' },
    weeklyOff: { type: [{ type: Number, min: 0, max: 6 }], default: [] }, // 0 = Sunday
    services: { type: [String], default: [] }, // e.g. plants, pots, landscaping, delivery
    images: { type: [String], default: [] },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);

export default mongoose.model('Branch', branchSchema);
