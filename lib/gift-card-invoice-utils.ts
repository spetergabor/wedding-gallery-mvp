export const GIFT_CARD_INVOICE_DUE_DAYS = 5;

type GiftCardInvoiceAddressSource = {
  deliveryMethod: string;
  deliveryAddress: string | null;
  deliveryAddressLine1: string | null;
  deliveryPostalCode: string | null;
  deliveryCity: string | null;
  deliveryCountry: string | null;
};

function normalizedDeliveryMethod(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function giftCardUsesPostalDelivery(deliveryMethod: string) {
  const method = normalizedDeliveryMethod(deliveryMethod);

  return ["post", "versand", "shipping", "posta"].some((marker) => method.includes(marker));
}

function legacyAddressParts(deliveryAddress: string | null) {
  if (!deliveryAddress) return { addressLine1: null, postalCode: null, city: null };
  const parts = deliveryAddress.split(",").map((part) => part.trim()).filter(Boolean);
  const locality = parts.at(-1) ?? "";
  const localityMatch = locality.match(/^(\d{4,10})\s+(.+)$/);
  if (!localityMatch) {
    return { addressLine1: deliveryAddress, postalCode: null, city: null };
  }
  return {
    addressLine1: parts.slice(0, -1).join(", ") || null,
    postalCode: localityMatch[1] ?? null,
    city: localityMatch[2] ?? null
  };
}

export function giftCardInvoiceAddress(order: GiftCardInvoiceAddressSource) {
  if (!giftCardUsesPostalDelivery(order.deliveryMethod)) {
    return { addressLine1: null, postalCode: null, city: null, country: null };
  }

  const fallbackAddress = legacyAddressParts(order.deliveryAddress);
  return {
    addressLine1: order.deliveryAddressLine1 || fallbackAddress.addressLine1,
    postalCode: order.deliveryPostalCode || fallbackAddress.postalCode,
    city: order.deliveryCity || fallbackAddress.city,
    country: order.deliveryCountry || "Österreich"
  };
}

export function giftCardInvoiceDueDate(issueDate: Date) {
  const dueDate = new Date(issueDate);
  dueDate.setUTCDate(dueDate.getUTCDate() + GIFT_CARD_INVOICE_DUE_DAYS);
  return dueDate;
}
