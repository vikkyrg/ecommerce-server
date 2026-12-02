import express from 'express';
import {
  createOrder,
  getOrderById,
  getMyOrders,
  trackOrder,
  getAllOrders,
  updateOrderStatus,
  cancelMyOrder,
  getUnreadOrderCount,
  markOrdersAsRead
} from '../controllers/orderController.js';
import { protect, optionalProtect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/', protect, createOrder);
router.post('/track', trackOrder);
router.get('/myorders', protect, getMyOrders);
router.put('/:id/cancel', protect, cancelMyOrder);
router.get('/unread-count', protect, adminOnly, getUnreadOrderCount);
router.patch('/mark-read', protect, adminOnly, markOrdersAsRead);
router.get('/:id', getOrderById);

// Admin routes
router.get('/', protect, adminOnly, getAllOrders);
router.put('/:id/status', protect, adminOnly, updateOrderStatus);

export default router;
