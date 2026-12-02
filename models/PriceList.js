import mongoose from 'mongoose';

const priceListItemSchema = new mongoose.Schema(
  {
    productRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    bulkPrice: { type: String, default: '' },
    unit: { type: String, default: '' }
  },
  { _id: false }
);

const priceListSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    categoryGroup: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    location: { type: String, default: 'Bangalore, India' },
    items: [priceListItemSchema],
    lastUpdated: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export default mongoose.model('PriceList', priceListSchema);
