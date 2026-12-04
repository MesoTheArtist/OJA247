import mongoose from "mongoose";
import { MAX_PERCENT } from "../services/pricing.js";

// A vendor's named discount list, e.g. "Festive sale". It covers every
// product in the store, or only the chosen ones, between two dates.
const DiscountSchema = new mongoose.Schema(
  {
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // percent: value is 1 to MAX_PERCENT. fixed: value is whole naira off each unit.
    type: { type: String, enum: ["percent", "fixed"], default: "percent" },
    value: { type: Number, required: true, min: 1 },
    appliesTo: { type: String, enum: ["all", "selected"], default: "all" },
    productIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    // Exact moments. The vendor picks dates in Nigerian time; the server turns
    // them into these (see startOfDayWAT and endOfDayWAT in pricing.js).
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    status: { type: String, enum: ["active", "paused", "ended"], default: "active" },
  },
  { timestamps: true }
);

DiscountSchema.index({ businessId: 1, status: 1 });

DiscountSchema.pre("validate", function () {
  if (this.type === "percent" && this.value > MAX_PERCENT) {
    this.invalidate("value", `A percentage discount can be at most ${MAX_PERCENT}%.`);
  }
  if (this.type === "fixed" && !Number.isInteger(this.value)) {
    this.invalidate("value", "A naira discount must be a whole number.");
  }
  if (this.startsAt && this.endsAt && this.endsAt <= this.startsAt) {
    this.invalidate("endsAt", "The end date must be after the start date.");
  }
  if (this.appliesTo === "selected" && (!this.productIds || this.productIds.length === 0)) {
    this.invalidate("productIds", "Choose at least one product.");
  }
});

export default mongoose.model("Discount", DiscountSchema);