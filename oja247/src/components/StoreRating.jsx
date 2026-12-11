import { Star } from "lucide-react";

// "4.6 (23)" with a star, for a store. It shows nothing until the store has a
// review, so a new store never shows a misleading 0.0.
function StoreRating({ business, className = "" }) {
  if (!business || business.rating === null || business.rating === undefined) return null;
  const rating = Number(business.rating);
  const count = Number(business.reviewCount) || 0;
  if (!Number.isFinite(rating) || count < 1) return null;
  const label = `Store rated ${rating.toFixed(1)} out of 5 from ${count} review${count === 1 ? "" : "s"}`;
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-gray-500 ${className}`} aria-label={label} title={label}>
      <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" aria-hidden="true" />
      <span className="font-semibold text-gray-700">{rating.toFixed(1)}</span>
      <span>({count})</span>
    </span>
  );
}

export default StoreRating;