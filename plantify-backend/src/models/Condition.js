import mongoose from 'mongoose';

export const CONDITION_TYPES = [
  'pest',
  'fungal',
  'bacterial',
  'viral',
  'nutrient',
  'watering',
  'light',
  'heat_stress',
  'aging',
  'other',
];

export const SEVERITIES = ['low', 'medium', 'high'];

// Bimari / masla (disease or problem). Plant se alag rakha hai taake ek condition
// (e.g. yellowing) kai plants par lagu ho aur treatment ek hi jagah likhni paray.
const conditionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9_]+$/, 'key can only contain a-z, 0-9 and _'],
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    urduName: { type: String, trim: true },
    type: { type: String, enum: CONDITION_TYPES, default: 'other', index: true },
    severity: { type: String, enum: SEVERITIES, default: 'medium' },
    description: { type: String, trim: true, maxlength: 2000 },
    symptoms: [{ type: String, trim: true }],
    causes: [{ type: String, trim: true }],
    treatment: [{ type: String, trim: true }], // ordered steps
    prevention: [{ type: String, trim: true }],
    recoveryNote: { type: String, trim: true, maxlength: 500 },
    needsExpert: { type: Boolean, default: false }, // true => nursery staff se rabta karne ka kaho
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export default mongoose.model('Condition', conditionSchema);
