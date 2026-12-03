import express from 'express';
import {
  getProducts,
  getCategoryFilters,
  getProductsByCategory,
  getFeaturedProducts,
  getProductById,
  getAdminProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  updateProductStock,
  bulkUpdateProductsPricingStock,
  updateProductDescription,
  deleteProduct
} from '../controllers/productController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

const noStore = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

const adminAwareProductList = handler => (req, res, next) => {
  if (req.query.activeOnly !== 'false' && req.query.fields !== 'admin') {
    return handler(req, res, next);
  }
  return protect(req, res, () =>
    adminOnly(req, res, () => handler(req, res, next))
  );
};

router.get('/', noStore, adminAwareProductList(getProducts));
router.get('/filters', noStore, getCategoryFilters);
router.get('/category/:category', noStore, adminAwareProductList(getProductsByCategory));
router.get('/featured', noStore, getFeaturedProducts);
router.get('/admin/:id', noStore, protect, adminOnly, getAdminProductById);
router.get('/:id', noStore, getProductById);

// Admin endpoints
router.post('/', protect, adminOnly, createProduct);
router.patch('/bulk-pricing-stock', protect, adminOnly, bulkUpdateProductsPricingStock);
router.put('/:id', protect, adminOnly, updateProduct);
router.patch('/:id/price', protect, adminOnly, updateProductPrice);
router.patch('/:id/stock', protect, adminOnly, updateProductStock);
router.patch('/:id/description', protect, adminOnly, updateProductDescription);
router.delete('/:id', protect, adminOnly, deleteProduct);

export default router;
