import ServiceablePincode from '../models/ServiceablePincode.js';
import { calculateDeliveryForPincode } from '../services/deliveryService.js';

const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

const DEFAULT_SEED_PINCODES = [
  {
    pincode: '560001',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '560002',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '560035',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '570001',
    city: 'Mysuru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery by Tomorrow',
    deliveryMessage: 'Next-day Karnataka regional delivery.',
    isActive: true
  },
  {
    pincode: '400001',
    city: 'Mumbai',
    state: 'Maharashtra',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 2–3 Days',
    deliveryMessage: 'Standard pan-India courier delivery.',
    isActive: true
  },
  {
    pincode: '110001',
    city: 'New Delhi',
    state: 'Delhi',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 5–7 Days',
    deliveryMessage: 'Standard pan-India courier delivery.',
    isActive: true
  }
];

const ensureDefaultPincodes = async () => {
  if (ServiceablePincode.db?.readyState !== 1) return;
  const count = await ServiceablePincode.countDocuments();
  if (count === 0) {
    await ServiceablePincode.insertMany(DEFAULT_SEED_PINCODES);
  }
};

// @desc    Check pincode serviceability
// @route   GET /api/pincodes/check/:pincode
export const checkPincode = async (req, res) => {
  try {
    const pincode = String(req.params.pincode || '').trim();
    if (!INDIAN_PINCODE_REGEX.test(pincode)) {
      return res.status(400).json({
        serviceable: false,
        pincode,
        message: 'Please enter a valid 6-digit Indian pincode.'
      });
    }

    const result = await calculateDeliveryForPincode(pincode);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to check pincode' });
  }
};

// @desc    Get all configured pincodes (Admin)
// @route   GET /api/pincodes
export const getAllPincodes = async (req, res) => {
  try {
    if (ServiceablePincode.db?.readyState !== 1) {
      return res.json(DEFAULT_SEED_PINCODES);
    }
    await ensureDefaultPincodes();
    const list = await ServiceablePincode.find({}).sort({ pincode: 1 }).lean();
    return res.json(list);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Create or update a pincode (Admin)
// @route   POST /api/pincodes
export const upsertPincode = async (req, res) => {
  try {
    const { pincode, city, state, isServiceable = true, estimatedDelivery, deliveryMessage = '', isActive = true } = req.body;
    if (!INDIAN_PINCODE_REGEX.test(String(pincode || '').trim())) {
      return res.status(400).json({ message: 'Valid 6-digit Indian pincode is required' });
    }
    if (!city || !state || !estimatedDelivery) {
      return res.status(400).json({ message: 'City, state, and estimated delivery are required' });
    }
    const saved = await ServiceablePincode.findOneAndUpdate(
      { pincode: String(pincode).trim() },
      {
        pincode: String(pincode).trim(),
        city: String(city).trim(),
        state: String(state).trim(),
        isServiceable: Boolean(isServiceable),
        estimatedDelivery: String(estimatedDelivery).trim(),
        deliveryMessage: String(deliveryMessage || '').trim(),
        isActive: Boolean(isActive)
      },
      { upsert: true, new: true }
    );
    return res.json(saved);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Delete a pincode (Admin)
// @route   DELETE /api/pincodes/:id
export const deletePincode = async (req, res) => {
  try {
    await ServiceablePincode.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Pincode removed' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
