import test from "node:test";
import assert from "node:assert/strict";
import { canManageBusiness } from "../src/services/storeAccess.js";

const STORE = "665f1c2e8a1b2c3d4e5f6a7b";
const OTHER = "665f1c2e8a1b2c3d4e5f6a7c";

test("a vendor can manage their own store", () => {
  assert.equal(canManageBusiness({ role: "vendor", businessId: STORE }, STORE), true);
});

test("an id object that prints as the store id counts as the same store", () => {
  const asObjectId = { toString: () => STORE };
  assert.equal(canManageBusiness({ role: "vendor", businessId: asObjectId }, STORE), true);
  assert.equal(canManageBusiness({ role: "vendor", businessId: STORE }, asObjectId), true);
});

test("a vendor cannot manage another store", () => {
  assert.equal(canManageBusiness({ role: "vendor", businessId: STORE }, OTHER), false);
});

test("an admin can manage any store", () => {
  assert.equal(canManageBusiness({ role: "admin" }, OTHER), true);
});

test("someone with no store, or nobody at all, can manage nothing", () => {
  assert.equal(canManageBusiness({ role: "vendor" }, STORE), false);
  assert.equal(canManageBusiness({ role: "vendor", businessId: STORE }, undefined), false);
  assert.equal(canManageBusiness(undefined, STORE), false);
});