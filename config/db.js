import mongoose from 'mongoose';
import Product from '../models/Product.js';

let productListIndexReady = false;

export const isProductListIndexReady = () => productListIndexReady;

const connectDB = async () => {
  productListIndexReady = false;
  let conn;
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ns_stone_chemicals';
    mongoose.set('autoIndex', process.env.NODE_ENV !== 'production');
    conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,  // 10 s — Atlas needs more time than 2 s
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
      retryWrites: true,
    });
  } catch (error) {
    console.error(`[DB] MongoDB connection failed: ${error.message}`);
    console.warn('[DB] Running in local JSON fallback mode.');
    return false;
  }

  console.log(`[DB] MongoDB Connected: ${conn.connection.host} (db: ${conn.connection.name})`);
  await Product.collection.createIndex({ createdAt: -1 });
  productListIndexReady = true;
  console.log('[DB] Product list sorting index is ready.');

  // Log state changes so crashes/reconnects are visible in logs
  mongoose.connection.on('disconnected', () =>
    console.warn('[DB] MongoDB disconnected. Waiting for reconnect...')
  );
  mongoose.connection.on('reconnected', () =>
    console.log('[DB] MongoDB reconnected.')
  );
  mongoose.connection.on('error', err =>
    console.error('[DB] MongoDB connection error:', err.message)
  );

  return true;
};

export default connectDB;
