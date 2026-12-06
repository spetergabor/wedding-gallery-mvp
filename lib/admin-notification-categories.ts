export const ADMIN_NOTIFICATION_CATEGORIES = [
  { key: "all", label: "Összes" },
  { key: "bookings", label: "Foglalások" },
  { key: "gift_cards", label: "Kártyarendelések" },
  { key: "wedding", label: "Esküvői ügyfelek" },
  { key: "mini_sessions", label: "Mini fotózás" },
  { key: "system", label: "Rendszer" }
] as const;

export type AdminNotificationCategory = (typeof ADMIN_NOTIFICATION_CATEGORIES)[number]["key"];
export type FilterableAdminNotificationCategory = Exclude<AdminNotificationCategory, "all">;

const BOOKING_TYPES = new Set(["mini_session_booking", "mini_session_cancellation"]);
const WEDDING_TYPES = new Set(["lead_created", "contract_signed", "album_review_submitted"]);
const GALLERY_ACTIVITY_TYPES = new Set([
  "favorite_list_started",
  "favorite_list_submitted",
  "gallery_zip_ready"
]);

export function isAdminNotificationCategory(value: string | undefined): value is AdminNotificationCategory {
  return ADMIN_NOTIFICATION_CATEGORIES.some((category) => category.key === value);
}

export function galleryIdFromNotificationHref(href: string | null | undefined) {
  if (!href) return null;
  return href.match(/^\/admin\/galleries\/([^/?#]+)/)?.[1] || null;
}

export function adminNotificationCategory({
  type,
  href,
  miniSessionGalleryIds
}: {
  type: string;
  href?: string | null;
  miniSessionGalleryIds?: ReadonlySet<string>;
}): FilterableAdminNotificationCategory {
  if (BOOKING_TYPES.has(type)) return "bookings";
  if (type === "gift_card_order") return "gift_cards";
  if (WEDDING_TYPES.has(type)) return "wedding";

  if (GALLERY_ACTIVITY_TYPES.has(type)) {
    const galleryId = galleryIdFromNotificationHref(href);
    return galleryId && miniSessionGalleryIds?.has(galleryId) ? "mini_sessions" : "wedding";
  }

  return "system";
}
