import React, { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import axiosInstance from "../services/api";
import { useDialog } from "./DialogProvider";
import {
  formatNaira,
  ymdWAT,
  todayWAT,
  addDaysYmd,
  dateRangeText,
  amountText,
  exampleText,
  STATE_STYLES,
  errorMessage,
} from "../utils/discounts";

const inputClass =
  "w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500";
const smallButton = "px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50";

const emptyForm = () => ({
  code: "",
  type: "percent",
  value: "",
  startDate: todayWAT(),
  endDate: addDaysYmd(todayWAT(), 7),
  maxUses: "50",
  minOrder: "",
});

// Promo codes a vendor makes for their own store. A code covers the whole
// order, can be used once per email address, and stops after a total number
// of uses. Vendors share it on social media: "use code X at my store".
const VendorPromoCodesTab = ({ businessId, storeName, storeUrl }) => {
  const { confirm, notify } = useDialog();
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [limitsId, setLimitsId] = useState(null); // code whose limits are being edited
  const [limits, setLimits] = useState({ endDate: "", maxUses: "", minOrder: "" });

  const loadCodes = async () => {
    const res = await axiosInstance.get(`/api/discounts/codes/business/${businessId}`);
    setCodes(res.data);
  };

  useEffect(() => {
    if (!businessId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await axiosInstance.get(`/api/discounts/codes/business/${businessId}`);
        if (!cancelled) setCodes(res.data);
      } catch (err) {
        console.error("Error loading promo codes:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const setField = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const create = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await axiosInstance.post("/api/discounts/codes", {
        businessId,
        ...form,
        value: Number(form.value),
        maxUses: Number(form.maxUses),
        minOrder: form.minOrder === "" ? 0 : Number(form.minOrder),
      });
      await loadCodes();
      setCreating(false);
      setForm(emptyForm());
      notify({ title: "Promo code created", message: "Share it with your customers.", tone: "success" });
    } catch (err) {
      setError(errorMessage(err, "Could not create the code. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (c, status) => {
    if (status === "ended") {
      const ok = await confirm({
        title: "End this code?",
        message: `${c.code} will stop working straight away and can't be turned back on. You can always make a new code.`,
        confirmLabel: "End code",
        tone: "danger",
      });
      if (!ok) return;
    }
    try {
      await axiosInstance.patch(`/api/discounts/codes/${c._id}`, { status });
      await loadCodes();
    } catch (err) {
      notify({ title: "Could not update the code", message: errorMessage(err, "Please try again."), tone: "error" });
    }
  };

  const openLimits = (c) => {
    setLimits({ endDate: ymdWAT(c.endsAt), maxUses: String(c.maxUses), minOrder: c.minOrder ? String(c.minOrder) : "" });
    setLimitsId(c._id);
  };

  const saveLimits = async () => {
    try {
      await axiosInstance.patch(`/api/discounts/codes/${limitsId}`, {
        endDate: limits.endDate,
        maxUses: Number(limits.maxUses),
        minOrder: limits.minOrder === "" ? 0 : Number(limits.minOrder),
      });
      await loadCodes();
      setLimitsId(null);
    } catch (err) {
      notify({ title: "Could not save", message: errorMessage(err, "Please try again."), tone: "error" });
    }
  };

  const copy = async (text, title) => {
    try {
      await navigator.clipboard.writeText(text);
      notify({ title, message: "Copied. Paste it into your post or message.", tone: "success" });
    } catch {
      notify({ title: "Could not copy", message: text, tone: "error" });
    }
  };

  const shareMessage = (c) =>
    `Shop at ${storeName} and use code ${c.code} to get ${amountText(c)} your order${
      c.minOrder ? ` (orders over ${formatNaira(c.minOrder)})` : ""
    }: ${storeUrl}`;

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="text-xl font-bold text-gray-900">Promo codes</h2>
          <p className="mt-1 text-sm text-gray-500">
            Make a code, post it on social media and tell customers to use it at your store. A code covers the whole
            order and each email address can use it once.
          </p>
        </div>
        {!creating && (
          <button
            onClick={() => {
              setForm(emptyForm());
              setError("");
              setCreating(true);
            }}
            className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition"
          >
            New promo code
          </button>
        )}
      </div>

      {creating && (
        <form onSubmit={create} className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="font-semibold text-gray-900">New promo code</h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Code (3 to 20 letters, numbers, - or _)</label>
            <input
              className={`${inputClass} font-mono uppercase`}
              value={form.code}
              maxLength={20}
              placeholder="FESTIVE10"
              onChange={(e) => setField("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
            />
            <p className="mt-1 text-xs text-gray-500">Shoppers can type it in any case.</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select className={inputClass} value={form.type} onChange={(e) => setField("type", e.target.value)}>
                <option value="percent">Percentage off the order</option>
                <option value="fixed">Naira off the order</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {form.type === "percent" ? "Percentage (1 to 90)" : "Naira off the order"}
              </label>
              <input
                className={inputClass}
                inputMode="numeric"
                value={form.value}
                placeholder={form.type === "percent" ? "10" : "2000"}
                onChange={(e) => setField("value", e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>
          {form.type === "percent" && exampleText("percent", form.value) && (
            <p className="text-xs text-gray-500">{exampleText("percent", form.value).replace("item", "order")}</p>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Starts</label>
              <input type="date" className={inputClass} value={form.startDate} onChange={(e) => setField("startDate", e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Ends (the whole last day counts)</label>
              <input type="date" className={inputClass} value={form.endDate} onChange={(e) => setField("endDate", e.target.value)} />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Times it can be used in total</label>
              <input
                className={inputClass}
                inputMode="numeric"
                value={form.maxUses}
                onChange={(e) => setField("maxUses", e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Minimum order (optional)</label>
              <input
                className={inputClass}
                inputMode="numeric"
                value={form.minOrder}
                placeholder="No minimum"
                onChange={(e) => setField("minOrder", e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>

          <p className="text-xs text-gray-500">
            The minimum is checked on the order price after any sale prices. If your sale prices already save the
            customer more than the code would, they get the sale price and the code is not used up. Delivery fees are
            never discounted. A use is never given back, even if the order is cancelled.
          </p>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition disabled:opacity-60"
            >
              {saving ? "Creating..." : "Create code"}
            </button>
            <button type="button" onClick={() => setCreating(false)} className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
          </div>
        </form>
      )}

      {codes.length === 0 && !creating ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <Ticket className="mx-auto text-gray-300 mb-3" size={40} />
          <h3 className="text-lg font-medium text-gray-900">No promo codes yet</h3>
          <p className="mt-1 text-sm text-gray-500">Make a code to share with your customers.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {codes.map((c) => {
            const state = STATE_STYLES[c.state] || STATE_STYLES.ended;
            const locked = c.status === "ended";
            const pct = Math.min(100, Math.round((c.usedCount / c.maxUses) * 100));
            return (
              <div key={c._id} className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-lg text-gray-900 break-all">{c.code}</p>
                    <p className="text-sm text-gray-700 mt-0.5">
                      {amountText(c, " the order")}
                      {c.minOrder ? `, orders over ${formatNaira(c.minOrder)}` : ""}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">{dateRangeText(c)}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${state.className}`}>{state.label}</span>
                </div>

                <div className="mt-3">
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>
                      Used {c.usedCount} of {c.maxUses} times
                    </span>
                    <span>{c.usesLeft} left</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-green-500" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-2 text-sm text-gray-700">
                    Discount given so far: <span className="font-semibold">{formatNaira(c.discountGiven)}</span>
                  </p>
                </div>

                {limitsId === c._id && (
                  <div className="mt-3 grid sm:grid-cols-3 gap-3 bg-gray-50 rounded-xl p-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Ends</label>
                      <input type="date" className={inputClass} value={limits.endDate} onChange={(e) => setLimits((l) => ({ ...l, endDate: e.target.value }))} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Total uses</label>
                      <input className={inputClass} inputMode="numeric" value={limits.maxUses} onChange={(e) => setLimits((l) => ({ ...l, maxUses: e.target.value.replace(/[^0-9]/g, "") }))} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Minimum order</label>
                      <input className={inputClass} inputMode="numeric" value={limits.minOrder} placeholder="None" onChange={(e) => setLimits((l) => ({ ...l, minOrder: e.target.value.replace(/[^0-9]/g, "") }))} />
                    </div>
                    <div className="sm:col-span-3 flex gap-2">
                      <button onClick={saveLimits} className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700">
                        Save
                      </button>
                      <button onClick={() => setLimitsId(null)} className={smallButton}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={() => copy(shareMessage(c), "Share message")} className={smallButton}>
                    Copy share message
                  </button>
                  <button onClick={() => copy(c.code, "Code")} className={smallButton}>
                    Copy code
                  </button>
                  {!locked && (
                    <>
                      <button onClick={() => openLimits(c)} className={smallButton}>
                        Edit limits
                      </button>
                      {c.status === "paused" ? (
                        <button onClick={() => changeStatus(c, "active")} className={smallButton}>
                          Resume
                        </button>
                      ) : (
                        <button onClick={() => changeStatus(c, "paused")} className={smallButton}>
                          Pause
                        </button>
                      )}
                      <button onClick={() => changeStatus(c, "ended")} className="px-3 py-1.5 border border-red-200 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50">
                        End
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default VendorPromoCodesTab;