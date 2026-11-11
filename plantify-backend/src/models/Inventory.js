import mongoose from 'mongoose';

const inventorySchema = new mongoose.Schema(
  {
    plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant', required: true },
    section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section', required: true },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 5 },
  },
  { timestamps: true }
);

// Ek plant ek section mein sirf ek inventory row rakhta hai
inventorySchema.index({ plant: 1, section: 1 }, { unique: true });

inventorySchema.virtual('isLowStock').get(function isLowStock() {
  return this.quantity <= this.lowStockThreshold;
});

inventorySchema.set('toJSON', { virtuals: true });
inventorySchema.set('toObject', { virtuals: true });

export default mongoose.model('Inventory', inventorySchema);
