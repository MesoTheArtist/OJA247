// Small helpers shared by the vendor discount screens and the shopper pages.
// Dates are whole days in Nigerian time (WAT, UTC+1, no daylight saving).

export const NAIRA = "\u20A6";

export const formatNaira = (n) => `${NAIRA}${Math.round(Number(n) || 0).toLocaleString("en-NG")}`;

// The calendar date (YYYY-MM-DD) of a stored moment, in Nigerian time.
export const ymdWAT = (iso) => new Date(new Date(iso).getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);

export const todayWAT = () => ymdWAT(new Date());

export const addDaysYmd = (ymd, days) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export const prettyDate = (ymd) =>
  new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const dateRangeText = (item) => `${prettyDate(ymdWAT(item.startsAt))} to ${prettyDate(ymdWAT(item.endsAt))}`;

// "10% off" or "N500 off", with an optional ending like " each item".
export const amountText = (item, suffix = "") =>
  item.type === "fixed" ? `${formatNaira(item.value)} off${suffix}` : `${item.value}% off${suffix}`;

// What a 10,000 item would cost, to show the vendor what their numbers mean.
export function exampleText(type, rawValue) {
  const value = Number(rawValue);
  if (!Number.isInteger(value) || value < 1) return "";
  if (type === "percent" && value > 90) return "";
  const sample = 10000;
  const after = type === "fixed" ? Math.max(0, sample - value) : Math.round(sample - (sample * value) / 100);
  return `Example: a ${formatNaira(sample)} item would cost ${formatNaira(after)}.`;
}

export const STATE_STYLES = {
  running: { label: "Running", className: "bg-green-50 text-green-700" },
  scheduled: { label: "Scheduled", className: "bg-blue-50 text-blue-700" },
  expired: { label: "Expired", className: "bg-gray-100 text-gray-600" },
  paused: { label: "Paused", className: "bg-amber-50 text-amber-700" },
  ended: { label: "Ended", className: "bg-gray-100 text-gray-600" },
};

export const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;

// Which discount an order got, for order pages: "code FESTIVE" or the sale names.
export const discountLabel = (order) => {
  if (!order || !(order.discountTotal > 0)) return "";
  if (order.discountCode) return `code ${order.discountCode}`;
  return (order.discountLists || []).join(", ");
};