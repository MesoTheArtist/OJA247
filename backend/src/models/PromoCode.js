import mongoose from "mongoose";
import { MAX_PERCENT } from "../services/pricing.js";

// A promo code a vendor made for their own store. It covers the whole order.
// The same code text may exist in different stores; inside one store it is unique.
const PromoCodeSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    // Stored in capitals; shoppers can type it in any case.
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9_-]{3,20}$/, "Use 3 to 20 letters, numbers, - or _ (no spaces)."],
    },
    type: { type: String, enum: ["percent", "fixed"], default: "percent" },
    value: { type: Number, required: true, min: 1 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    // How many times the code can be used in total, across all shoppers.
    maxUses: { type: Number, required: true, min: 1, validate: Number.isInteger },
    usedCount: { type: Number, default: 0, min: 0 },
    // Checked on the cart price after any list discounts. 0 means no minimum.
    minOrder: { type: Number, default: 0, min: 0 },
    // For the vendor's usage view: total naira of discount given so far.
    discountGiven: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["active", "paused", "ended"], default: "active" },
  },
  { timestamps: true }
);

PromoCodeSchema.index({ businessId: 1, code: 1 }, { unique: true });

PromoCodeSchema.pre("validate", function () {
  if (this.type === "percent" && this.value > MAX_PERCENT) {
    this.invalidate("value", `A percentage code can be at most ${MAX_PERCENT}%.`);
  }
  if (this.type === "fixed" && !Number.isInteger(this.value)) {
    this.invalidate("value", "A naira code must be a whole number.");
  }
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate("endsAt", "The end date must be after the start date.");
  }
});

export default mongoose.model("PromoCode", PromoCodeSchema);