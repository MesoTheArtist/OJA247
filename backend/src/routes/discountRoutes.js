import express from "express";
import {
  listDiscounts,
  createDiscount,
  updateDiscount,
  listCodes,
  createCode,
  updateCode,
  previewCart,
} from "../controllers/discountController.js";
import { protect } from "../middleware/authMiddleware.js";
import { promoCheckLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

// Public: what a cart would cost with the store's discounts and a typed code.
// Rate limited so codes can't be guessed by trying many.
router.post("/preview", promoCheckLimiter, previewCart);

// Vendor (or admin). Ownership of the store is checked in the controller.
router.get("/codes/business/:businessId", protect, listCodes);
router.post("/codes", protect, createCode);
router.patch("/codes/:id", protect, updateCode);

router.get("/business/:businessId", protect, listDiscounts);
router.post("/", protect, createDiscount);
router.patch("/:id", protect, updateDiscount);

export default router;