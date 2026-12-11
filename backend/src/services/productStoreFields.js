// The store details that travel with every product. Public fields only: never
// subscription, referral, points or contact-key data.
export const PRODUCT_STORE_FIELDS = "name slug logo location rating reviewCount deliveryFeeInState deliveryFeeOutState";

// The single product page also shows the store's contact line.
export const PRODUCT_PAGE_STORE_FIELDS = `${PRODUCT_STORE_FIELDS} contact`;