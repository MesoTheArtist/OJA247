import express from "express";
import {
  getAllProducts,
  getProductsByBusiness,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  searchProducts,
  getFeaturedProducts,
  getDeals,
} from "../controllers/productController.js";
import {
  protect,
  checkBusinessOwnership,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Protected routes (require login)
router.post("/", protect, createProduct); // Create product
router.put("/:id", protect, updateProduct); // Update product
router.delete("/:id", protect, deleteProduct); // Delete product

// Public product routes
router.get("/", getAllProducts); // Get all products across all businesses
router.get("/search", searchProducts); // Search products
router.get("/featured", getFeaturedProducts); // Get featured products
router.get("/deals", getDeals); // Products with a sale running now
router.get("/business/:businessId", getProductsByBusiness); // Get all products for a business
router.get("/:id", getProduct); // Get single product

export default router;
