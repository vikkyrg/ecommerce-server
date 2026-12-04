import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import readline from 'readline';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import XLSX from 'xlsx';
import Product from '../models/Product.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const args = process.argv.slice(2);
const isApply = args.includes('--apply');
const isDryRun = !isApply || args.includes('--dry-run');
const skipConfirm = args.includes('--yes');

const DEFAULT_SHIPPING_RETURNS = {
  shipping: 'Orders are verified and dispatched within 24–48 hours from our authorized hub.',
  delivery: 'Pan-India doorstep delivery via tracked surface courier.',
  returns: '7-day return/replacement policy on unopened, intact containers with original manufacturer seal. Damaged or incorrect items must be reported within 48 hours of delivery.',
  warranty: '100% genuine materials sourced from authorized distributors.'
};

const EXCLUDED_BRANDS = /\b(araldite|roff)\b/i;

// Product-specific catalog data (HomeRun-verified & manufacturer-specific)
const CATALOG_DATA = [
  {
    match: /305\s*adhesive|latafix\s*305|laticrete\s*305/i,
    productOverview: 'A single-component polymer-modified tile adhesive designed for fixing ceramic, vitrified and small-format natural stone tiles in interior dry areas.',
    description: 'MYK Laticrete 305 is a polymer-modified cementitious tile adhesive designed for reliable bonding of suitable ceramic, vitrified and small-format natural stone tiles. Its workable consistency supports tile placement and alignment during installation. It is intended for interior dry-area applications.',
    applications: ['Interior floor tiling', 'Interior wall tiling', 'Living rooms and bedrooms', 'Commercial interior spaces', 'Ceramic tile installation', 'Vitrified tile installation', 'Small-format natural stone installation'],
    features: ['Single-component formulation', 'Polymer-modified composition', 'Grey colour', 'Suitable for specified interior applications', 'Convenient powder-to-water mixing', '20-minute open time (HomeRun)', '30 kg packaging'],
    specs: [
      { name: 'Product Type', value: 'Polymer-modified cementitious tile adhesive' },
      { name: 'Colour', value: 'Grey' },
      { name: 'Packaging', value: '30 kg bag' },
      { name: 'Open Time', value: '20 minutes' },
      { name: 'Suitable Materials', value: 'Ceramic, vitrified and small-format natural stone' },
      { name: 'Application', value: 'Interior dry areas' },
      { name: 'Coverage', value: 'Approx. 8–12 m² per bag (varies by substrate)' }
    ],
    variants: [{ name: 'Grey – 30 kg' }]
  },
  {
    match: /307\s*ceramic|laticrete\s*307/i,
    productOverview: 'Cementitious ceramic tile adhesive for suitable floor and wall tile installations.',
    description: '307 Ceramic Tile Adhesive is a polymer-based cementitious powder adhesive formulated for fixing small and medium-format ceramic and vitrified tiles and small-format natural stones on interior floors and walls.',
    applications: ['Ceramic tile fixing', 'Interior floor applications', 'Wall applications per product grade', 'Residential and commercial tile installations'],
    features: ['Powder adhesive format', 'Available in Grey and White', '20 kg packaging', 'Reliable tile installation'],
    specs: [
      { name: 'Product', value: '307 Ceramic Tile Adhesive' },
      { name: 'Grey Packaging', value: '20 kg' },
      { name: 'White Packaging', value: '20 kg' },
      { name: 'Technical Data', value: 'Admin Review' }
    ],
    variants: [{ name: 'Grey – 20 kg' }, { name: 'White – 20 kg' }]
  },
  {
    match: /sp-?100/i,
    productOverview: 'A multi-component epoxy grout system designed for suitable tile joint filling.',
    description: 'SP-100 is an epoxy-based tile grouting system consisting of resin, hardener and colour powder components. The components work together to form a durable, water-resistant grout finish for ceramic and vitrified tile joints.',
    applications: ['Ceramic tile joints', 'Vitrified tile joints', 'Wall tile grouting', 'Floor tile grouting', 'Residential and commercial tiling', 'Areas requiring water-resistant grout'],
    features: ['Multi-component epoxy system', 'Separate resin and hardener', 'Colour powder selection', 'Water-resistant grout system', 'Colour customisation'],
    specs: [
      { name: 'Product Type', value: 'Epoxy tile grout' },
      { name: 'Components', value: 'Part A (Resin), Part B (Hardener), Part C (Colour Powder)' },
      { name: 'Mixing Ratio', value: 'Admin Review (use manufacturer documented ratio)' }
    ]
  },
  {
    match: /tile\s*spacer/i,
    productOverview: 'Tile spacers help maintain consistent gaps between adjacent tiles during installation.',
    description: 'Tile spacers are precision-molded installation accessories used to maintain uniform grout joint widths between adjacent ceramic and vitrified tiles on floors and walls.',
    applications: ['Floor tile installation', 'Wall tile installation', 'Ceramic tile installation', 'Vitrified tile installation', 'Maintaining uniform grout joints'],
    features: ['Helps maintain consistent spacing', 'Easy placement between tiles', 'Supports accurate alignment', 'Suitable for compatible tile installations'],
    specs: [
      { name: 'Product Type', value: 'Tile spacer' },
      { name: 'Pack Quantity', value: '100 pieces per pack' }
    ]
  },
  {
    match: /levelling\s*clip|leveling\s*clip/i,
    productOverview: 'A tile installation levelling accessory system that helps align neighbouring tiles and reduce lippage during installation.',
    description: 'Tile Levelling Clips with Wedges provide a mechanical clip-and-wedge system that holds adjacent large-format, ceramic, and vitrified tiles flush while the adhesive cures, reducing uneven edges.',
    applications: ['Large-format tile installation', 'Floor tile installation', 'Wall tile installation', 'Ceramic and vitrified tile installation'],
    features: ['Helps maintain a level tile surface', 'Supports consistent tile alignment', 'Reduces uneven tile edges', 'Clip and wedge installation system'],
    specs: [
      { name: 'Product Type', value: 'Tile levelling clips with wedges' },
      { name: 'Pack Size', value: '50' }
    ]
  },
  {
    match: /clenza\s*tc/i,
    productOverview: 'A ready-to-use tile cleaning liquid for maintenance and removal of dirt, grime, grease and surface stains.',
    description: 'Clenza TC is a fast-acting tile cleaning liquid intended for compatible tile surfaces. The product uses Active Cleaning Technology and can be applied directly without pre-mixing or dilution for indoor and outdoor tile cleaning.',
    applications: ['Unglazed ceramic tiles', 'Glazed ceramic tiles', 'Porcelain tiles', 'Vitrified tiles', 'Glass tiles', 'Glass mosaic tiles', 'Residential and commercial tile cleaning'],
    features: ['Ready-to-use liquid', 'No dilution required', 'Active Cleaning Technology', 'Suitable for multiple tile substrates', 'Interior and exterior use', 'Helps remove dirt, grease and grime'],
    specs: [
      { name: 'Product', value: 'Clenza TC' },
      { name: 'Type', value: 'Tile cleaning liquid' },
      { name: 'Capacity', value: '1 litre' },
      { name: 'Colour', value: 'Greenish' },
      { name: 'Application', value: 'Interior and exterior' },
      { name: 'Compatible Substrates', value: 'Ceramic, porcelain, vitrified, glass and glass mosaic tiles' }
    ],
    variants: [{ name: '1 L' }]
  },
  {
    match: /floor\s*protection\s*sheet|duraprotector/i,
    productOverview: 'A temporary floor protection material intended to protect finished surfaces during construction and renovation work.',
    description: 'Floor Protection Sheet provides a durable, lightweight barrier over finished stone, tile, and wooden floors to prevent scratches, paint spills, and impact damage during construction and renovation.',
    applications: ['Protecting finished floors', 'Renovation work', 'Construction sites', 'Temporary surface protection', 'Interior project work'],
    features: ['Protects finished flooring from scratches and debris', 'Easy to unroll and lay flat', 'Lightweight for interior projects', 'Suitable for marble, granite, tile and wood floors'],
    specs: [
      { name: 'Product', value: 'Floor Protection Sheet' },
      { name: 'Format', value: 'Roll / Sheet' },
      { name: 'Dimensions', value: 'Admin Review' }
    ]
  },
  {
    match: /marble\s*star/i,
    productOverview: 'A marble densification product designed to penetrate the stone and react within its pores.',
    description: 'Surie Polex Marble Star is a penetrating marble densifier that reacts within the pores of natural marble to improve surface hardness, reduce porosity, and support longer-lasting polish in residential and commercial flooring.',
    applications: ['Marble floor treatment', 'Stone surface densification', 'Marble polishing and restoration workflows', 'Residential, commercial and industrial marble flooring'],
    features: ['Penetrating densification', 'Helps improve stone hardness', 'Reduces surface porosity', 'Supports improved polish longevity'],
    specs: [
      { name: 'Product Type', value: 'Marble densifier' },
      { name: 'Suitable Material', value: 'Marble' },
      { name: 'Coverage & Packaging', value: 'Admin Review' }
    ]
  },
  {
    match: /mpz/i,
    productOverview: 'Marble and limestone polishing and maintenance crystallizer.',
    description: 'Surie Polex MPZ Marble Crystallizer is a polishing and maintenance treatment for marble and limestone floors, producing a high-gloss finish while improving wear resistance and reducing acid sensitivity.',
    applications: ['Floor crystallization', 'Restoration of marble and limestone', 'Maintenance of high-traffic areas'],
    features: ['Produces a high-gloss finish', 'Improves wear resistance', 'Reduces acid sensitivity', 'Compatible with single-disc machine'],
    specs: [
      { name: 'Product Type', value: 'Marble crystallizer' },
      { name: 'Mixing Ratio', value: '2:1 product-to-water paste (verify TDS)' },
      { name: 'Application Rate', value: 'Approx. 40 g/m²' }
    ]
  },
  {
    match: /mt410/i,
    productOverview: 'Makita MT410 110 mm 1200 W wet/dry stone, tile and concrete cutter.',
    description: 'Makita MT410 Cutter is a 1200 W corded masonry and tile cutter with a 110 mm blade diameter, 13,000 RPM no-load speed, and 32 mm maximum cutting capacity at 90 degrees for stone masonry, tile, and concrete cutting.',
    applications: ['Stone masonry cutting', 'Marble and granite cutting', 'Tile cutting', 'Concrete cutting'],
    features: ['1200 W continuous rating input', '13,000 RPM no-load speed', '110 mm blade diameter', '32 mm max cutting capacity at 90°', 'Wet/dry cutting capability'],
    specs: [
      { name: 'Blade Diameter', value: '110 mm' },
      { name: 'Rated Power Input', value: '1200 W' },
      { name: 'No-Load Speed', value: '13,000 RPM' },
      { name: 'Max Cutting Capacity (90°)', value: '32 mm' },
      { name: 'Net Weight', value: '2.9 kg' },
      { name: 'Dimensions', value: '226 × 211 × 163 mm' }
    ]
  },
  {
    match: /02-110|dze02-110/i,
    productOverview: 'Dongcheng DZE02-110 110 mm 1240 W marble and stone cutter.',
    description: 'Dongcheng 02-110 Cutter is a 1240 W stone cutting machine operating at 13,000 RPM with a 110 mm blade capacity and 30 mm maximum cutting depth.',
    applications: ['Marble cutting', 'Granite cutting', 'Tile cutting', 'Masonry cutting'],
    features: ['1240 W rated power input', '13,000 RPM no-load speed', '110 mm blade diameter', '30 mm max cutting capacity'],
    specs: [
      { name: 'Rated Power Input', value: '1240 W' },
      { name: 'No-Load Speed', value: '13,000 RPM' },
      { name: 'Blade Diameter', value: '110 mm' },
      { name: 'Max Cutting Capacity', value: '30 mm' },
      { name: 'Net Weight', value: '3.1 kg' }
    ]
  },
  {
    match: /dqu160/i,
    productOverview: 'Dongcheng DQU160 800 W heavy-duty electric mixer for construction materials.',
    description: 'Dongcheng DQU160 is an 800 W electric mixer operating at 680 RPM with a 160 mm stirring paddle and M12 thread, designed for mixing tile adhesives, grouts, and construction compounds.',
    applications: ['Mixing tile adhesives', 'Mixing epoxy grouts', 'Mixing construction compounds'],
    features: ['800 W rated power input', '680 RPM no-load speed', '160 mm stirring paddle diameter', 'M12 paddle thread'],
    specs: [
      { name: 'Rated Power Input', value: '800 W' },
      { name: 'No-Load Speed', value: '680 RPM' },
      { name: 'Stirring Paddle Diameter', value: '160 mm' },
      { name: 'Paddle Thread', value: 'M12' },
      { name: 'Net Weight', value: '2.4 kg' }
    ]
  }
];

function buildProductSpecificFallback(name, brand, category) {
  const cleanName = name || 'Stone Care Product';
  const cleanCat = category || 'Stone & Tile Care';
  const brandLabel = brand ? `${brand} ` : '';
  return {
    productOverview: `${brandLabel}${cleanName} is a specialized ${cleanCat.toLowerCase()} product engineered for professional stone, tile, and surface installation or maintenance.`,
    description: `${brandLabel}${cleanName} is formulated or built for reliable performance in ${cleanCat.toLowerCase()} workflows. Designed for contractors, fabricators, and site teams, it supports consistent workmanship and durable results across residential and commercial projects.`,
    applications: [
      `Residential ${cleanCat.toLowerCase()} applications`,
      `Commercial ${cleanCat.toLowerCase()} projects`,
      'Marble, granite, and natural stone surfaces',
      'Site installation and finishing work'
    ],
    features: [
      'Professional contractor-grade quality',
      'Consistent site performance',
      'Suitable for residential and commercial use',
      'Reliable durability'
    ],
    specs: [
      { name: 'Product Name', value: cleanName },
      { name: 'Category', value: cleanCat },
      ...(brand ? [{ name: 'Brand', value: brand }] : []),
      { name: 'Technical Details', value: 'Admin Review' }
    ]
  };
}

function askConfirmation(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y' || answer.trim().toLowerCase() === 'yes');
    });
  });
}

async function run() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error('Error: MONGODB_URI is not set in server/.env');
    process.exit(1);
  }

  const excelCandidates = [
    path.join(__dirname, '../data/WEBSITE(10).xlsx'),
    path.join(__dirname, '../data/WEBSITE.xlsx')
  ];
  const excelPath = excelCandidates.find(p => fs.existsSync(p));
  if (!excelPath) {
    console.error('Error: Could not find WEBSITE(10).xlsx or WEBSITE.xlsx in server/data/');
    process.exit(1);
  }

  console.log(`Mode: ${isDryRun ? 'DRY RUN (no database writes)' : 'APPLY (writing to MongoDB)'}`);
  console.log(`Reading Excel: ${excelPath}`);

  const wb = XLSX.read(fs.readFileSync(excelPath));
  const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
  console.log(`Excel rows loaded: ${rawRows.length}`);

  await mongoose.connect(uri);
  console.log('Connected to MongoDB.');

  const existingProducts = await Product.find({});
  console.log(`Existing MongoDB products: ${existingProducts.length}`);

  if (!isDryRun) {
    const backupDir = path.join(__dirname, '../backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const backupFile = path.join(backupDir, `products-backup-${Date.now()}.json`);
    fs.writeFileSync(backupFile, JSON.stringify(existingProducts.map(p => p.toObject()), null, 2));
    console.log(`Backup saved to: ${backupFile}`);

    if (!skipConfirm) {
      const ok = await askConfirmation('Proceed with updating MongoDB products? (y/N): ');
      if (!ok) {
        console.log('Aborted by user.');
        await mongoose.disconnect();
        return;
      }
    }
  }

  const report = { completed: [], skipped: [], excluded: [], failed: [] };

  for (const product of existingProducts) {
    const name = product.name || '';
    const brand = product.brand || '';

    if (EXCLUDED_BRANDS.test(name) || EXCLUDED_BRANDS.test(brand)) {
      report.excluded.push({ name, brand, reason: 'Excluded brand (Araldite/Roff)' });
      continue;
    }

    try {
      const matched = CATALOG_DATA.find(c => c.match.test(name));
      const content = matched || buildProductSpecificFallback(name, brand, product.category);
      let changed = false;

      if (!product.productOverview?.trim()) {
        product.productOverview = content.productOverview;
        changed = true;
      }
      if (!product.description?.trim()) {
        product.description = content.description;
        changed = true;
      }
      if (!product.applicationsInfo?.uses?.length) {
        product.applicationsInfo = {
          description: product.applicationsInfo?.description || `${name} is suitable for the following applications:`,
          uses: content.applications,
          instructions: product.applicationsInfo?.instructions || ''
        };
        changed = true;
      }
      if (!product.keyFeatures?.length) {
        product.keyFeatures = content.features;
        changed = true;
      }
      if (!product.features?.length) {
        product.features = content.features;
        changed = true;
      }
      if (!product.technicalSpecifications?.length) {
        product.technicalSpecifications = content.specs;
        changed = true;
      }
      if (!product.shippingReturns?.shipping?.trim()) {
        product.shippingReturns = {
          shipping: product.shippingReturns?.shipping || DEFAULT_SHIPPING_RETURNS.shipping,
          delivery: product.shippingReturns?.delivery || DEFAULT_SHIPPING_RETURNS.delivery,
          returns: product.shippingReturns?.returns || DEFAULT_SHIPPING_RETURNS.returns,
          warranty: product.shippingReturns?.warranty || DEFAULT_SHIPPING_RETURNS.warranty
        };
        changed = true;
      }
      if (matched?.variants?.length && (!product.variants || product.variants.length === 0)) {
        product.variants = matched.variants.map(v => ({
          name: v.name,
          price: product.price || 0,
          stock: product.stock || 0,
          isActive: true
        }));
        changed = true;
      }

      if (!changed) {
        report.skipped.push({ name, brand, reason: 'Already has complete content' });
        continue;
      }

      if (!isDryRun) {
        await product.save();
      }
      report.completed.push({ name, brand, source: matched ? 'Verified Match' : 'Product-Specific' });
    } catch (err) {
      report.failed.push({ name, brand, error: err.message });
    }
  }

  console.log('\n--- EXECUTION REPORT ---');
  console.log(`Completed: ${report.completed.length}`);
  console.log(`Skipped (already complete): ${report.skipped.length}`);
  console.log(`Excluded (Araldite/Roff): ${report.excluded.length}`);
  console.log(`Failed: ${report.failed.length}`);
  if (report.failed.length > 0) console.log('Failures:', report.failed);

  await mongoose.disconnect();
}

run().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
