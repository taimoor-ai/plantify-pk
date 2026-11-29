import mongoose from 'mongoose';

export const CARRIAGE_STATUSES = ['planned', 'loaded', 'in_transit', 'completed', 'cancelled'];

const damageSchema = new mongoose.Schema({
  plantName: { type: String, required: true, trim: true, maxlength: 120 },
  quantity: { type: Number, required: true, min: 1 },
  reason: { type: String, trim: true, maxlength: 300 },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  reportedAt: { type: Date, default: Date.now },
  reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
});

// One trip carrying plants (usually several orders) from a branch to a destination.
const carriageSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true }, // CAR-2026-0001
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    driverName: { type: String, trim: true, maxlength: 80 },
    driverPhone: { type: String, trim: true, maxlength: 20 },
    fromBranch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' },
    destination: { type: String, trim: true, maxlength: 200 }, // free text: city / area / customer
    plannedFor: { type: String }, // YYYY-MM-DD
    orders: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }], default: [] },

    status: { type: String, enum: CARRIAGE_STATUSES, default: 'planned', index: true },
    departedAt: { type: Date },
    arrivedAt: { type: Date },
    distanceKm: { type: Number, min: 0 },

    // costs of the trip (hired freight, fuel, tolls, loading ...)
    freightCost: { type: Number, default: 0, min: 0 },
    fuelCost: { type: Number, default: 0, min: 0 },
    otherCost: { type: Number, default: 0, min: 0 },

    damage: { type: [damageSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 1000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

carriageSchema.virtual('totalCost').get(function totalCost() {
  return Math.round(((this.freightCost || 0) + (this.fuelCost || 0) + (this.otherCost || 0) + Number.EPSILON) * 100) / 100;
});
carriageSchema.set('toJSON', { virtuals: true });
carriageSchema.set('toObject', { virtuals: true });

export default mongoose.model('Carriage', carriageSchema);
