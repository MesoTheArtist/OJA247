// "Ends in 5h 10m" style text for the end of a sale.
// Empty when there is no end time, or it has already passed.
export function endsInLabel(endsAt, now = Date.now()) {
  if (!endsAt) return "";
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(end)) return "";
  const ms = end - now;
  if (ms <= 0) return "";
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `Ends in ${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Ends in ${hours}h ${minutes % 60}m`;
  const days = Math.ceil(ms / 86400000);
  return `Ends in ${days} day${days === 1 ? "" : "s"}`;
}