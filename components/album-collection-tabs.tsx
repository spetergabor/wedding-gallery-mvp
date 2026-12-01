import Link from "next/link";
import { Images, MessageSquare } from "lucide-react";

export type AlbumCollectionView = "designs" | "reviews";

function collectionHref(
  customerId: string | null | undefined,
  view: AlbumCollectionView,
) {
  if (customerId) {
    return `/admin/clients/${customerId}?tab=album&albumView=${view}`;
  }

  return `/admin/albums?albumView=${view}`;
}

const views: Array<{
  key: AlbumCollectionView;
  label: string;
  description: string;
  icon: typeof Images;
}> = [
  {
    key: "designs",
    label: "Albumtervek",
    description: "Szerkeszthető munkák",
    icon: Images,
  },
  {
    key: "reviews",
    label: "Ügyfél-előnézetek",
    description: "Kiküldött ellenőrzők",
    icon: MessageSquare,
  },
];

export function AlbumCollectionTabs({
  customerId,
  activeView,
  designCount,
  reviewCount,
}: {
  customerId?: string | null;
  activeView: AlbumCollectionView;
  designCount: number;
  reviewCount: number;
}) {
  const counts: Record<AlbumCollectionView, number> = {
    designs: designCount,
    reviews: reviewCount,
  };

  return (
    <nav
      aria-label="Album munkafolyamatok"
      className="mb-5 grid gap-2 rounded-lg border border-ink/10 bg-white p-2 shadow-soft sm:grid-cols-2"
    >
      {views.map((view) => {
        const Icon = view.icon;
        const active = view.key === activeView;

        return (
          <Link
            key={view.key}
            href={collectionHref(customerId, view.key)}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-16 items-center gap-3 rounded-md px-4 py-3 transition ${
              active
                ? "bg-ink text-white"
                : "text-graphite hover:bg-paper hover:text-ink"
            }`}
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-md ${active ? "bg-white/10" : "bg-paper text-ink"}`}
            >
              <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold">
                {view.label}
                <span
                  className={`inline-flex min-w-6 justify-center rounded-full px-2 py-0.5 text-xs ${active ? "bg-white/10 text-white" : "bg-ink/5 text-graphite"}`}
                >
                  {counts[view.key]}
                </span>
              </span>
              <span
                className={`mt-0.5 block text-xs ${active ? "text-white/60" : "text-graphite/55"}`}
              >
                {view.description}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
