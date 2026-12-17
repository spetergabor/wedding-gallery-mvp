import assert from "node:assert/strict";
import test from "node:test";
import { isMiniSessionCustomerBooking } from "../mini-sessions";

test("cancelling and rebooking a slot counts only the replacement", () => {
  const original = { source: "client", status: "booked" };
  const rows = [original, { source: "blocked", status: "booked" }];
  const count = () => rows.filter(isMiniSessionCustomerBooking).length;
  assert.equal(count(), 1);
  original.status = "cancelled";
  assert.equal(count(), 0);
  rows.push({ source: "manual", status: "booked" });
  assert.equal(count(), 1);
  assert.equal(rows[0].status, "cancelled");
});

test("event totals preserve past bookings and exclude cancellations from every source", () => {
  for (const source of ["client", "manual", "walk_in"]) {
    for (const status of ["booked", "completed", "no_show"]) {
      assert.equal(isMiniSessionCustomerBooking({ source, status }), true);
    }
    assert.equal(isMiniSessionCustomerBooking({ source, status: "cancelled" }), false);
  }
  assert.equal(isMiniSessionCustomerBooking({ source: "blocked", status: "cancelled" }), false);
});
