import mongoose from 'mongoose';

// Nursery ka ek physical section (e.g. "Rose Section"). Smart irrigation isi par chalegi.
const sectionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500 },
    watering: {
      moistureThreshold: { type: Number, min: 0, max: 100, default: 40 }, // % se neeche ho to paani do
      durationMinutes: { type: Number, min: 1, default: 10 },
      skipIfRain: { type: Boolean, default: true },
    },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' }, // which branch this section belongs to
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model('Section', sectionSchema);
