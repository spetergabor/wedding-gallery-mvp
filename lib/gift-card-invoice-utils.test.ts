import assert from "node:assert/strict";
import test from "node:test";
import {
  GIFT_CARD_INVOICE_DUE_DAYS,
  giftCardInvoiceAddress,
  giftCardInvoiceDueDate,
  giftCardUsesPostalDelivery
} from "./gift-card-invoice-utils";

test("recognizes postal delivery methods in supported languages", () => {
  for (const method of ["Per Post", "Postversand", "Versand", "Shipping", "Postán kérem", "Küldés postán"]) {
    assert.equal(giftCardUsesPostalDelivery(method), true, method);
  }
  for (const method of ["Persönliche Abholung", "Személyes átvétel", "Abholung", "Korábbi nyilvántartás"]) {
    assert.equal(giftCardUsesPostalDelivery(method), false, method);
  }
});

test("uses the delivery address only for postal orders", () => {
  const order = {
    deliveryMethod: "Per Post",
    deliveryAddress: "Musterstraße 1, 8010 Graz",
    deliveryAddressLine1: null,
    deliveryPostalCode: null,
    deliveryCity: null,
    deliveryCountry: "Österreich"
  };

  assert.deepEqual(giftCardInvoiceAddress(order), {
    addressLine1: "Musterstraße 1",
    postalCode: "8010",
    city: "Graz",
    country: "Österreich"
  });
  assert.deepEqual(giftCardInvoiceAddress({ ...order, deliveryMethod: "Persönliche Abholung" }), {
    addressLine1: null,
    postalCode: null,
    city: null,
    country: null
  });
});

test("sets a five-day payment deadline", () => {
  assert.equal(GIFT_CARD_INVOICE_DUE_DAYS, 5);
  assert.equal(giftCardInvoiceDueDate(new Date("2026-12-01T12:00:00.000Z")).toISOString(), "2026-12-06T12:00:00.000Z");
});
