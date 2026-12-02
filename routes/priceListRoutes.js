import express from 'express';
import {
  getPriceLists,
  getPriceListBySlug,
  createPriceList,
  updatePriceList,
  deletePriceList
} from '../controllers/priceListController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', getPriceLists);
router.get('/:slug', getPriceListBySlug);

// Admin-protected price list routes
router.post('/', protect, adminOnly, createPriceList);
router.put('/:id', protect, adminOnly, updatePriceList);
router.delete('/:id', protect, adminOnly, deletePriceList);

export default router;
