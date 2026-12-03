import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import Brand from '../models/Brand.js';
import Category from '../models/Category.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const MAPPING = [
  {
    categoryName: 'Marble and Granite Polishing Materials',
    brands: [
      'AKEMI',
      'TENAX',
      'SURIE POLEX',
      'ARALDITE',
      'JOLLY',
      'WILBER (ADESIVA)',
      'ENDURA',
      'VITO',
      '3M',
      'Sand X Papers'
    ]
  },
  {
    categoryName: 'Tile Adhesives and Epoxy Grouts',
    brands: [
      'MYK LATICRETE',
      'KERAKOLL',
      'MAPIE',
      'ROFF'
    ]
  },
  {
    categoryName: 'Marble and Granite Cutting Accessories',
    brands: [
      'RAINBOW',
      'COBRA',
      'OXI',
      'BANDARI',
      'BGM',
      'COVINA'
    ]
  },
  {
    categoryName: 'Machines',
    brands: [
      'DONGCHENG',
      'ACCURATE',
      'MAKITA'
    ]
  }
];

const normalize = str => String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const findCategory = (categories, targetName) => {
  const normTarget = normalize(targetName);
  return categories.find(c =>
    normalize(c.name) === normTarget ||
    normalize(c.slug) === normTarget
  ) || null;
};

const findBrand = (brands, targetName) => {
  const normTarget = normalize(targetName);
  // Exact normalized match first
  let match = brands.find(b =>
    normalize(b.name) === normTarget ||
    normalize(b.slug) === normTarget
  );
  if (match) return { brand: match, matchType: 'exact' };

  // Handle known variations like "WILBER (ADESIVA)" vs "WILBER" or "ADESIVA"
  const tokens = normTarget.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    match = brands.find(b => {
      const bn = normalize(b.name);
      return tokens.some(t => t.length >= 4 && bn === t);
    });
    if (match) return { brand: match, matchType: 'partial-token' };
  }

  return { brand: null, matchType: 'none' };
};

const run = async () => {
  await connectDB();
  const categories = await Category.find({});
  const brands = await Brand.find({});

  console.log(`\nFound ${categories.length} categories and ${brands.length} brands in MongoDB.\n`);

  const report = {
    updated: [],
    alreadyAssigned: [],
    notFoundBrands: [],
    notFoundCategories: [],
    manualConfirmation: []
  };

  for (const entry of MAPPING) {
    const category = findCategory(categories, entry.categoryName);
    if (!category) {
      report.notFoundCategories.push(entry.categoryName);
      console.log(`[MISSING CATEGORY] ${entry.categoryName}`);
      continue;
    }

    console.log(`=== Category: ${category.name} (${category._id}) ===`);

    for (const brandName of entry.brands) {
      const { brand, matchType } = findBrand(brands, brandName);
      if (!brand) {
        report.notFoundBrands.push({ category: category.name, brand: brandName });
        console.log(`  [NOT FOUND] ${brandName}`);
        continue;
      }

      if (matchType !== 'exact') {
        report.manualConfirmation.push({
          expected: brandName,
          matched: brand.name,
          category: category.name
        });
      }

      const existingIds = (brand.categories || []).map(id => String(id));
      if (existingIds.includes(String(category._id))) {
        report.alreadyAssigned.push({ category: category.name, brand: brand.name });
        console.log(`  [OK - ALREADY ASSIGNED] ${brand.name}`);
      } else {
        brand.categories = [...(brand.categories || []), category._id];
        await brand.save();
        report.updated.push({ category: category.name, brand: brand.name, brandId: String(brand._id) });
        console.log(`  [UPDATED] ${brand.name} -> ${category.name}`);
      }
    }
  }

  console.log('\n--- SUMMARY ---');
  console.log(`Updated: ${report.updated.length}`);
  console.log(`Already Assigned: ${report.alreadyAssigned.length}`);
  console.log(`Not Found Brands: ${report.notFoundBrands.length}`);
  console.log(`Not Found Categories: ${report.notFoundCategories.length}`);
  console.log(`Manual Confirmation Needed: ${report.manualConfirmation.length}`);
  if (report.notFoundBrands.length > 0) {
    console.log('Missing Brands:', JSON.stringify(report.notFoundBrands, null, 2));
  }
  if (report.manualConfirmation.length > 0) {
    console.log('Manual Confirmation:', JSON.stringify(report.manualConfirmation, null, 2));
  }

  await mongoose.disconnect();
};

run().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
