import mongoose from 'mongoose';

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

const plantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    urduName: { type: String, trim: true },
    scientificName: { type: String, trim: true },
    category: { type: String, enum: PLANT_CATEGORIES, default: 'other', index: true },
    price: { type: Number, required: true, min: 0 },
    description: { type: String, trim: true, maxlength: 2000 },
    careInfo: {
      water: { type: String, trim: true },
      sunlight: { type: String, trim: true },
      soil: { type: String, trim: true },
      temperature: { type: String, trim: true },
    },
    images: [{ type: String, trim: true }],
    tags: [{ type: String, trim: true, lowercase: true }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

plantSchema.index({ name: 'text', urduName: 'text', scientificName: 'text', tags: 'text' });

export default mongoose.model('Plant', plantSchema);
