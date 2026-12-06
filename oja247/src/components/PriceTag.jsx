import { formatNaira } from "../utils/discounts";

// A product's price. While a sale is running: the new price, the old price
// crossed out and a small badge. Otherwise just the price.
function PriceTag({ product, className = "" }) {
  const onSale = product?.onSale && Number(product.salePrice) < Number(product.price);
  if (!onSale) return <span className={className}>{formatNaira(product?.price)}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className={className}>{formatNaira(product.salePrice)}</span>
      <span className="text-xs sm:text-sm text-gray-400 line-through">{formatNaira(product.price)}</span>
      {product.discountBadge && (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
          {product.discountBadge}
        </span>
      )}
    </span>
  );
}

export default PriceTag;