import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import XLSX from 'xlsx';
import connectDB from '../config/db.js';
import Product from '../models/Product.js';
import { parseProductPricing } from '../utils/productPricing.js';
import { parseStockQuantity } from '../utils/productStock.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const csvPath = process.argv[2] || path.resolve(
  'C:/Users/rvikk/.gemini/antigravity/brain/3df21611-bb7d-4ed1-bb0e-6b4647802bce/scratch/suggested_price_stock.csv'
);

const GENERIC_BRANDS = new Set([
  'akemi / tenax / mixed',
  'as listed in catalogue',
  'unspecified brand',
  'unspecified',
  'other brands',
  ''
]);

const normalizeText = value =>
  String(value || '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const stripParenthetical = value =>
  normalizeText(value)
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const isGenericBrand = brand => GENERIC_BRANDS.has(normalizeText(brand));

const findMatchingProduct = (row, products) => {
  const rowName = normalizeText(row['Product / Variant']);
  const rowNameClean = stripParenthetical(row['Product / Variant']);
  const rowBrand = normalizeText(row.Brand);
  const genericBrand = isGenericBrand(row.Brand);

  // 1. Exact name + exact brand (when brand is specific)
  if (!genericBrand) {
    const exactBoth = products.filter(
      p => normalizeText(p.name) === rowName && normalizeText(p.brand) === rowBrand
    );
    if (exactBoth.length === 1) return { product: exactBoth[0] };

    // Try brand + name contains or name without parenthetical
    const brandMatches = products.filter(p => normalizeText(p.brand) === rowBrand);
    const cleanMatches = brandMatches.filter(
      p => stripParenthetical(p.name) === rowNameClean
    );
    if (cleanMatches.length === 1) return { product: cleanMatches[0] };

    // Try combined "Brand Name" in product.name (e.g. "Dongcheng 02-110 Cutter")
    const combinedName = `${rowBrand} ${rowName}`;
    const combinedMatches = products.filter(
      p => normalizeText(p.name) === combinedName
    );
    if (combinedMatches.length === 1) return { product: combinedMatches[0] };

    return {
      product: null,
      reason: exactBoth.length > 1 ? 'Multiple exact matches' : 'No confident brand+name match'
    };
  }

  // 2. Generic brand: match by exact normalized name
  const exactName = products.filter(p => normalizeText(p.name) === rowName);
  if (exactName.length === 1) return { product: exactName[0] };

  const cleanName = products.filter(p => stripParenthetical(p.name) === rowNameClean);
  if (cleanName.length === 1) return { product: cleanName[0] };

  return {
    product: null,
    reason: exactName.length > 1 ? `Ambiguous (${exactName.length} products share name)` : 'Not found in MongoDB'
  };
};

const main = async () => {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const csvText = fs.readFileSync(csvPath, 'utf8');
  const workbook = XLSX.read(csvText, { type: 'string' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  const connected = await connectDB();
  if (!connected) {
    throw new Error('Could not connect to MongoDB');
  }

  const allProducts = await Product.find({}).lean();
  console.log(`Loaded ${allProducts.length} existing products from MongoDB.`);
  console.log(`Loaded ${rows.length} reference rows from CSV.`);

  const matched = [];
  const unmatched = [];
  const missingData = [];
  let updatedCount = 0;

  for (const row of rows) {
    const { product, reason } = findMatchingProduct(row, allProducts);
    if (!product) {
      unmatched.push({
        category: row.Category,
        brand: row.Brand,
        name: row['Product / Variant'],
        reason
      });
      continue;
    }

    const regRaw = row['Suggested Regular Price (₹)'];
    const discRaw = row['Suggested Discount Price (₹)'];
    const stockRaw = row['Suggested Stock Qty'];

    const regNum = Number(regRaw);
    const stockNum = Number(stockRaw);
    if (
      regRaw === '' ||
      regRaw === null ||
      !Number.isFinite(regNum) ||
      stockRaw === '' ||
      stockRaw === null ||
      !Number.isFinite(stockNum)
    ) {
      missingData.push({
        id: String(product._id),
        name: product.name,
        regRaw,
        stockRaw
      });
      continue;
    }

    const pricing = parseProductPricing(
      regNum,
      discRaw === '' || discRaw === null || !Number.isFinite(Number(discRaw))
        ? null
        : Number(discRaw)
    );
    const stock = parseStockQuantity(stockNum);
    const discountPercentage = pricing.discountPercentage ?? null;
    const mrp = pricing.discountPrice === null ? null : pricing.originalPrice;

    const updated = await Product.findByIdAndUpdate(
      product._id,
      {
        $set: {
          ...pricing,
          discountPercentage,
          mrp,
          discount: discountPercentage ?? 0,
          stock,
          inStock: stock > 0
        }
      },
      { new: true, runValidators: true }
    ).lean();

    if (updated) {
      updatedCount += 1;
      matched.push({
        id: String(updated._id),
        name: updated.name,
        brand: updated.brand,
        price: updated.price,
        originalPrice: updated.originalPrice,
        discountPrice: updated.discountPrice,
        discountPercentage: updated.discountPercentage,
        stock: updated.stock
      });
    }
  }

  console.log('\n=== IMPORT SUMMARY ===');
  console.log(`Total reference rows: ${rows.length}`);
  console.log(`Total matched products: ${matched.length}`);
  console.log(`Total successfully updated in MongoDB: ${updatedCount}`);
  console.log(`Total unmatched rows: ${unmatched.length}`);
  console.log(`Total missing price/stock: ${missingData.length}`);

  if (unmatched.length > 0) {
    console.log('\n--- Unmatched Rows (first 25) ---');
    console.table(unmatched.slice(0, 25));
  }

  if (matched.length > 0) {
    console.log('\n--- Sample Verified MongoDB Updates (first 10) ---');
    console.table(matched.slice(0, 10));
  }

  await mongoose.disconnect();
};

main().catch(async err => {
  console.error('Import failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
