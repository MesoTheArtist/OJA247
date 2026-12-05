import React, { useEffect, useMemo, useState } from "react";
import { Tag } from "lucide-react";
import axiosInstance, { getProductsByBusiness } from "../services/api";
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

const emptyForm = () => ({
  name: "",
  type: "percent",
  value: "",
  appliesTo: "all",
  productIds: [],
  startDate: todayWAT(),
  endDate: addDaysYmd(todayWAT(), 7),
});

// A vendor's named discount lists, e.g. "Festive sale". Each list takes a
// percentage or a naira amount off the whole store or chosen products between
// two dates. Shoppers see the new price, the old price and a badge.
const VendorDiscountsTab = ({ businessId }) => {
  const { confirm, notify } = useDialog();
  const [discounts, setDiscounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // null = closed, "new" = creating
  const [form, setForm] = useState(emptyForm());
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadDiscounts = async () => {
    const res = await axiosInstance.get(`/api/discounts/business/${businessId}`);
    setDiscounts(res.data);
  };

  useEffect(() => {
    if (!businessId) return;
    let cancelled = false;
    (async () => {
      try {
        const [d, p] = await Promise.all([
          axiosInstance.get(`/api/discounts/business/${businessId}`),
          getProductsByBusiness(businessId),
        ]);
        if (cancelled) return;
        setDiscounts(d.data);
        setProducts(p.data);
      } catch (err) {
        console.error("Error loading discounts:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const setField = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const openNew = () => {
    setForm(emptyForm());
    setSearch("");
    setError("");
    setEditingId("new");
  };

  const openEdit = (d) => {
    setForm({
      name: d.name,
      type: d.type,
      value: String(d.value),
      appliesTo: d.appliesTo,
      productIds: (d.productIds || []).map(String),
      startDate: ymdWAT(d.startsAt),
      endDate: ymdWAT(d.endsAt),
    });
    setSearch("");
    setError("");
    setEditingId(d._id);
  };

  const closeForm = () => {
    setEditingId(null);
    setError("");
  };

  const toggleProduct = (id) =>
    setForm((f) => ({
      ...f,
      productIds: f.productIds.includes(id) ? f.productIds.filter((x) => x !== id) : [...f.productIds, id],
    }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = { ...form, value: Number(form.value) };
      if (editingId === "new") {
        await axiosInstance.post("/api/discounts", { businessId, ...payload });
      } else {
        await axiosInstance.patch(`/api/discounts/${editingId}`, payload);
      }
      await loadDiscounts();
      closeForm();
      notify({ title: "Discount saved", message: "Shoppers will see it on your products while it is running.", tone: "success" });
    } catch (err) {
      setError(errorMessage(err, "Could not save the discount. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (d, status) => {
    if (status === "ended") {
      const ok = await confirm({
        title: "End this discount?",
        message: `"${d.name}" will stop straight away and can't be turned back on. You can always make a new one.`,
        confirmLabel: "End discount",
        tone: "danger",
      });
      if (!ok) return;
    }
    try {
      await axiosInstance.patch(`/api/discounts/${d._id}`, { status });
      await loadDiscounts();
    } catch (err) {
      notify({ title: "Could not update the discount", message: errorMessage(err, "Please try again."), tone: "error" });
    }
  };

  const shownProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
  }, [products, search]);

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
          <h2 className="text-xl font-bold text-gray-900">Discounts</h2>
          <p className="mt-1 text-sm text-gray-500">
            Run a sale, like a festive sale, on your whole store or on products you choose. Shoppers see the new price,
            the old price crossed out and a small discount badge. You set the amount and the dates.
          </p>
        </div>
        {editingId === null && (
          <button
            onClick={openNew}
            className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition"
          >
            New discount
          </button>
        )}
      </div>

      {editingId !== null && (
        <form onSubmit={save} className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="font-semibold text-gray-900">{editingId === "new" ? "New discount" : "Edit discount"}</h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              className={inputClass}
              value={form.name}
              maxLength={60}
              placeholder="Festive sale"
              onChange={(e) => setField("name", e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
              <select className={inputClass} value={form.type} onChange={(e) => setField("type", e.target.value)}>
                <option value="percent">Percentage off</option>
                <option value="fixed">Naira off each item</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {form.type === "percent" ? "Percentage (1 to 90)" : "Naira off each item"}
              </label>
              <input
                className={inputClass}
                inputMode="numeric"
                value={form.value}
                placeholder={form.type === "percent" ? "10" : "500"}
                onChange={(e) => setField("value", e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          </div>
          {exampleText(form.type, form.value) && <p className="text-xs text-gray-500">{exampleText(form.type, form.value)}</p>}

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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Applies to</label>
            <select className={inputClass} value={form.appliesTo} onChange={(e) => setField("appliesTo", e.target.value)}>
              <option value="all">All products in my store</option>
              <option value="selected">Only products I choose</option>
            </select>
          </div>

          {form.appliesTo === "selected" && (
            <div>
              <input
                className={`${inputClass} mb-2`}
                placeholder="Search your products"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="max-h-56 overflow-y-auto border border-gray-100 rounded-xl divide-y divide-gray-50">
                {shownProducts.length === 0 && <p className="p-3 text-sm text-gray-500">No products found.</p>}
                {shownProducts.map((p) => (
                  <label key={p._id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={form.productIds.includes(p._id)}
                      onChange={() => toggleProduct(p._id)}
                      className="accent-green-600"
                    />
                    <span className="flex-1 min-w-0 break-words">{p.name}</span>
                    <span className="text-gray-500 shrink-0">{formatNaira(p.price)}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-gray-500">{form.productIds.length} chosen</p>
            </div>
          )}

          <p className="text-xs text-gray-500">
            If a product is in more than one running discount, shoppers get the biggest one. Discounts are never added
            together, and delivery fees are never discounted.
          </p>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save discount"}
            </button>
            <button type="button" onClick={closeForm} className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
          </div>
        </form>
      )}

      {discounts.length === 0 && editingId === null ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <Tag className="mx-auto text-gray-300 mb-3" size={40} />
          <h3 className="text-lg font-medium text-gray-900">No discounts yet</h3>
          <p className="mt-1 text-sm text-gray-500">Make your first sale and shoppers will see it on your products.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {discounts.map((d) => {
            const state = STATE_STYLES[d.state] || STATE_STYLES.ended;
            const locked = d.status === "ended";
            return (
              <div key={d._id} className="bg-white border border-gray-100 rounded-2xl p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 break-words">{d.name}</p>
                    <p className="text-sm text-gray-700 mt-0.5">
                      {amountText(d, d.type === "fixed" ? " each item" : "")}
                      {" on "}
                      {d.appliesTo === "all" ? "all products" : `${d.productCount} chosen product${d.productCount === 1 ? "" : "s"}`}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">{dateRangeText(d)}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${state.className}`}>{state.label}</span>
                </div>
                {!locked && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button onClick={() => openEdit(d)} className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50">
                      Edit
                    </button>
                    {d.status === "paused" ? (
                      <button onClick={() => changeStatus(d, "active")} className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50">
                        Resume
                      </button>
                    ) : (
                      <button onClick={() => changeStatus(d, "paused")} className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50">
                        Pause
                      </button>
                    )}
                    <button onClick={() => changeStatus(d, "ended")} className="px-3 py-1.5 border border-red-200 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50">
                      End
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default VendorDiscountsTab;