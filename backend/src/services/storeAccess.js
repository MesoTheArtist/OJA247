// Who may manage a store: its own owner, or an admin.
export function canManageBusiness(user, businessId) {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!user.businessId || !businessId) return false;
  return user.businessId.toString() === String(businessId);
}