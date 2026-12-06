import { useEffect, useMemo, useState } from "react";
import axiosInstance from "../services/api";

const looksLikeEmail = (e) => /^\S+@\S+\.\S+$/.test(String(e || "").trim());

// Asks the server what the cart costs after any sale prices and an optional
// promo code. The server is the one source of truth for the price; this only
// shows what it says. `quote` is null until the first answer arrives, and
// `failed` is true if the server could not be asked.
//
// quote: { originalSubtotal, discountTotal, subtotal, discountSource,
//          appliedCode, appliedLists, codeStatus, codeMessage, lines }
export default function useCartPricing({ cartItems, promoCode = "", email = "" }) {
  const [quote, setQuote] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const key = useMemo(
    () =>
      JSON.stringify({
        items: cartItems.map((i) => ({ productId: i._id, quantity: i.quantity })),
        promoCode: String(promoCode || "").trim(),
        email: looksLikeEmail(email) ? String(email).trim() : "",
      }),
    [cartItems, promoCode, email]
  );

  useEffect(() => {
    const body = JSON.parse(key);
    if (body.items.length === 0) {
      setQuote(null);
      setFailed(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const { data } = await axiosInstance.post("/api/discounts/preview", body);
        if (cancelled) return;
        setQuote(data);
        setFailed(false);
      } catch {
        if (cancelled) return;
        setQuote(null);
        setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);

  return { quote, failed, loading };
}