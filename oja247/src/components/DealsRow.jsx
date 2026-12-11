import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Zap } from "lucide-react";
import { getDeals } from "../services/api";
import PriceTag from "./PriceTag";
import StoreRating from "./StoreRating";
import { endsInLabel } from "../utils/dealTime";

// A row of products with a sale running right now. It shows nothing at all
// while there are no deals, or if they cannot be loaded, so it never leaves an
// empty box on the page.
function DealsRow({ limit = 8 }) {
  const [deals, setDeals] = useState([]);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    getDeals({ limit })
      .then((res) => {
        if (!cancelled && Array.isArray(res.data)) setDeals(res.data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [limit]);

  // Keep the "ends in" text fresh while the page stays open.
  useEffect(() => {
    if (deals.length === 0) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [deals.length]);

  const live = deals.filter((p) => !p.saleEndsAt || new Date(p.saleEndsAt).getTime() > now);
  if (live.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8" aria-label="Deals">
      <div className="flex items-center justify-between mb-4">
        <h2 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-gray-900">
          <Zap className="w-5 h-5 text-orange-500" />
          Deals
        </h2>
        <Link
          to="/products?onSale=1"
          className="inline-flex items-center min-h-11 text-sm font-medium text-green-700 hover:text-green-800"
        >
          See all deals
        </Link>
      </div>

      <div className="flex gap-4 overflow-x-auto snap-x pb-2">
        {live.map((p) => {
          const label = endsInLabel(p.saleEndsAt, now);
          return (
            <Link
              key={p._id}
              to={`/product/${p._id}`}
              className="snap-start shrink-0 w-44 sm:w-56 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-lg transition overflow-hidden flex flex-col"
            >
              <div className="relative aspect-square bg-gray-100">
                {p.images && p.images[0] && (
                  <img src={p.images[0]} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
                )}
              </div>
              <div className="p-3 flex flex-col gap-1">
                <h3 className="font-semibold text-sm text-gray-900 line-clamp-1">{p.name}</h3>
                {p.businessId && p.businessId.name && (
                  <p className="text-xs text-gray-400 line-clamp-1">by {p.businessId.name}</p>
                )}
                <StoreRating business={p.businessId} />
                <PriceTag product={p} className="text-base font-bold text-green-600" />
                {label && <p className="text-xs font-medium text-orange-600">{label}</p>}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export default DealsRow;