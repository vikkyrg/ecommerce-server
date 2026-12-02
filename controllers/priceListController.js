import PriceList from '../models/PriceList.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';

function slugify(text = '') {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function buildDynamicCategoryPriceLists() {
  const [categories, products] = await Promise.all([
    Category.find({ isActive: { $ne: false } }).sort({ sortOrder: 1, name: 1 }).lean(),
    Product.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean()
  ]);

  const lists = [];

  // All Construction Materials list
  if (products.length > 0) {
    lists.push({
      _id: 'dynamic-all',
      title: 'All Construction & Stone Care Materials Price List',
      slug: 'all-construction-materials',
      categoryGroup: 'All Construction Materials',
      description: 'Complete price list of all active marble, granite, tile adhesive, and stone care products.',
      location: 'Bangalore, India',
      lastUpdated: products[0]?.updatedAt || new Date(),
      items: products.map(p => ({
        productRef: p._id,
        productSlug: p.slug || '',
        productName: p.name,
        price: Number(p.discountPrice > 0 && p.discountPrice < p.price ? p.discountPrice : p.price) || 0,
        bulkPrice: p.bulkPrice || '',
        unit: p.unit || ''
      })),
      isDynamic: true
    });
  }

  for (const cat of categories) {
    const catSlug = (cat.slug || slugify(cat.name)).toLowerCase();
    const catNameLower = (cat.name || '').toLowerCase();
    const catId = String(cat._id);

    const catProducts = products.filter(p => {
      const pCat = (p.category || '').toLowerCase().trim();
      const pCatName = (p.categoryName || '').toLowerCase().trim();
      const pCatRef = p.categoryRef ? String(p.categoryRef) : '';
      return pCat === catSlug || pCat === catNameLower || pCatName === catNameLower || pCatRef === catId;
    });

    if (catProducts.length > 0) {
      lists.push({
        _id: `dynamic-${cat._id}`,
        title: `${cat.name} Price List`,
        slug: catSlug,
        categoryGroup: cat.name,
        description: cat.description || `Latest prices for ${cat.name} in Bangalore, India.`,
        location: 'Bangalore, India',
        lastUpdated: cat.updatedAt || catProducts[0]?.updatedAt || new Date(),
        items: catProducts.map(p => ({
          productRef: p._id,
          productSlug: p.slug || '',
          productName: p.name,
          price: Number(p.discountPrice > 0 && p.discountPrice < p.price ? p.discountPrice : p.price) || 0,
          bulkPrice: p.bulkPrice || '',
          unit: p.unit || ''
        })),
        isDynamic: true
      });
    }
  }

  return lists;
}

// GET /api/price-lists
export const getPriceLists = async (req, res) => {
  try {
    const customLists = await PriceList.find({ isActive: { $ne: false } })
      .sort({ categoryGroup: 1, title: 1 })
      .lean();

    if (customLists.length > 0) {
      return res.json(customLists);
    }

    const dynamicLists = await buildDynamicCategoryPriceLists();
    return res.json(dynamicLists);
  } catch (err) {
    console.error('Error fetching price lists:', err);
    res.status(500).json({ message: 'Failed to load price lists' });
  }
};

// GET /api/price-lists/:slug
export const getPriceListBySlug = async (req, res) => {
  try {
    const { slug } = req.params;
    const custom = await PriceList.findOne({ slug: slug.toLowerCase(), isActive: { $ne: false } })
      .populate('items.productRef', 'slug _id')
      .lean();
    if (custom) {
      return res.json(custom);
    }

    const dynamicLists = await buildDynamicCategoryPriceLists();
    const match = dynamicLists.find(l => l.slug === slug.toLowerCase());
    if (!match) {
      return res.status(404).json({ message: 'Price list not found' });
    }
    return res.json(match);
  } catch (err) {
    console.error('Error fetching price list by slug:', err);
    res.status(500).json({ message: 'Failed to load price list' });
  }
};

// POST /api/price-lists (Admin)
export const createPriceList = async (req, res) => {
  try {
    const { title, slug, categoryGroup, description, location, items, lastUpdated } = req.body;
    const finalSlug = slugify(slug || title);
    const created = await PriceList.create({
      title,
      slug: finalSlug,
      categoryGroup,
      description: description || '',
      location: location || 'Bangalore, India',
      items: Array.isArray(items) ? items : [],
      lastUpdated: lastUpdated || new Date()
    });
    res.status(201).json(created);
  } catch (err) {
    console.error('Error creating price list:', err);
    res.status(400).json({ message: err.message || 'Failed to create price list' });
  }
};

// PUT /api/price-lists/:id (Admin)
export const updatePriceList = async (req, res) => {
  try {
    const updated = await PriceList.findByIdAndUpdate(
      req.params.id,
      { ...req.body, lastUpdated: req.body.lastUpdated || new Date() },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Price list not found' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to update price list' });
  }
};

// DELETE /api/price-lists/:id (Admin)
export const deletePriceList = async (req, res) => {
  try {
    const deleted = await PriceList.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Price list not found' });
    res.json({ message: 'Price list deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete price list' });
  }
};
