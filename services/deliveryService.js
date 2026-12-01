import Warehouse from '../models/Warehouse.js';
import ServiceablePincode from '../models/ServiceablePincode.js';

const DEFAULT_WAREHOUSE = {
  name: 'Bengaluru Central Hub',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
  latitude: 12.9716,
  longitude: 77.5946,
  serviceableRadiusKm: 2500,
  processingTimeMins: 15,
  isActive: true
};

const DELIVERY_RULES = [
  { maxKm: 5, label: 'Delivery in 30–60 mins' },
  { maxKm: 10, label: 'Delivery in 60–90 mins' },
  { maxKm: 20, label: 'Delivery in 2–3 hours' },
  { maxKm: 40, label: 'Same day / Next day' },
  { maxKm: 100, label: 'Delivery in 1–2 days' },
  { maxKm: Infinity, label: 'Delivery in 2–5 days' }
];

const geocodeCache = new Map();

export const calculateRoadDistanceKm = (lat1, lon1, lat2, lon2) => {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  // Apply 1.25x road-factor for realistic road distance
  return Math.round(straightKm * 1.25 * 10) / 10;
};

export const getEstimatedDeliveryForDistance = distanceKm => {
  const rule = DELIVERY_RULES.find(r => distanceKm <= r.maxKm);
  return rule ? rule.label : 'Delivery in 2–5 days';
};

export const geocodeIndianPincode = async pincode => {
  if (geocodeCache.has(pincode)) {
    return geocodeCache.get(pincode);
  }

  let city = '';
  let state = '';
  let latitude = null;
  let longitude = null;

  // 1. Fetch City/State from India Post API
  try {
    const postRes = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal: AbortSignal.timeout(4000)
    });
    if (postRes.ok) {
      const postData = await postRes.json();
      const postOffice = postData?.[0]?.PostOffice?.[0];
      if (postOffice) {
        city = postOffice.District || postOffice.Block || '';
        state = postOffice.State || '';
      }
    }
  } catch (e) {}

  // 2. Fetch coordinates from OpenStreetMap Nominatim
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(pincode)}&country=India&format=json&limit=1`,
      {
        headers: { 'User-Agent': 'NSStoneChemicals/1.0' },
        signal: AbortSignal.timeout(4000)
      }
    );
    if (nomRes.ok) {
      const nomData = await nomRes.json();
      if (Array.isArray(nomData) && nomData[0]) {
        latitude = Number(nomData[0].lat);
        longitude = Number(nomData[0].lon);
      }
    }
  } catch (e) {}

  const result = {
    pincode,
    city: city || (pincode.startsWith('560') ? 'Bengaluru' : ''),
    state: state || (pincode.startsWith('560') ? 'Karnataka' : ''),
    latitude: Number.isFinite(latitude) ? latitude : (pincode.startsWith('560') ? 12.9716 : null),
    longitude: Number.isFinite(longitude) ? longitude : (pincode.startsWith('560') ? 77.5946 : null)
  };

  if (result.latitude !== null && result.longitude !== null) {
    geocodeCache.set(pincode, result);
  }
  return result;
};

export const ensureDefaultWarehouse = async () => {
  if (Warehouse.db?.readyState !== 1) return [DEFAULT_WAREHOUSE];
  const count = await Warehouse.countDocuments();
  if (count === 0) {
    await Warehouse.create(DEFAULT_WAREHOUSE);
  }
  return Warehouse.find({ isActive: true }).lean();
};

export const calculateDeliveryForPincode = async pincode => {
  // Check explicit ServiceablePincode override in DB first
  let dbPincode = null;
  if (ServiceablePincode.db?.readyState === 1) {
    dbPincode = await ServiceablePincode.findOne({ pincode, isActive: true }).lean();
    if (dbPincode && !dbPincode.isServiceable) {
      return {
        serviceable: false,
        pincode,
        city: dbPincode.city || '',
        state: dbPincode.state || '',
        distanceKm: null,
        estimatedDelivery: '',
        message: 'Currently unavailable at your location.'
      };
    }
  }

  const geo = await geocodeIndianPincode(pincode);
  const city = dbPincode?.city || geo.city;
  const state = dbPincode?.state || geo.state;

  if (!city && geo.latitude === null) {
    return {
      serviceable: false,
      pincode,
      city: '',
      state: '',
      distanceKm: null,
      estimatedDelivery: '',
      message: 'Currently unavailable at your location.'
    };
  }

  const warehouses = await ensureDefaultWarehouse();
  if (!warehouses || warehouses.length === 0) {
    return {
      serviceable: false,
      pincode,
      city,
      state,
      distanceKm: null,
      estimatedDelivery: '',
      message: 'Currently unavailable at your location.'
    };
  }

  let nearest = null;
  let minDistance = Infinity;

  if (geo.latitude !== null && geo.longitude !== null) {
    for (const wh of warehouses) {
      const dist = calculateRoadDistanceKm(wh.latitude, wh.longitude, geo.latitude, geo.longitude);
      if (dist <= (wh.serviceableRadiusKm || 2500) && dist < minDistance) {
        minDistance = dist;
        nearest = wh;
      }
    }
  } else {
    nearest = warehouses[0];
    minDistance = pincode.startsWith('560') ? 4.5 : 150;
  }

  if (!nearest) {
    return {
      serviceable: false,
      pincode,
      city,
      state,
      distanceKm: null,
      estimatedDelivery: '',
      message: 'Currently unavailable at your location.'
    };
  }

  const estimatedDelivery = dbPincode?.estimatedDelivery || getEstimatedDeliveryForDistance(minDistance);
  return {
    serviceable: true,
    pincode,
    city: city || nearest.city,
    state: state || nearest.state,
    distanceKm: minDistance,
    warehouseName: nearest.name,
    estimatedDelivery,
    deliveryMessage: dbPincode?.deliveryMessage || `Dispatched from ${nearest.name} (~${minDistance} km)`
  };
};
