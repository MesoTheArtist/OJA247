import test from "node:test";
import assert from "node:assert/strict";
import { PRODUCT_STORE_FIELDS, PRODUCT_PAGE_STORE_FIELDS } from "../src/services/productStoreFields.js";

const fields = (s) => s.split(/\s+/).filter(Boolean);

test("every product carries the store's name, readable link and rating", () => {
  for (const f of ["name", "slug", "logo", "location", "rating", "reviewCount"]) {
    assert.ok(fields(PRODUCT_STORE_FIELDS).includes(f), `missing ${f}`);
  }
});

test("only public store fields go out with a product", () => {
  const privateOnes = [
    "subscriptionStatus",
    "subscriptionAuthorizationCode",
    "subscriptionCustomerCode",
    "contactKey",
    "ownerEmailKey",
    "pointsBalance",
    "referralCode",
    "referredByCode",
    "trialEndsAt",
    "visibilityExempt",
    "grandfatherExemptUntil",
  ];
  for (const f of [...fields(PRODUCT_STORE_FIELDS), ...fields(PRODUCT_PAGE_STORE_FIELDS)]) {
    assert.ok(!privateOnes.includes(f), `${f} must not be sent with a product`);
  }
});

test("only the product page also gets the contact line", () => {
  assert.ok(fields(PRODUCT_PAGE_STORE_FIELDS).includes("contact"));
  assert.ok(!fields(PRODUCT_STORE_FIELDS).includes("contact"));
});