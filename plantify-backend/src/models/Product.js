import mongoose from 'mongoose';

export const PRODUCT_TYPES = ['kit', 'fertilizer', 'pesticide', 'soil', 'pot', 'tool', 'seed', 'other'];

// Non-plant goods: kits (e.g. an insect repellent kit), fertilizers, pots, tools ...
const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 150 },
    type: { type: String, enum: PRODUCT_TYPES, default: 'other', index: true },
    description: { type: String, trim: true, maxlength: 2000 },
    includes: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] }, // what is inside a kit
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    images: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    announcedAt: { type: Date }, // set once, when subscribers were told about it (so they are never mailed twice)
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

productSchema.virtual('inStock').get(function inStock() { return this.stock > 0; });
productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });

export default mongoose.model('Product', productSchema);
