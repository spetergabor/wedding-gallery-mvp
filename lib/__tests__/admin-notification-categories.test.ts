import assert from "node:assert/strict";
import test from "node:test";
import {
  adminNotificationCategory,
  galleryIdFromNotificationHref,
  isAdminNotificationCategory
} from "../admin-notification-categories";

test("recognizes supported category filters", () => {
  assert.equal(isAdminNotificationCategory("bookings"), true);
  assert.equal(isAdminNotificationCategory("unknown"), false);
});

test("extracts gallery ids only from gallery admin links", () => {
  assert.equal(galleryIdFromNotificationHref("/admin/galleries/gallery-123?tab=proofing"), "gallery-123");
  assert.equal(galleryIdFromNotificationHref("/admin/mini-sessions/session-123"), null);
});

test("sorts the main notification flows", () => {
  assert.equal(adminNotificationCategory({ type: "mini_session_booking" }), "bookings");
  assert.equal(adminNotificationCategory({ type: "gift_card_order" }), "gift_cards");
  assert.equal(adminNotificationCategory({ type: "contract_signed" }), "wedding");
  assert.equal(adminNotificationCategory({ type: "email.bounced" }), "system");
});

test("uses the linked gallery to separate mini session and wedding activity", () => {
  const miniSessionGalleryIds = new Set(["mini-gallery"]);

  assert.equal(
    adminNotificationCategory({
      type: "favorite_list_submitted",
      href: "/admin/galleries/mini-gallery",
      miniSessionGalleryIds
    }),
    "mini_sessions"
  );
  assert.equal(
    adminNotificationCategory({
      type: "gallery_zip_ready",
      href: "/admin/galleries/wedding-gallery",
      miniSessionGalleryIds
    }),
    "wedding"
  );
});
