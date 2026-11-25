import mongoose from 'mongoose';

export const HISTORY_TYPES = ['sale', 'diagnosis', 'maintenance', 'note'];

// Plant ki zindagi ka ek record. `by` aur `isPublic` andar ki cheezein hain; public page par
// `by` kabhi nahi jata, aur `isPublic: false` entries bhi nahi.
const historySchema = new mongoose.Schema({
  type: { type: String, enum: HISTORY_TYPES, required: true },
  at: { type: Date, default: Date.now },
  title: { type: String, trim: true, maxlength: 150 },
  details: { type: String, trim: true, maxlength: 2000 },
  condition: { type: mongoose.Schema.Types.ObjectId, ref: 'Condition' }, // diagnosis ke liye
  confidence: { type: Number, min: 0, max: 1 }, // ML diagnosis ho to
  photoUrl: { type: String, trim: true },
  isPublic: { type: Boolean, default: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // andar ka: public par nahi
});

// Bechi gayi plant ka digital pasport. Bill confirm hote hi khud banta hai.
//  - quantity 1  : ek asli plant (ek QR)
//  - quantity >1 : batch (bohat zyada plants ek line mein, jaise 200 marigold) ka ek hi pasport
const passportSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // PP-7K4M-9QXE (QR isi ka link hota hai)
    status: { type: String, enum: ['active', 'void'], default: 'active', index: true },

    // Kis bill ki kaunsi line se bana (dobara issue karne par duplicate na bane)
    bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
    billNumber: { type: String, required: true, index: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    unitIndex: { type: Number, required: true, min: 1 },

    kind: { type: String, enum: ['plant', 'other_plant'], required: true },
    plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant' }, // catalog plant ho to (care info yahin se live aati hai)
    plantName: { type: String, required: true, trim: true },
    quantity: { type: Number, default: 1, min: 1 },

    // Sirf staff ko dikhta hai. Public response mein kabhi nahi.
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },

    soldAt: { type: Date, required: true },
    history: { type: [historySchema], default: [] },
    voidedAt: { type: Date },
  },
  { timestamps: true }
);

passportSchema.index({ bill: 1, itemId: 1, unitIndex: 1 }, { unique: true });
passportSchema.index({ plantName: 1 });

export default mongoose.model('Passport', passportSchema);
