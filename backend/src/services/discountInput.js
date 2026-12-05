// Checking what a vendor types into the Discounts and Promo codes forms.
// Pure functions (no database) so the rules are easy to test. Messages are
// written for the vendor to read.
import mongoose from "mongoose";
import { MAX_PERCENT, normalizeCode, startOfDayWAT, endOfDayWAT } from "./pricing.js";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
export const CODE_PATTERN = /^[A-Z0-9_-]{3,20}$/;

// "2026-12-25" in, exact start and end moments out (Nigerian time, whole days).
export function parseWindow({ startDate, endDate }) {
  if (!YMD.test(String(startDate || "")) || !YMD.test(String(endDate || ""))) {
    return { error: "Choose a start date and an end date." };
  }
  const startsAt = startOfDayWAT(startDate);
  const endsAt = endOfDayWAT(endDate);
  // JavaScript quietly turns 31 February into 3 March, so check each date
  // comes back as the same calendar day.
  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    toYmdWAT(startsAt) !== startDate ||
    toYmdWAT(endsAt) !== endDate
  ) {
    return { error: "One of the dates is not a real date." };
  }
  if (endsAt <= startsAt) return { error: "The end date can't be before the start date." };
  return { startsAt, endsAt };
}

// The calendar date (YYYY-MM-DD) of a stored moment, in Nigerian time.
export const toYmdWAT = (date) => new Date(new Date(date).getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);

// What the vendor sees: running, scheduled, expired, paused or ended.
export function stateOf(item, now = new Date()) {
  if (item.status === "paused") return "paused";
  if (item.status === "ended") return "ended";
  const t = new Date(now).getTime();
  if (t < new Date(item.startsAt).getTime()) return "scheduled";
  if (t > new Date(item.endsAt).getTime()) return "expired";
  return "running";
}

function checkValue(type, rawValue) {
  const value = Number(rawValue);
  if (type === "percent") {
    if (!Number.isInteger(value) || value < 1 || value > MAX_PERCENT) {
      return { error: `Enter a percentage between 1 and ${MAX_PERCENT}.` };
    }
  } else if (!Number.isInteger(value) || value < 1) {
    return { error: "Enter a whole naira amount, like 500." };
  }
  return { value };
}

const pickType = (t) => (t === "fixed" ? "fixed" : "percent");

export function cleanDiscountInput(input = {}) {
  const name = String(input.name || "").trim();
  if (!name) return { error: "Give the discount a name, like Festive sale." };
  if (name.length > 60) return { error: "Keep the name under 60 characters." };

  const type = pickType(input.type);
  const v = checkValue(type, input.value);
  if (v.error) return v;

  const appliesTo = input.appliesTo === "selected" ? "selected" : "all";
  let productIds = [];
  if (appliesTo === "selected") {
    const raw = Array.isArray(input.productIds) ? input.productIds.map(String) : [];
    if (raw.some((id) => !mongoose.isValidObjectId(id))) return { error: "One of the chosen products is not valid." };
    productIds = [...new Set(raw)];
    if (productIds.length === 0) return { error: "Choose at least one product, or apply it to the whole store." };
    if (productIds.length > 500) return { error: "That is too many products for one discount." };
  }

  const w = parseWindow(input);
  if (w.error) return w;

  return { data: { name, type, value: v.value, appliesTo, productIds, startsAt: w.startsAt, endsAt: w.endsAt } };
}

export function cleanCodeInput(input = {}) {
  const code = normalizeCode(input.code);
  if (!CODE_PATTERN.test(code)) return { error: "Use 3 to 20 letters, numbers, - or _ for the code (no spaces)." };

  const type = pickType(input.type);
  const v = checkValue(type, input.value);
  if (v.error) return v;

  const maxUses = Number(input.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 1000000) {
    return { error: "Enter how many times the code can be used in total (at least 1)." };
  }

  const minOrder = input.minOrder === undefined || input.minOrder === "" || input.minOrder === null ? 0 : Number(input.minOrder);
  if (!Number.isInteger(minOrder) || minOrder < 0) return { error: "The minimum order must be a whole naira amount, or left empty." };

  const w = parseWindow(input);
  if (w.error) return w;

  return { data: { code, type, value: v.value, maxUses, minOrder, startsAt: w.startsAt, endsAt: w.endsAt } };
}