import Link from "next/link";
import { ArrowRight, CheckCircle2, ExternalLink, ImagePlus, Images, MessageSquare, Plus, Upload, X } from "lucide-react";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { deleteAlbumDesignAction } from "@/lib/album-design-actions";
import { deleteAlbumReviewAction } from "@/lib/album-review-actions";
import type { AlbumCollectionView } from "@/components/album-collection-tabs";

type AlbumDashboardDesign = {
  id: string;
  title: string;
  status: string;
  spreads: Array<{
    id: string;
    items: Array<unknown>;
  }>;
};

type AlbumDashboardReview = {
  id: string;
  customerId: string;
  title: string;
  status: string;
  accessToken: string;
  spreads: Array<{
    id: string;
    approvedAt: Date | null;
    comments: Array<{ id: string }>;
  }>;
};

const designStatusLabels: Record<string, string> = {
  draft: "Tervezés alatt",
  ready: "Exportálható",
  exported: "Ellenőrző készült",
  archived: "Archivált"
};

const reviewStatusLabels: Record<string, string> = {
  draft: "Előkészítés",
  ready: "Ellenőrzésre kész",
  in_review: "Ügyfél ellenőrzi",
  changes_requested: "Módosításokat kért",
  approved: "Jóváhagyva",
  archived: "Archivált"
};

const designStatusClasses: Record<string, string> = {
  draft: "bg-brass/10 text-brass",
  ready: "bg-sage/12 text-sage",
  exported: "bg-ink/8 text-ink",
  archived: "bg-ink/5 text-graphite"
};

const reviewStatusClasses: Record<string, string> = {
  draft: "bg-ink/5 text-graphite",
  ready: "bg-brass/10 text-brass",
  in_review: "bg-ink text-white",
  changes_requested: "bg-amber-50 text-amber-700",
  approved: "bg-sage/12 text-sage",
  archived: "bg-ink/5 text-graphite"
};

function albumWorkflowHref(customerId: string | null | undefined, params: Record<string, string>) {
  const searchParams = new URLSearchParams(customerId ? { tab: "album", ...params } : params);
  return customerId ? `/admin/clients/${customerId}?${searchParams.toString()}` : `/admin/albums?${searchParams.toString()}`;
}

export function AlbumOverviewDashboard({
  customerId,
  activeView,
  designs,
  reviews
}: {
  customerId?: string | null;
  activeView: AlbumCollectionView;
  designs: AlbumDashboardDesign[];
  reviews: AlbumDashboardReview[];
}) {
  const isDesignView = activeView === "designs";
  const hasItems = isDesignView ? designs.length > 0 : reviews.length > 0;
  const createHref = isDesignView
    ? albumWorkflowHref(customerId, { albumMode: "editor", albumWorkspace: "new", albumView: "designs" })
    : albumWorkflowHref(customerId, { albumMode: "upload", albumView: "reviews" });
  const HeaderIcon = isDesignView ? Images : MessageSquare;

  return (
    <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-soft">
      <div className="flex flex-col justify-between gap-4 border-b border-ink/10 pb-5 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-brass">
            <HeaderIcon size={15} />
            {isDesignView ? "Albumtervek" : "Ügyfél-előnézetek"}
          </div>
          <h2 className="mt-2 text-xl font-semibold text-ink">
            {isDesignView ? "Szerkeszthető albumtervek" : "Ügyfélnek küldött előnézetek"}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-graphite/70">
            {isDesignView
              ? "Innen folytatod az albumok szerkesztését, vagy új albumtervet indítasz saját képekből, galériából vagy kedvenclistából."
              : "Itt követed a kiküldött albumverziókat, az ügyfél visszajelzéseit és a jóváhagyás állapotát."}
          </p>
        </div>
        <Link
          href={createHref}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-white transition hover:bg-ink/90"
        >
          {isDesignView ? <Plus size={16} /> : <Upload size={16} />}
          {isDesignView ? "Új album" : "Új külső ellenőrző"}
        </Link>
      </div>

      {!hasItems ? (
        <div className="mt-5 rounded-md border border-dashed border-ink/15 bg-paper px-4 py-5">
          <p className="text-sm font-medium text-ink">
            {isDesignView
              ? customerId
                ? "Még nincs szerkeszthető albumterv ehhez az ügyfélhez."
                : "Még nincs szerkeszthető albumterv."
              : customerId
                ? "Még nincs ügyfél-előnézet ehhez az ügyfélhez."
                : "Még nincs ügyfélnek küldött előnézet."}
          </p>
          <p className="mt-1 text-sm text-graphite/70">
            {isDesignView
              ? "Indíts új albumot, majd szerkeszd az oldalpárokat a teljes munkanézetben."
              : "Az albumtervből készített vagy külső programból feltöltött előnézetek itt jelennek meg."}
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-graphite/55">
                {isDesignView ? "Mentett munkák" : "Kiküldött verziók"}
              </p>
              <h3 className="mt-1 text-base font-semibold text-ink">
                {isDesignView ? `${designs.length} albumterv` : `${reviews.length} előnézet`}
              </h3>
            </div>
            <p className="text-sm text-graphite/60">
              {isDesignView ? "A szerkesztés az album teljes munkanézetében nyílik meg." : "A legújabb előnézetek jelennek meg elöl."}
            </p>
          </div>
          <div className="grid gap-3">
            {isDesignView ? designs.map((design) => {
              const usedImages = design.spreads.reduce((total, spread) => total + spread.items.length, 0);

              return (
                <div
                  key={design.id}
                  className="rounded-lg border border-ink/10 bg-white p-4 shadow-[0_1px_0_rgba(17,17,17,0.03)] transition hover:border-ink/25"
                >
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-brass/10 px-2.5 py-1 text-xs font-medium text-brass">Online album</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${designStatusClasses[design.status] ?? "bg-ink/5 text-graphite"}`}>
                          {designStatusLabels[design.status] ?? design.status}
                        </span>
                      </div>
                      <h3 className="mt-3 truncate text-lg font-semibold text-ink">{design.title}</h3>
                      <p className="mt-1 text-sm text-graphite/70">
                        {design.spreads.length} oldalpár · {usedImages} kép használva
                      </p>
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        <div className="rounded-md bg-paper px-3 py-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite/55">
                            <Images size={13} />
                            Oldalpár
                          </p>
                          <p className="mt-1 text-sm font-semibold text-ink">{design.spreads.length}</p>
                        </div>
                        <div className="rounded-md bg-paper px-3 py-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite/55">
                            <ImagePlus size={13} />
                            Kép
                          </p>
                          <p className="mt-1 text-sm font-semibold text-ink">{usedImages}</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:justify-end">
                      <Link
                        href={albumWorkflowHref(customerId, {
                          albumMode: "editor",
                          albumWorkspace: "projects",
                          albumDesignId: design.id,
                          albumEditor: "1",
                          albumView: "designs"
                        })}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-ink px-4 text-sm font-medium text-white transition hover:bg-ink/90"
                      >
                        Szerkesztés
                        <ArrowRight size={14} />
                      </Link>
                      <form action={deleteAlbumDesignAction.bind(null, customerId ?? null, design.id)}>
                        <ConfirmSubmitButton
                          message="Biztosan törlöd ezt az online albumot? Az összes hozzá tartozó tervezett oldalpár is törlődik."
                          variant="danger"
                          className="flex size-10 items-center justify-center p-0"
                          title="Online album törlése"
                          aria-label="Online album törlése"
                        >
                          <X size={17} />
                        </ConfirmSubmitButton>
                      </form>
                    </div>
                  </div>
                </div>
              );
            }) : reviews.map((review) => {
              const approvedCount = review.spreads.filter(
                (spread) => spread.approvedAt && spread.comments.length === 0,
              ).length;
              const commentCount = review.spreads.reduce((total, spread) => total + spread.comments.length, 0);
              const approvedPercent = review.spreads.length > 0 ? Math.round((approvedCount / review.spreads.length) * 100) : 0;

              return (
                <div key={review.id} className="rounded-lg border border-ink/10 bg-white p-4 shadow-[0_1px_0_rgba(17,17,17,0.03)]">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-ink px-2.5 py-1 text-xs font-medium text-white">Ügyfél-előnézet</span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${reviewStatusClasses[review.status] ?? "bg-ink/5 text-graphite"}`}>
                          {reviewStatusLabels[review.status] ?? review.status}
                        </span>
                      </div>
                      <h3 className="mt-3 truncate text-lg font-semibold text-ink">{review.title}</h3>
                      <p className="mt-1 text-sm text-graphite/70">
                        {review.spreads.length} oldalpár · {approvedCount}/{review.spreads.length} rendben · {commentCount} címke
                      </p>
                      <div className="mt-4 grid gap-2 sm:grid-cols-3">
                        <div className="rounded-md bg-paper px-3 py-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite/55">
                            <Images size={13} />
                            Oldalpár
                          </p>
                          <p className="mt-1 text-sm font-semibold text-ink">{review.spreads.length}</p>
                        </div>
                        <div className="rounded-md bg-paper px-3 py-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite/55">
                            <CheckCircle2 size={13} />
                            Rendben
                          </p>
                          <p className="mt-1 text-sm font-semibold text-ink">{approvedCount}/{review.spreads.length}</p>
                        </div>
                        <div className="rounded-md bg-paper px-3 py-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite/55">
                            <MessageSquare size={13} />
                            Címke
                          </p>
                          <p className="mt-1 text-sm font-semibold text-ink">{commentCount}</p>
                        </div>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between gap-3 text-xs font-medium text-graphite/65">
                          <span>Jóváhagyás</span>
                          <span>{approvedPercent}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper">
                          <div className="h-full rounded-full bg-sage transition-all" style={{ width: `${approvedPercent}%` }} />
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <a
                        href={`/album/${review.accessToken}`}
                        target="_blank"
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-ink/15 bg-white px-4 text-sm font-medium text-ink transition hover:border-ink/30"
                      >
                        <ExternalLink size={14} />
                        Ügyfél link
                      </a>
                      <Link
                        href={`${albumWorkflowHref(customerId, { albumMode: "upload", albumView: "reviews" })}#album-review-${review.id}`}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-ink px-4 text-sm font-medium text-white transition hover:bg-ink/90"
                      >
                        Kezelés
                        <ArrowRight size={14} />
                      </Link>
                      <form action={deleteAlbumReviewAction.bind(null, customerId ?? review.customerId, review.id)}>
                        <ConfirmSubmitButton
                          message="Biztosan törlöd ezt az album ellenőrzőt? Az összes oldalpár és ügyfél címke is törlődik."
                          variant="danger"
                          className="flex size-10 items-center justify-center p-0"
                          title="Album ellenőrző törlése"
                          aria-label="Album ellenőrző törlése"
                        >
                          <X size={17} />
                        </ConfirmSubmitButton>
                      </form>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
