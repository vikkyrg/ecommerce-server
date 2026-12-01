import express from 'express';
import {
  checkPincode,
  getAllPincodes,
  upsertPincode,
  deletePincode
} from '../controllers/pincodeController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/check/:pincode', checkPincode);
router.get('/', protect, adminOnly, getAllPincodes);
router.post('/', protect, adminOnly, upsertPincode);
router.delete('/:id', protect, adminOnly, deletePincode);

export default router;
