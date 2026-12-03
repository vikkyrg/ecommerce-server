import express from 'express';
import multer from 'multer';
import {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
  uploadBrandImage,
  getBrandImage,
  deleteBrandImage
} from '../controllers/brandController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

router.get('/', getBrands);
router.get('/:id/image', getBrandImage);

// Admin-protected brand routes
router.post('/', protect, adminOnly, createBrand);
router.put('/:id', protect, adminOnly, updateBrand);
router.delete('/:id', protect, adminOnly, deleteBrand);
router.post('/:id/image', protect, adminOnly, upload.single('image'), uploadBrandImage);
router.delete('/:id/image', protect, adminOnly, deleteBrandImage);

export default router;
