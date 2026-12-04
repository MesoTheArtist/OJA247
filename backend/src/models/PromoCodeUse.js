import mongoose from "mongoose";

// One row each time a code really changed an order's price. A use is never
// given back (not on cancel, not on rejection), so these rows are permanent.
// The unique index below is what enforces "one use per email" safely, even if
// two orders arrive at the same moment.
const PromoCodeUseSchema = new mongoose.Schema(
  {
    promoCodeId: { type: mongoose.Schema.Types.ObjectId, ref: "PromoCode", required: true },
    businessId: { type: mongoose.Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    // The email in lower case with all spaces removed (see emailKey in pricing.js).
    emailKey: { type: String, required: true },
    orderReference: { type: String, required: true },
    discountAmount: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

PromoCodeUseSchema.index({ promoCodeId: 1, emailKey: 1 }, { unique: true });

export default mongoose.model("PromoCodeUse", PromoCodeUseSchema);