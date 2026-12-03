import mongoose from 'mongoose';

const brandImageSchema = new mongoose.Schema(
  {
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, unique: true },
    brandName: { type: String, required: true, trim: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true }
  },
  { timestamps: true }
);

const BrandImage = mongoose.models.BrandImage || mongoose.model('BrandImage', brandImageSchema);
export default BrandImage;
