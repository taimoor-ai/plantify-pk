import mongoose from 'mongoose';

export const REVIEW_STATUSES = ['published', 'hidden'];

// A customer's rating/review, written through the QR page of their bill.
//  - passport set  : review of one plant of the bill
//  - passport null : overall review of the purchase / nursery
// One review per (bill, passport); submitting again edits it.
const reviewSchema = new mongoose.Schema(
  {
    bill: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true, index: true },
    passport: { type: mongoose.Schema.Types.ObjectId, ref: 'Passport', default: null },
    passportCode: { type: String },
    plant: { type: mongoose.Schema.Types.ObjectId, ref: 'Plant', index: true }, // catalog plant, for per-plant averages
    plantName: { type: String, trim: true },

    rating: { type: Number, required: true, min: 1, max: 5, validate: { validator: Number.isInteger, message: 'rating must be a whole number' } },
    comment: { type: String, trim: true, maxlength: 1000 },
    // Chosen by the customer; never taken from the customer record, so nothing private leaks
    displayName: { type: String, trim: true, maxlength: 60 },

    status: { type: String, enum: REVIEW_STATUSES, default: 'published', index: true },
    reply: {
      text: { type: String, trim: true, maxlength: 1000 },
      at: { type: Date },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
  },
  { timestamps: true }
);

reviewSchema.index({ bill: 1, passport: 1 }, { unique: true });

export default mongoose.model('Review', reviewSchema);
