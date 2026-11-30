import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

console.log('Testing connection to:', process.env.MONGODB_URI?.split('@')[1]);

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  console.log('MongoDB connection success!');
  const count = await mongoose.connection.db.collection('products').countDocuments();
  console.log('Product count in DB:', count);
  await mongoose.disconnect();
} catch (err) {
  console.error('Connection failed:', err.message);
}
