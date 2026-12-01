import mongoose from 'mongoose';

const serviceablePincodeSchema = new mongoose.Schema(
  {
    pincode: { type: String, required: true, unique: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    isServiceable: { type: Boolean, default: true },
    estimatedDelivery: { type: String, required: true, trim: true },
    deliveryMessage: { type: String, default: '' },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

const ServiceablePincode =
  mongoose.models.ServiceablePincode ||
  mongoose.model('ServiceablePincode', serviceablePincodeSchema);

export default ServiceablePincode;
