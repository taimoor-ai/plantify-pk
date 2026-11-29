import mongoose from 'mongoose';
import { normalizeLabel } from '../utils/labels.js';

export const PLANT_CATEGORIES = [
  'indoor',
  'outdoor',
  'flowering',
  'succulent',
  'palm',
  'herb',
  'fruit',
  'seasonal',
  'other',
];

export const SEASONS = ['spring', 'summer', 'monsoon', 'autumn', 'winter'];
export const DIFFICULTY = ['easy', 'medium', 'hard'];
export const PLACEMENT = ['indoor', 'outdoor', 'both'];
export const SUNLIGHT_LEVELS = ['low', 'indirect', 'partial', 'full'];
export const RISK_LEVELS = ['low', 'medium', 'high'];

// Model (classifier) ki ek class ko is plant se jorta hai.
//   label     : classifier ka exact class name, e.g. "money_plant_pest_damage"
//   condition : kaunsi bimari. null => is class ka matlab "healthy plant"
const mlClassSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      set: normalizeLabel,
      match: [/^[a-z0-9_]+$/, 'label can only contain a-z, 0-9 and _'],
    },
    condition: { type: mongoose.Schema.Types.ObjectId, ref: 'Condition', default: null },
  },
  { _id: false }
);

// Ek routine task, e.g. "Paani do" har 3 din baad
const routineTaskSchema = new mongoose.Schema(
  {
    task: { type: String, required: true, trim: true, maxlength: 200 },
    frequencyDays: { type: Number, min: 1 },
    season: { type: String, enum: ['all', ...SEASONS], default: 'all' },
    note: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

// Is plant par aam tor par lagne wali bimariyan (plant-specific note ke saath)
const commonConditionSchema = new mongoose.Schema(
  {
    condition: { type: mongoose.Schema.Types.ObjectId, ref: 'Condition', required: true },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const plantSchema = new mongoose.Schema(
  {
    // ---- Identity (knowledge base: nursery ke paas ho ya na ho) ----
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    urduName: { type: String, trim: true },
    scientificName: { type: String, trim: true },
    family: { type: String, trim: true },
    localNames: [{ type: String, trim: true }],
    category: { type: String, enum: PLANT_CATEGORIES, default: 'other', index: true },
    description: { type: String, trim: true, maxlength: 2000 },
    images: [{ type: String, trim: true }],
    tags: [{ type: String, trim: true, lowercase: true }],

    // ---- Selling (inventory alag collection mein hai) ----
    announcedAt: { type: Date }, // subscribers were told this plant is in stock (once)
    isSellable: { type: Boolean, default: true, index: true }, // false => sirf information, bechna nahi
    price: { type: Number, min: 0 }, // sellable ho to zaroori

    // ---- Care ----
    care: {
      difficulty: { type: String, enum: DIFFICULTY, default: 'easy' },
      placement: { type: String, enum: PLACEMENT, default: 'both' },
      sunlight: {
        level: { type: String, enum: SUNLIGHT_LEVELS },
        note: { type: String, trim: true, maxlength: 300 },
      },
      water: {
        intervalDays: {
          min: { type: Number, min: 0 },
          max: { type: Number, min: 0 },
        },
        overwateringRisk: { type: String, enum: RISK_LEVELS, default: 'medium' },
        note: { type: String, trim: true, maxlength: 500 },
      },
      soil: { type: String, trim: true, maxlength: 300 },
      temperature: {
        minC: { type: Number },
        maxC: { type: Number },
      },
      humidity: { type: String, enum: RISK_LEVELS }, // low | medium | high
      fertilizer: {
        intervalDays: { type: Number, min: 1 },
        note: { type: String, trim: true, maxlength: 300 },
      },
      toxicToPets: { type: Boolean },
      bestSeason: [{ type: String, enum: SEASONS }], // lagane ka behtareen mausam
      notes: { type: String, trim: true, maxlength: 1000 },
    },
    careRoutine: [routineTaskSchema],

    // ---- Bimariyan aur ML labels ----
    commonConditions: [commonConditionSchema],
    mlClasses: [mlClassSchema],

    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

plantSchema.index({ name: 'text', urduName: 'text', scientificName: 'text', localNames: 'text', tags: 'text' });

// Ek label sirf ek plant ka ho sakta hai. Partial filter isliye ke khali array wale
// plants index mein na aayein (warna "undefined" dup-key ka masla aata hai).
plantSchema.index(
  { 'mlClasses.label': 1 },
  { unique: true, partialFilterExpression: { 'mlClasses.label': { $type: 'string' } } }
);

plantSchema.pre('validate', function checkPlant(next) {
  if (this.isSellable && (this.price === undefined || this.price === null)) {
    this.invalidate('price', 'price is required when the plant is sellable');
  }

  const water = this.care?.water?.intervalDays;
  if (water?.min != null && water?.max != null && water.min > water.max) {
    this.invalidate('care.water.intervalDays', 'min cannot be greater than max');
  }
  const temp = this.care?.temperature;
  if (temp?.minC != null && temp?.maxC != null && temp.minC > temp.maxC) {
    this.invalidate('care.temperature', 'minC cannot be greater than maxC');
  }

  const labels = this.mlClasses.map((c) => c.label);
  if (new Set(labels).size !== labels.length) {
    this.invalidate('mlClasses', 'duplicate label inside the same plant');
  }
  next();
});

export default mongoose.model('Plant', plantSchema);
