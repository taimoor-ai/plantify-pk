import mongoose from 'mongoose';

export const VEHICLE_TYPES = ['pickup', 'truck', 'van', 'bike', 'rickshaw', 'other'];

const vehicleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    plate: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
    type: { type: String, enum: VEHICLE_TYPES, default: 'pickup' },
    ownership: { type: String, enum: ['own', 'hired'], default: 'own' },
    capacityPlants: { type: Number, min: 1 }, // roughly how many plants fit
    driverName: { type: String, trim: true, maxlength: 80 },
    driverPhone: { type: String, trim: true, maxlength: 20 },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' },
    isActive: { type: Boolean, default: true, index: true },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

export default mongoose.model('Vehicle', vehicleSchema);
