import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import Product from '../models/Product.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const randomStock = (min = 10, max = 50) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const run = async () => {
  await connectDB();
  const products = await Product.find({}, '_id name stock');
  console.log(`Found ${products.length} products.`);

  const ops = products.map(p => ({
    updateOne: {
      filter: { _id: p._id },
      update: { $set: { stock: randomStock(10, 50) } }
    }
  }));

  if (ops.length > 0) {
    const result = await Product.bulkWrite(ops);
    console.log(`Updated stock (10-50) for ${result.modifiedCount} products.`);
  }

  await mongoose.disconnect();
};

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
