import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Brand from '../models/Brand.js';
import Product from '../models/Product.js';

dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

const slugify = str =>
  String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function run() {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ns_stone_chemicals';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');

  // 1. Backup existing catalog
  const backupDir = path.resolve(process.cwd(), 'server/backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const [oldCategories, oldBrands, oldProducts] = await Promise.all([
    Category.find({}).lean(),
    Brand.find({}).lean(),
    Product.find({}).lean()
  ]);
  const backupPath = path.join(backupDir, `catalog-backup-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({ categories: oldCategories, brands: oldBrands, products: oldProducts }, null, 2));
  console.log(`Backed up ${oldCategories.length} categories, ${oldBrands.length} brands, ${oldProducts.length} products to ${backupPath}`);

  // 2. Identify preserved brands & products (ARALDITE & ROFF)
  const aralditeBrand = await Brand.findOne({ name: /^araldite$/i });
  const roffBrand = await Brand.findOne({ name: /^roff$/i });
  const preservedBrandIds = [aralditeBrand?._id, roffBrand?._id].filter(Boolean);

  const preservedProducts = await Product.find({
    $or: [
      { brand: /^araldite$/i },
      { brand: /^roff$/i },
      ...(preservedBrandIds.length > 0 ? [{ brandRef: { $in: preservedBrandIds } }] : [])
    ]
  });
  const preservedProductIds = preservedProducts.map(p => p._id);

  // 3. Remove obsolete categories, brands, products
  await Product.deleteMany({ _id: { $nin: preservedProductIds } });
  await Brand.deleteMany({ _id: { $nin: preservedBrandIds } });
  await Category.deleteMany({});
  console.log(`Preserved ${preservedBrandIds.length} brands and ${preservedProductIds.length} products (ARALDITE & ROFF). Cleaned up obsolete records.`);

  // 4. Create 6 Main Categories
  const categoryDefs = [
    { name: 'Marble and Granite Polishing Materials', slug: 'marble-and-granite-polishing-materials', displayOrder: 1, subcategories: [] },
    { name: 'Tile Adhesives and Epoxy Grouts', slug: 'tile-adhesives-and-epoxy-grouts', displayOrder: 2, subcategories: [] },
    { name: 'Marble and Granite Cutting Accessories', slug: 'marble-and-granite-cutting-accessories', displayOrder: 3, subcategories: ['Blades', 'Diamond Core Bits'] },
    { name: 'Machines', slug: 'machines', displayOrder: 4, subcategories: [] },
    { name: 'Floor Covering Materials', slug: 'floor-covering-materials', displayOrder: 5, subcategories: [] },
    { name: 'Other Items', slug: 'other-items', displayOrder: 6, subcategories: [] }
  ];

  const catMap = {};
  for (const def of categoryDefs) {
    const cat = await Category.create({
      name: def.name,
      slug: def.slug,
      displayOrder: def.displayOrder,
      subcategories: def.subcategories,
      isActive: true
    });
    catMap[def.name] = cat;
  }

  // Helper to create or reuse brand
  const ensureBrand = async (name, categoryObj) => {
    const existing = await Brand.findOne({ name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (existing) {
      existing.category = categoryObj.slug;
      existing.categoryRef = categoryObj._id;
      existing.isActive = true;
      await existing.save();
      return existing;
    }
    return Brand.create({
      name,
      slug: slugify(name),
      category: categoryObj.slug,
      categoryRef: categoryObj._id,
      isActive: true
    });
  };

  // Helper to create product safely (no fake prices/stock/images)
  const ensureProduct = async ({ name, categoryObj, brandObj = null, subcategory = '', attributes = [], variants = [] }) => {
    const baseSlug = slugify(`${brandObj ? brandObj.name + '-' : ''}${name}`);
    const existing = await Product.findOne({ slug: baseSlug });
    if (existing) return existing;

    return Product.create({
      name,
      slug: baseSlug,
      category: categoryObj.slug,
      categoryRef: categoryObj._id,
      subcategory,
      brand: brandObj ? brandObj.name : '',
      brandRef: brandObj ? brandObj._id : undefined,
      price: null,
      originalPrice: null,
      stock: 0,
      attributes,
      variants,
      isActive: true
    });
  };

  // Link preserved ARALDITE & ROFF products to their new categories
  const cat1 = catMap['Marble and Granite Polishing Materials'];
  const cat2 = catMap['Tile Adhesives and Epoxy Grouts'];
  const cat3 = catMap['Marble and Granite Cutting Accessories'];
  const cat4 = catMap['Machines'];
  const cat5 = catMap['Floor Covering Materials'];
  const cat6 = catMap['Other Items'];

  const araldite = await ensureBrand('ARALDITE', cat1);
  const roff = await ensureBrand('ROFF', cat2);

  await Product.updateMany(
    { $or: [{ brand: /^araldite$/i }, { brandRef: araldite._id }] },
    { $set: { category: cat1.slug, categoryRef: cat1._id, brand: araldite.name, brandRef: araldite._id } }
  );
  await Product.updateMany(
    { $or: [{ brand: /^roff$/i }, { brandRef: roff._id }] },
    { $set: { category: cat2.slug, categoryRef: cat2._id, brand: roff.name, brandRef: roff._id } }
  );

  // CATEGORY 1: Marble and Granite Polishing Materials
  await ensureBrand('AKEMI', cat1);
  const cat1Brands = {
    TENAX: ['AGER', 'CERAFLUIDA', 'SOLID PAGL', 'LIQUID PAGLE', 'SOLID WHITE', 'LIQUID WHITE', 'SOLID TRANSPARENT', 'THASSOS', 'PROSEAL', 'DURASTONE 200', 'DURASTONE 800', 'STONEFILL UNIVERSAL', 'STONE FILL XTRA CLEAR', 'MARVEL SHINE PRO'],
    HYDREX: ['ELIOX 2.25 KG'],
    'SURIE POLEX': ['HIGH GLOSS MARBLE DENSIFIER', 'MARBLE STAR', 'DIAMOND ABRASIVES PAD', '7U2 XD PADS', '5U1XD PADS', '1080 EPOXY 2+1', 'TRANSPARENT RESIN', 'DCRPD MIRREX', 'GRANITE TILE CLEANER', 'GRANITE TILE CLEANER ECO', 'RUST REMOVER', 'TAP AND TILE CLEANER', 'POLISHING STONES Frank furt', 'POLISHING STONE CRB', 'WIPER 16"', 'MINI WIPER'],
    JOLLY: ['TIXO STRAW', 'SOLID TRANSPARENT', 'TIXO GLASS', 'LIQUID STRAW', 'BRILLO', 'GRANILUX'],
    'WILBER (ADESIVA)': ['SOLID CREAM', 'LIQUID CREAM', 'SOLID WHITE', 'LIQUID WHITE', 'SOLID TRANSPARENT', 'SOLID CRYSTAL', 'WS SHINER'],
    ENDURA: ['HEAVY DUTY SEALER'],
    VITO: ['SOLID CREAM', 'LIQUID CREAM', 'SOLID WHITE', 'LIQUID WHITE', 'SOLID CRYSTAL', 'SOLID TRANSPARENT', 'WONDER', 'MARBLE POLISHING POWDER GLOSSO PRO', 'VITO5XTAR POWDER'],
    '3M': ['17" BUFFING PADS'],
    'Sand X Papers': ['WATER PAPERS']
  };
  for (const [bName, pNames] of Object.entries(cat1Brands)) {
    const bObj = await ensureBrand(bName, cat1);
    for (const pName of pNames) await ensureProduct({ name: pName, categoryObj: cat1, brandObj: bObj });
  }
  for (const pName of ['Z XTRA PLUS', 'MPZ', 'SILICON BRUSHES', 'CLEANING BRUSHES NYLON', 'WIRE BRUSHES', 'MUDGUARD', 'MARBLE CLEANER', 'FLOOR CLEANER', 'KLINDEX KP85', 'TECHNIQUE POWDER', 'HI GLOSS POWDER']) {
    await ensureProduct({ name: pName, categoryObj: cat1 });
  }

  // CATEGORY 2: Tile Adhesives and Epoxy Grouts
  const cat2Brands = {
    'MYK LATICRETE': ['305 ADHESIVE GREY 30 KG', '307'],
    KERAKOL: ['SUPER FLEX 4KG', 'H40 GEL 20 KG', 'FUGASHOCK 1LTR'],
    MAPIE: ['KERALSTIC T IN 5KG', 'KERASET', 'KERABOND PLUS']
  };
  for (const [bName, pNames] of Object.entries(cat2Brands)) {
    const bObj = await ensureBrand(bName, cat2);
    for (const pName of pNames) await ensureProduct({ name: pName, categoryObj: cat2, brandObj: bObj });
  }
  // Check HOME RUN under ROFF
  const homeRunExists = await Product.findOne({ name: /^home\s*run$/i, brandRef: roff._id });
  if (!homeRunExists) {
    await ensureProduct({ name: 'HOME RUN', categoryObj: cat2, brandObj: roff });
  }
  for (const pName of ['BIO FLEX 20 KG WHITE', 'FUGALITE EPOXY GROUT 4KG', 'ADESILEX P9', 'EASY S1', 'KERAFLEC MAXI S1', 'TILE SPACERS', 'CLIPS', 'WEDGES', 'SPINNERS', 'JACK']) {
    await ensureProduct({ name: pName, categoryObj: cat2 });
  }

  // CATEGORY 3: Marble and Granite Cutting Accessories
  const cat3BladesBrands = {
    RAINBOW: ['110G+', 'THIN CERAMIC', '5" H+'],
    COBRA: ['CUTTING', 'CERAMIC CUTTING', 'FLAT TYPE'],
    OXI: ['CUTTING', 'CERAMIC CUTTING', 'FLAT TYPE'],
    BANDARI: ['CD BLADE', 'GLASS CUTTING BLADE'],
    BGM: ['GRANITE CUTTING'],
    COVINA: ['GRANITE CUTTING']
  };
  for (const [bName, pNames] of Object.entries(cat3BladesBrands)) {
    const bObj = await ensureBrand(bName, cat3);
    for (const pName of pNames) await ensureProduct({ name: pName, categoryObj: cat3, brandObj: bObj, subcategory: 'Blades' });
  }
  for (const pName of ['DESIGN BLADES MARBLE - C TYPE', 'DESIGN BLADES MARBLE - U TYPE', 'DESIGN BLADES MARBLE - V TYPE', 'DESIGN BLADES MARBLE - FULL ROUND', 'DESIGN BLADES MARBLE - HALF ROUND']) {
    await ensureProduct({ name: pName, categoryObj: cat3, subcategory: 'Blades' });
  }
  const coreBitSizes = ['6MM', '8MM', '10MM', '1/2"', '16MM', '1"', '1.1/4"', '1.1/2"', '45MM', '2"', '2.1/4"', '2.1/2"', '3"'];
  await ensureProduct({
    name: 'DIAMOND CORE BITS FOR MARBLE, GRANITE AND TILES',
    categoryObj: cat3,
    subcategory: 'Diamond Core Bits',
    attributes: [{ name: 'Size', displayOrder: 0, options: coreBitSizes.map(s => ({ label: s })) }],
    variants: coreBitSizes.map((s, idx) => ({
      name: s,
      attributes: [{ name: 'Size', value: s }],
      size: s,
      price: null,
      originalPrice: null,
      stock: 0,
      sku: `DCB-${idx + 1}`,
      isActive: true
    }))
  });

  // CATEGORY 4: Machines
  const cat4Brands = {
    DONGCHENG: ['02-110 CUTTER', '03-110 CUTTER', '04-100 GRINDER', '03-125 CUTTER', 'DQU160', '6MM DRILL', '10MM DRILL'],
    ACCURATE: ['AC4', 'AC5SB', 'AD10', 'AD10 POLISHER', 'AB400 BLOWER', 'HEAT GUN'],
    MAKITA: ['MT410']
  };
  for (const [bName, pNames] of Object.entries(cat4Brands)) {
    const bObj = await ensureBrand(bName, cat4);
    for (const pName of pNames) await ensureProduct({ name: pName, categoryObj: cat4, brandObj: bObj });
  }
  for (const pName of ['0810 MACHINE', 'TILE VIBRATOR', 'HIKOKI PD100M GRINDER']) {
    await ensureProduct({ name: pName, categoryObj: cat4 });
  }

  // CATEGORY 5: Floor Covering Materials
  const buildSizedProduct = async (name, attrName, values) => {
    await ensureProduct({
      name,
      categoryObj: cat5,
      attributes: [{ name: attrName, displayOrder: 0, options: values.map(v => ({ label: v })) }],
      variants: values.map((v, idx) => ({
        name: v,
        attributes: [{ name: attrName, value: v }],
        price: null,
        originalPrice: null,
        stock: 0,
        sku: `${slugify(name).toUpperCase().slice(0, 6)}-${idx + 1}`,
        isActive: true
      }))
    });
  };
  await ensureProduct({ name: 'PVC FLOORING', categoryObj: cat5 });
  await buildSizedProduct('PP CORRUGATED SHEETS', 'Thickness', ['2MM', '3MM', '4MM', '5MM']);
  await buildSizedProduct('FOAM ROLL', 'Thickness', ['2MM', '3MM']);
  await ensureProduct({ name: '2 FEET GUM TAPE WILLIAM', categoryObj: cat5 });
  await buildSizedProduct('MASKING TAPES', 'Size', ['1"', '2"']);
  await buildSizedProduct('CELLO TAPE 2"', 'Colour', ['BROWN', 'WHITE']);
  await buildSizedProduct('DOUBLE TAPES', 'Size', ['1"', '2"']);
  await buildSizedProduct('FOAM TAPE', 'Size', ['1"', '2"']);

  // CATEGORY 6: Other Items
  for (const pName of ['FEVIKWIK 203', 'MY T LOOK 743', 'METAL PASTE', 'STAIN REMOVER', 'SUCTION CUP POWER GRIP 2 HEAD', 'SUCTION CUP POWER GRIP 3 HEAD', 'MIXER RODS', 'VELCRO ADAPTERS', 'MANSION WAX']) {
    await ensureProduct({ name: pName, categoryObj: cat6 });
  }

  const [finalCats, finalBrands, finalProds] = await Promise.all([
    Category.countDocuments(),
    Brand.countDocuments(),
    Product.countDocuments()
  ]);
  console.log(`Migration complete! Categories: ${finalCats}, Brands: ${finalBrands}, Products: ${finalProds}`);
  await mongoose.disconnect();
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
