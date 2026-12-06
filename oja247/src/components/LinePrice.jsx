import { formatNaira } from "../utils/discounts";

// One cart line's price. `line` comes from the server's price check; when a
// sale price applies the full price is shown crossed out above it.
function LinePrice({ item, line, showSale, className = "text-gray-900" }) {
  const full = line ? line.originalUnit * line.quantity : Number(item.price || 0) * item.quantity;
  const now = line ? line.listUnit * line.quantity : full;
  if (showSale && now < full) {
    return (
      <p className={`${className} text-right`}>
        <span className="block text-xs font-normal text-gray-400 line-through">{formatNaira(full)}</span>
        {formatNaira(now)}
      </p>
    );
  }
  return <p className={className}>{formatNaira(full)}</p>;
}

export default LinePrice;