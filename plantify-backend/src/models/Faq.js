import mongoose from 'mongoose';

export const FAQ_CATEGORIES = ['ordering', 'delivery', 'payment', 'plant_care', 'returns', 'account', 'other'];

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, required: true, trim: true, maxlength: 3000 },
    urduQuestion: { type: String, trim: true, maxlength: 300 },
    urduAnswer: { type: String, trim: true, maxlength: 3000 },
    category: { type: String, enum: FAQ_CATEGORIES, default: 'other', index: true },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export default mongoose.model('Faq', faqSchema);
