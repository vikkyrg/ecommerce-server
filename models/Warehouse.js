import mongoose from 'mongoose';

const warehouseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    serviceableRadiusKm: { type: Number, default: 2500 },
    processingTimeMins: { type: Number, default: 15 },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const Warehouse =
  mongoose.models.Warehouse || mongoose.model('Warehouse', warehouseSchema);

export default Warehouse;
