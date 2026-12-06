import Link from "next/link";
import { Bell, CalendarCheck, Camera, CheckCheck, CircleAlert, Gift, Heart } from "lucide-react";
import { AdminShell } from "@/components/admin-shell";
import { markAllNotificationsReadAction } from "@/lib/admin-notification-actions";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { notificationWhere, ownerAdminId } from "@/lib/admin-scope";
import { APP_TIME_ZONE } from "@/lib/date-format";
import { FormSubmitButton } from "@/components/form-submit-button";
import {
  ADMIN_NOTIFICATION_CATEGORIES,
  adminNotificationCategory,
  galleryIdFromNotificationHref,
  isAdminNotificationCategory,
  type AdminNotificationCategory,
  type FilterableAdminNotificationCategory
} from "@/lib/admin-notification-categories";

const CATEGORY_META: Record<
  FilterableAdminNotificationCategory,
  { label: string; icon: typeof Bell; iconClass: string; badgeClass: string }
> = {
  bookings: {
    label: "Foglalás",
    icon: CalendarCheck,
    iconClass: "bg-sky-50 text-sky-700",
    badgeClass: "bg-sky-50 text-sky-700"
  },
  gift_cards: {
    label: "Kártyarendelés",
    icon: Gift,
    iconClass: "bg-amber-50 text-amber-700",
    badgeClass: "bg-amber-50 text-amber-700"
  },
  wedding: {
    label: "Esküvői ügyfél",
    icon: Heart,
    iconClass: "bg-rose-50 text-rose-700",
    badgeClass: "bg-rose-50 text-rose-700"
  },
  mini_sessions: {
    label: "Mini fotózás",
    icon: Camera,
    iconClass: "bg-emerald-50 text-emerald-700",
    badgeClass: "bg-emerald-50 text-emerald-700"
  },
  system: {
    label: "Rendszer",
    icon: CircleAlert,
    iconClass: "bg-violet-50 text-violet-700",
    badgeClass: "bg-violet-50 text-violet-700"
  }
};

export default async function AdminNotificationsPage({
  searchParams
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const admin = await requireAdmin();
  const adminNotificationWhere = notificationWhere(admin);
  const query = await searchParams;
  const selectedCategory: AdminNotificationCategory = isAdminNotificationCategory(query.category)
    ? query.category
    : "all";

  const [unreadCount, notifications] = await Promise.all([
    prisma.adminNotification.count({ where: { ...adminNotificationWhere, readAt: null } }),
    prisma.adminNotification.findMany({
      where: adminNotificationWhere,
      orderBy: { createdAt: "desc" },
      take: 250
    })
  ]);

  const galleryIds = Array.from(
    new Set(notifications.map((notification) => galleryIdFromNotificationHref(notification.href)).filter(Boolean))
  ) as string[];
  const miniSessionGalleries = galleryIds.length
    ? await prisma.gallery.findMany({
        where: {
          id: { in: galleryIds },
          adminId: ownerAdminId(admin),
          OR: [
            { miniSessionProofingBooking: { isNot: null } },
            { miniSessionFinalBooking: { isNot: null } }
          ]
        },
        select: { id: true }
      })
    : [];
  const miniSessionGalleryIds = new Set(miniSessionGalleries.map((gallery) => gallery.id));
  const categorizedNotifications = notifications.map((notification) => ({
    ...notification,
    category: adminNotificationCategory({
      type: notification.type,
      href: notification.href,
      miniSessionGalleryIds
    })
  }));
  const categoryCounts = Object.fromEntries(
    ADMIN_NOTIFICATION_CATEGORIES.map((category) => [
      category.key,
      category.key === "all"
        ? categorizedNotifications.length
        : categorizedNotifications.filter((notification) => notification.category === category.key).length
    ])
  ) as Record<AdminNotificationCategory, number>;
  const visibleNotifications = categorizedNotifications
    .filter((notification) => selectedCategory === "all" || notification.category === selectedCategory)
    .slice(0, 50);

  return (
    <AdminShell>
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-graphite/60">Admin</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">Értesítések</h1>
          <p className="mt-3 text-graphite/70">Ügyfél aktivitások, szerződések és rendszerfolyamatok admin jelzései.</p>
        </div>
        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <FormSubmitButton variant="secondary" pendingLabel="Frissítés...">
              <CheckCheck size={16} />
              Összes olvasottnak
            </FormSubmitButton>
          </form>
        ) : null}
      </div>

      <nav aria-label="Értesítési kategóriák" className="mb-5 overflow-x-auto pb-1">
        <div className="flex min-w-max gap-2">
          {ADMIN_NOTIFICATION_CATEGORIES.map((category) => {
            const active = selectedCategory === category.key;
            return (
              <Link
                key={category.key}
                href={category.key === "all" ? "/admin/notifications" : `/admin/notifications?category=${category.key}`}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-ink/10 bg-white text-graphite hover:border-ink/25 hover:text-ink"
                }`}
              >
                {category.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    active ? "bg-white/15 text-white" : "bg-paper text-graphite/70"
                  }`}
                >
                  {categoryCounts[category.key]}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <section className="rounded-md border border-ink/10 bg-white">
        <div className="divide-y divide-ink/10">
          {visibleNotifications.map((notification) => {
            const categoryMeta = CATEGORY_META[notification.category];
            const CategoryIcon = categoryMeta.icon;
            const content = (
              <>
                <span className={`mt-1 flex size-10 shrink-0 items-center justify-center rounded-md ${categoryMeta.iconClass}`}>
                  <CategoryIcon size={18} />
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{notification.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${categoryMeta.badgeClass}`}>
                      {categoryMeta.label}
                    </span>
                    {!notification.readAt ? <span className="rounded-full bg-brass/15 px-2 py-0.5 text-xs font-medium text-brass">Új</span> : null}
                  </span>
                  <span className="mt-1 block text-sm text-graphite/70">{notification.message}</span>
                  <span className="mt-2 block text-xs text-graphite/60">
                    {notification.createdAt.toLocaleString("hu-HU", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: APP_TIME_ZONE
                    })}
                  </span>
                </span>
              </>
            );

            return notification.href ? (
              <Link key={notification.id} href={notification.href} className="flex items-start gap-4 px-5 py-4 hover:bg-ink/[0.03]">
                {content}
              </Link>
            ) : (
              <div key={notification.id} className="flex items-start gap-4 px-5 py-4">
                {content}
              </div>
            );
          })}
          {visibleNotifications.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-md bg-paper text-graphite">
                <Bell size={20} />
              </div>
              <p className="mt-4 font-medium text-ink">
                {selectedCategory === "all" ? "Még nincs értesítés" : "Ebben a kategóriában nincs értesítés"}
              </p>
              <p className="mt-1 text-sm text-graphite/70">
                {selectedCategory === "all"
                  ? "Ha egy ügyfél aktivitás történik, itt fog megjelenni."
                  : "Válassz másik folyamatfület, vagy térj vissza az összes értesítéshez."}
              </p>
            </div>
          ) : null}
        </div>
      </section>
    </AdminShell>
  );
}
