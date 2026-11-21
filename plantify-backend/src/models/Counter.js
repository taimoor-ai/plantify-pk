import mongoose from 'mongoose';

// Atomic sequence counter: har key (e.g. "PL-2026") ka apna number chalta hai.
// Do staff ek saath bill banayen tab bhi number duplicate nahi hota.
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false }
);

export default mongoose.model('Counter', counterSchema);
