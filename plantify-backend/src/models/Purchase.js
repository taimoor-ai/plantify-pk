import mongoose from 'mongoose';

export const PURCHASE_STATUSES = ['received', 'cancelled'];

const lineSchema = new mongoose.Schema({
  plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant' }, // set when the line is a catalog plant
  name: { type: String, required: true, trim: true, maxlength: 150 },
  quantity: { type: Number, required: true, min: 1 },
  unitCost: { type: Number, required: true, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
  section: { type: mongoose.Schema.Types.ObjectId, ref: 'Section' }, // where the stock goes
  stockAdded: { type: Boolean, default: false },
});

// Money taken off the slip total afterwards (short supply, damaged lot, discount agreed later ...)
const deductionSchema = new mongoose.Schema({
  amount: { type: Number, required: true, min: 0.01 },
  date: { type: String, required: true }, // YYYY-MM-DD
  description: { type: String, required: true, trim: true, maxlength: 300 },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

// Goods received from a supplier. Increases what we owe. Catalog plants with a section go into Inventory.
const purchaseSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true }, // PUR-2026-0001
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD (Pakistan)
    invoiceNumber: { type: String, trim: true, maxlength: 60 }, // supplier's own invoice / slip number, unique per supplier
    items: { type: [lineSchema], default: [] }, // empty for a slip recorded by its total only
    slipTotal: { type: Number, min: 0 }, // total printed on the slip, kept when items are entered too (to spot a missing page)
    deductions: { type: [deductionSchema], default: [] },
    deducted: { type: Number, default: 0, min: 0 }, // sum of deductions, kept in step with $inc
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: PURCHASE_STATUSES, default: 'received', index: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

purchaseSchema.virtual('net').get(function net() {
  return Math.round((this.total - (this.deducted || 0) + Number.EPSILON) * 100) / 100;
});
purchaseSchema.set('toJSON', { virtuals: true });
purchaseSchema.set('toObject', { virtuals: true });

// The same invoice number from the same supplier can be entered only once (a cancelled entry may be re-entered)
purchaseSchema.index(
  { supplier: 1, invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'received', invoiceNumber: { $type: 'string' } } }
);

export default mongoose.model('Purchase', purchaseSchema);
