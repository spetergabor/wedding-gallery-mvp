import { notFound } from "next/navigation";
import { unstable_cache } from "next/cache";
import Image from "next/image";
import { Globe2, Instagram, Lock, Mail, type LucideIcon } from "lucide-react";
import { GalleryViewTracker } from "@/components/gallery-view-tracker";
import { FloatingGuestPhotoUploadButton, GuestPhotoUpload, GuestPhotoUploadButton } from "@/components/guest-photo-upload";
import { PublicGallery } from "@/components/public-gallery";
import { SocialShareButtons } from "@/components/social-share-buttons";
import { prisma } from "@/lib/prisma";
import {
  PHOTO_DELIVERY_STAGE_FINAL,
  PHOTO_DELIVERY_STAGE_RAW,
  PROOFING_STATUS_DELIVERED,
  GALLERY_MODE_GUEST,
  isProofingGallery
} from "@/lib/proofing";
import { canViewGallery, getPaidGalleryPurchaseDownloadState, unlockGalleryAction } from "@/lib/public-actions";
import { FormSubmitButton } from "@/components/form-submit-button";
import { dateLocaleForCustomer, normalizeCustomerLanguage } from "@/lib/customer-language";
import { GALLERY_DELIVERY_PAID, galleryDeliveryAllowsDownloads, normalizeGalleryDeliveryMode } from "@/lib/gallery-delivery";
import { isGuestGalleryExpired } from "@/lib/guest-gallery-lifecycle";
import { verifyProofingGalleryAccessToken } from "@/lib/proofing-gallery-access";
import {
  GALLERY_PURCHASE_KIND_PHOTOS,
  GALLERY_PURCHASE_PAID,
  formatGallerySalePrice,
  galleryPurchasePhotoIds
} from "@/lib/gallery-sales";
import { normalizeGallerySalePricingTiers } from "@/lib/gallery-sale-pricing";
import { GALLERY_DESIGN_COVER_STICKY, GALLERY_DESIGN_FULLSCREEN_COVER, normalizeGalleryDesign } from "@/lib/gallery-design";
import {
  galleryHeroTitleSizeClamp,
  galleryBackgroundColorOrDefault,
  galleryBodyFontDefinition,
  galleryBodyTextColorOrDefault,
  galleryTitleFontDefinition,
  normalizeClassicGradientIntensity,
  normalizeGalleryGridGap,
  normalizeGalleryImageRadius,
  normalizeGalleryLogoSize,
  normalizeGalleryTitleSize
} from "@/lib/gallery-appearance";
import { resolveGalleryHeroTextColor } from "@/lib/gallery-hero-contrast";

const GUEST_PHOTO_INITIAL_PAGE_SIZE = 48;
const DEFAULT_PHOTOGRAPHER_WEBSITE_URL = "https://www.hochzeitsfotografgraz.at";
const PUBLIC_GALLERY_PHOTO_SELECT = {
  id: true,
  sectionId: true,
  filename: true,
  imageUrl: true,
  thumbnailUrl: true,
  previewUrl: true,
  mediaType: true,
  imageWidth: true,
  imageHeight: true
} as const;

const PUBLIC_GUEST_PHOTO_SELECT = {
  id: true,
  filename: true,
  imageUrl: true,
  thumbnailUrl: true,
  previewUrl: true,
  imageWidth: true,
  imageHeight: true,
  guestName: true,
  processingStatus: true,
  visibleAt: true,
  createdAt: true
} as const;

const getCachedPublicGalleryPhotos = unstable_cache(
  async (galleryId: string, deliveryStage: string) => {
    return prisma.photo.findMany({
      where: {
        galleryId,
        isClientHidden: false,
        deliveryStage
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: PUBLIC_GALLERY_PHOTO_SELECT
    });
  },
  ["public-gallery-photos-v1"],
  { revalidate: 5 * 60 }
);

function formatEventDate(date: Date | null, language: "de" | "hu") {
  if (!date) {
    return language === "hu" ? "Privát galéria" : "Private Galerie";
  }

  return new Intl.DateTimeFormat(dateLocaleForCustomer(language), {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function mailHref(value: string | null | undefined) {
  const email = value?.trim();

  return email ? `mailto:${email}` : null;
}

function hexToRgb(color: string) {
  const normalizedColor = color.replace("#", "");
  const value = Number.parseInt(normalizedColor, 16);

  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255
  };
}

function rgbaFromHex(color: string, alpha: number) {
  const { r, g, b } = hexToRgb(color);

  return `rgba(${r},${g},${b},${alpha})`;
}

type ContactQuickLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  external?: boolean;
};

export default async function PublicGalleryPage({
  params,
  searchParams
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string; lang?: string; purchase?: string; session_id?: string; proofing?: string }>;
}) {
  const { slug } = await params;
  const flags = await searchParams;
  const galleryAccess = await prisma.gallery.findUnique({
    where: { slug },
    select: {
      id: true,
      adminId: true,
      title: true,
      slug: true,
      password: true,
      isActive: true,
      galleryMode: true,
      proofingStatus: true,
      guestGalleryExpiresAt: true,
      guestGalleryArchivedAt: true,
      customer: {
        select: { preferredLanguage: true }
      }
    }
  });

  if (!galleryAccess || !galleryAccess.isActive || isGuestGalleryExpired(galleryAccess)) {
    notFound();
  }

  const language = normalizeCustomerLanguage(galleryAccess.customer?.preferredLanguage ?? flags.lang);
  const canView = await canViewGallery(slug, galleryAccess.password);

  if (!canView) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper px-5">
        <section className="w-full max-w-md rounded-lg border border-ink/10 bg-white p-7 text-center shadow-soft">
          <div className="mx-auto flex size-12 items-center justify-center rounded-md bg-ink text-white">
            <Lock size={20} />
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-ink">{galleryAccess.title}</h1>
          <p className="mt-2 text-sm text-graphite/70">{language === "hu" ? "Ez a galéria PIN-kóddal védett." : "Diese Galerie ist mit PIN-Code geschützt."}</p>

          {flags.error ? (
            <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {flags.error === "rate"
                ? language === "hu"
                  ? "Túl sok próbálkozás történt. Várj pár percet, és próbáld újra."
                  : "Zu viele Versuche. Bitte warte kurz und versuche es erneut."
                : language === "hu"
                  ? "A PIN-kód nem megfelelő."
                  : "Der PIN-Code ist nicht korrekt."}
            </div>
          ) : null}

          <form action={unlockGalleryAction.bind(null, slug)} className="mt-6 space-y-4">
            <input type="hidden" name="lang" value={language} />
            <input
              name="password"
              type="password"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={language === "hu" ? "PIN-kód" : "PIN-Code"}
              className="h-12 w-full rounded-md border border-ink/15 bg-paper px-3 text-left outline-none transition focus:border-ink/50"
            />
            <FormSubmitButton
              type="submit"
              className="w-full"
              pendingLabel={language === "hu" ? "Megnyitás..." : "Öffnen..."}
            >
              {language === "hu" ? "Galéria megnyitása" : "Galerie öffnen"}
            </FormSubmitButton>
          </form>
        </section>
      </main>
    );
  }

  const proofingGallery = isProofingGallery(galleryAccess.galleryMode);
  const proofingView =
    proofingGallery &&
    verifyProofingGalleryAccessToken(galleryAccess.id, galleryAccess.slug, flags.proofing);
  const publicDeliveryStage =
    proofingView || (proofingGallery && galleryAccess.proofingStatus !== PROOFING_STATUS_DELIVERED)
      ? PHOTO_DELIVERY_STAGE_RAW
      : PHOTO_DELIVERY_STAGE_FINAL;

  const [galleryData, settings, publicGalleryPhotosFromCache] = await Promise.all([
    prisma.gallery.findUnique({
      where: { id: galleryAccess.id },
      select: {
        eventDate: true,
        galleryDesign: true,
        galleryTextColor: true,
        galleryBodyTextColor: true,
        galleryBackgroundColor: true,
        galleryTitleFont: true,
        galleryBodyFont: true,
        galleryTitleSize: true,
        showGalleryLogo: true,
        galleryLogoSize: true,
        classicGradientIntensity: true,
        showContactBox: true,
        deliveryMode: true,
        salePriceCents: true,
        saleUnitPriceCents: true,
        salePricingTiers: true,
        saleCurrency: true,
        proofingStatus: true,
        downloadsEnabled: true,
        guestUploadsEnabled: true,
        guestGalleryRevision: true,
        coverPhotoId: true,
        coverPositionX: true,
        coverPositionY: true,
        publicColumnCount: true,
        publicGridGap: true,
        publicImageRadius: true,
        sections: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { id: true, title: true, slug: true }
        },
        guestUploads: {
          where: { status: "visible", customerDeletedAt: null },
          orderBy: [{ visibleAt: "asc" }, { id: "asc" }],
          take: GUEST_PHOTO_INITIAL_PAGE_SIZE + 1,
          select: PUBLIC_GUEST_PHOTO_SELECT
        },
        _count: {
          select: {
            guestUploads: { where: { status: "visible", customerDeletedAt: null } }
          }
        }
      }
    }),
    prisma.siteSettings.findFirst({
      where: { adminId: galleryAccess.adminId },
      select: {
        businessName: true,
        logoUrl: true,
        logoHeight: true,
        contactEmail: true,
        websiteUrl: true,
        instagramUrl: true,
        facebookUrl: true
      }
    }),
    getCachedPublicGalleryPhotos(galleryAccess.id, publicDeliveryStage)
  ]);

  if (!galleryData) {
    notFound();
  }

  const gallery = { ...galleryAccess, ...galleryData, photos: publicGalleryPhotosFromCache };
  const visiblePhotos = gallery.photos;
  const visibleVideos = visiblePhotos.filter((photo) => photo.mediaType === "video");
  const visibleImages = visiblePhotos.filter((photo) => photo.mediaType !== "video");
  const publicPhotos = [...visibleVideos, ...visibleImages];
  const visibleSectionIds = new Set(visibleImages.map((photo) => photo.sectionId).filter((sectionId): sectionId is string => Boolean(sectionId)));
  const visibleSections = gallery.sections.filter((section) => visibleSectionIds.has(section.id));
  const knownSectionIds = new Set(gallery.sections.map((section) => section.id));
  const unsectionedPhotoCount = visibleImages.filter((photo) => !photo.sectionId || !knownSectionIds.has(photo.sectionId)).length;
  const sectionPhotoCounts = new Map<string, number>();

  for (const photo of visibleImages) {
    if (photo.sectionId) {
      sectionPhotoCounts.set(photo.sectionId, (sectionPhotoCounts.get(photo.sectionId) ?? 0) + 1);
    }
  }

  const deliveryMode = normalizeGalleryDeliveryMode(gallery.deliveryMode);
  const paidGallery = deliveryMode === GALLERY_DELIVERY_PAID;
  const downloadsEnabled =
    gallery.downloadsEnabled &&
    galleryDeliveryAllowsDownloads(deliveryMode) &&
    !proofingView &&
    (!proofingGallery || gallery.proofingStatus === PROOFING_STATUS_DELIVERED);
  const favoritesEnabled = proofingView || !proofingGallery || gallery.proofingStatus !== PROOFING_STATUS_DELIVERED;
  const proofingSelection = proofingView || (proofingGallery && gallery.proofingStatus !== PROOFING_STATUS_DELIVERED);
  const coverPhoto =
    visiblePhotos.find((photo) => photo.id === gallery.coverPhotoId && photo.mediaType !== "video") ??
    visiblePhotos.find((photo) => photo.mediaType !== "video") ??
    null;
  const coverPosition = `${gallery.coverPositionX ?? 50}% ${gallery.coverPositionY ?? 50}%`;
  const heroMeta = proofingSelection ? (language === "hu" ? "Képválogatás" : "Bildauswahl") : formatEventDate(gallery.eventDate, language);
  const publicGalleryPath = `/g/${gallery.slug}${proofingView ? `?proofing=${encodeURIComponent(flags.proofing ?? "")}` : ""}`;
  const galleryDesign = normalizeGalleryDesign(gallery.galleryDesign);
  const defaultGalleryLogoSize =
    galleryDesign === GALLERY_DESIGN_FULLSCREEN_COVER
      ? Math.min(62, settings?.logoHeight ?? 80)
      : galleryDesign === GALLERY_DESIGN_COVER_STICKY
        ? Math.min(88, settings?.logoHeight ?? 80)
        : settings?.logoHeight ?? 80;
  const galleryLogoSize = normalizeGalleryLogoSize(gallery.galleryLogoSize, defaultGalleryLogoSize);
  const showGalleryLogo = gallery.showGalleryLogo;
  const stickyToolbarDesign =
    galleryDesign === GALLERY_DESIGN_COVER_STICKY || galleryDesign === GALLERY_DESIGN_FULLSCREEN_COVER;
  const galleryBackgroundColor = galleryBackgroundColorOrDefault(gallery.galleryBackgroundColor);
  const galleryBodyTextColor = galleryBodyTextColorOrDefault(gallery.galleryBodyTextColor);
  const classicGradientIntensity = normalizeClassicGradientIntensity(gallery.classicGradientIntensity);
  const heroTextColor = await resolveGalleryHeroTextColor({
    preferredColor: gallery.galleryTextColor,
    backgroundColor: galleryBackgroundColor,
    design: galleryDesign,
    classicGradientIntensity,
    coverImageUrl:
      gallery.galleryMode === GALLERY_MODE_GUEST
        ? null
        : coverPhoto?.previewUrl || coverPhoto?.imageUrl || null,
    coverPositionX: gallery.coverPositionX,
    coverPositionY: gallery.coverPositionY
  });
  const heroTitleFont = galleryTitleFontDefinition(gallery.galleryTitleFont);
  const galleryBodyFont = galleryBodyFontDefinition(gallery.galleryBodyFont);
  const heroTitleSize = normalizeGalleryTitleSize(gallery.galleryTitleSize);
  const galleryBodyStyle = {
    backgroundColor: galleryBackgroundColor,
    fontFamily: galleryBodyFont.family
  };
  const heroTitleStyle = {
    fontFamily: heroTitleFont.family,
    fontSize: galleryHeroTitleSizeClamp(heroTitleSize)
  };
  const classicGradientStyle = { opacity: classicGradientIntensity / 100 };
  const classicGradientBackground = `linear-gradient(to bottom, ${rgbaFromHex(galleryBackgroundColor, 0)} 0%, ${rgbaFromHex(galleryBackgroundColor, 0.52)} 34%, ${rgbaFromHex(galleryBackgroundColor, 0.92)} 58%, ${galleryBackgroundColor} 82%, ${galleryBackgroundColor} 100%)`;
  const publicGridGap = normalizeGalleryGridGap(gallery.publicGridGap);
  const publicImageRadius = normalizeGalleryImageRadius(gallery.publicImageRadius);
  const guestPhotoTotalCount = gallery._count.guestUploads;
  const initialGuestPhotos = gallery.guestUploads.slice(0, GUEST_PHOTO_INITIAL_PAGE_SIZE);
  const hasMoreInitialGuestPhotos = gallery.guestUploads.length > GUEST_PHOTO_INITIAL_PAGE_SIZE;
  const initialGuestPhotoLastItem = initialGuestPhotos.at(-1) ?? null;
  const initialGuestPhotoNextCursor = hasMoreInitialGuestPhotos && initialGuestPhotoLastItem
    ? {
        visibleAt: (initialGuestPhotoLastItem.visibleAt ?? initialGuestPhotoLastItem.createdAt).toISOString(),
        id: initialGuestPhotoLastItem.id
      }
    : null;
  const hasGuestPhotos = guestPhotoTotalCount > 0;
  const showGuestPhotoSection = gallery.guestUploadsEnabled || hasGuestPhotos;
  const guestPhotoAnchorLink = showGuestPhotoSection
    ? {
        href: "#guest-photos",
        label: language === "hu" ? "Vendégfotók" : "Gästefotos",
        count: guestPhotoTotalCount
      }
    : null;
  const contactTitle = language === "hu" ? "Fotós elérhetőségei" : "Fotograf kontaktieren";
  const contactText = language === "hu" ? "Kérdésed van a galériával kapcsolatban?" : "Fragen zur Galerie?";
  const contactLinks: ContactQuickLink[] = [
    { href: mailHref(settings?.contactEmail) ?? "", label: "E-mail", icon: Mail },
    { href: settings?.instagramUrl ?? "", label: "Instagram", icon: Instagram, external: true },
    {
      href: settings?.websiteUrl?.trim() || DEFAULT_PHOTOGRAPHER_WEBSITE_URL,
      label: "Website",
      icon: Globe2,
      external: true
    }
  ].filter((link) => link.href);
  const cinematicContactLinks = [
    { href: settings?.instagramUrl?.trim() ?? "", label: "Instagram", external: true },
    { href: settings?.facebookUrl?.trim() ?? "", label: "Facebook", external: true },
    { href: mailHref(settings?.contactEmail) ?? "", label: "Email", external: false }
  ].filter((link) => link.href);
  const paidPurchaseDownloadState =
    paidGallery && flags.session_id
      ? await getPaidGalleryPurchaseDownloadState(gallery.id, flags.session_id)
      : null;
  const paidAccessPurchase =
    paidGallery && flags.session_id && !paidPurchaseDownloadState?.paid
      ? await prisma.galleryPurchase.findFirst({
          where: {
            galleryId: gallery.id,
            stripeCheckoutSessionId: flags.session_id,
            status: GALLERY_PURCHASE_PAID
          },
          select: {
            id: true,
            purchaseKind: true,
            purchasedPhotoIds: true
          }
        })
      : null;
  const paidPurchaseKind =
    paidPurchaseDownloadState?.paid
      ? paidPurchaseDownloadState.purchaseKind
      : paidAccessPurchase?.purchaseKind ?? null;
  const purchasedPhotoIds =
    paidPurchaseDownloadState?.paid
      ? paidPurchaseDownloadState.purchasedPhotoIds
      : galleryPurchasePhotoIds(paidAccessPurchase?.purchasedPhotoIds);
  const purchasedPhotoIdSet = new Set(purchasedPhotoIds);
  const fullGalleryPurchased = paidGallery && Boolean(paidPurchaseKind && paidPurchaseKind !== GALLERY_PURCHASE_KIND_PHOTOS);
  const protectedPhotoUrl = (photoId: string) => {
    const search = new URLSearchParams({ v: "6" });
    if (proofingView && flags.proofing) search.set("proofing", flags.proofing);
    return `/g/${gallery.slug}/watermark/${photoId}?${search.toString()}`;
  };
  const canAccessOriginalPhoto = (photo: (typeof publicPhotos)[number]) => {
    return !paidGallery || fullGalleryPurchased || purchasedPhotoIdSet.has(photo.id);
  };
  const coverPhotoSrc =
    paidGallery && coverPhoto && !canAccessOriginalPhoto(coverPhoto)
      ? protectedPhotoUrl(coverPhoto.id)
      : coverPhoto
        ? coverPhoto.previewUrl || coverPhoto.imageUrl
        : "";
  const publicGalleryPhotos = paidGallery
    ? publicPhotos.map((photo) =>
        photo.mediaType === "video" || canAccessOriginalPhoto(photo)
          ? photo
          : {
              ...photo,
              imageUrl: protectedPhotoUrl(photo.id),
              thumbnailUrl: protectedPhotoUrl(photo.id),
              previewUrl: protectedPhotoUrl(photo.id)
            }
      )
    : publicPhotos;
  const latestGuestPhoto = hasMoreInitialGuestPhotos
    ? await prisma.galleryGuestUpload.findFirst({
        where: { galleryId: gallery.id, status: "visible", customerDeletedAt: null, visibleAt: { not: null } },
        orderBy: [{ visibleAt: "desc" }, { id: "desc" }],
        select: { id: true, visibleAt: true, createdAt: true }
      })
    : initialGuestPhotos.at(-1) ?? null;
  const initialGuestPhotoLiveCursor = latestGuestPhoto
    ? {
        visibleAt: (latestGuestPhoto.visibleAt ?? latestGuestPhoto.createdAt).toISOString(),
        id: latestGuestPhoto.id
      }
    : null;

  const saleSettings = paidGallery
    ? {
        priceCents: gallery.salePriceCents,
        unitPriceCents: gallery.saleUnitPriceCents,
        pricingTiers: normalizeGallerySalePricingTiers(gallery.salePricingTiers),
        currency: gallery.saleCurrency,
        priceLabel: formatGallerySalePrice(gallery.salePriceCents, gallery.saleCurrency, dateLocaleForCustomer(language)),
        purchaseStatus: flags.purchase ?? null,
        purchaseSessionId: flags.session_id ?? null,
        purchaseDownload: paidPurchaseDownloadState?.paid ? paidPurchaseDownloadState : null,
        purchasedPhotoIds,
        fullGalleryPurchased
      }
    : null;

  const galleryContent =
    visiblePhotos.length > 0 ? (
      <PublicGallery
        galleryId={gallery.id}
        gallerySlug={gallery.slug}
        title={gallery.title}
        photos={publicGalleryPhotos}
        sections={visibleSections}
        downloadsEnabled={downloadsEnabled}
        deliveryMode={deliveryMode}
        sale={saleSettings}
        favoritesEnabled={favoritesEnabled}
        favoriteMode={proofingSelection ? "proofing" : "favorites"}
        proofingAccessToken={proofingView ? flags.proofing : undefined}
        language={language}
        mobileColumns={gallery.publicColumnCount}
        gridGap={publicGridGap}
        imageRadius={publicImageRadius}
        textColor={galleryBodyTextColor}
        fontFamily={galleryBodyFont.family}
        stickyToolbar={
          stickyToolbarDesign
            ? {
                title: gallery.title,
                subtitle: settings?.businessName || heroMeta,
                sharePath: publicGalleryPath
              }
            : null
        }
        extraAnchorLinks={guestPhotoAnchorLink ? [guestPhotoAnchorLink] : []}
        guestUploadButtonLabel={gallery.guestUploadsEnabled ? (language === "hu" ? "Képek feltöltése" : "Fotos hochladen") : null}
      />
    ) : (
      <div className="rounded-lg border border-ink/10 bg-white px-5 py-16 text-center text-sm" style={{ color: galleryBodyTextColor }}>
        {language === "hu" ? "Ez a galéria még nem tartalmaz fotókat." : "Diese Galerie enthält noch keine Fotos."}
      </div>
    );
  const guestPhotoSection = showGuestPhotoSection ? (
    <GuestPhotoUpload
      galleryId={gallery.id}
      language={language}
      uploadsEnabled={gallery.guestUploadsEnabled}
      initialRevision={gallery.guestGalleryRevision}
      initialTotalCount={guestPhotoTotalCount}
      initialNextCursor={initialGuestPhotoNextCursor}
      initialLiveCursor={initialGuestPhotoLiveCursor}
      initialPhotos={initialGuestPhotos.map((photo) => ({
        id: photo.id,
        filename: photo.filename,
        imageUrl: photo.imageUrl,
        thumbnailUrl: photo.thumbnailUrl,
        previewUrl: photo.previewUrl,
        imageWidth: photo.imageWidth,
        imageHeight: photo.imageHeight,
        guestName: photo.guestName,
        processingStatus: photo.processingStatus,
        visibleAt: (photo.visibleAt ?? photo.createdAt).toISOString(),
        createdAt: photo.createdAt.toISOString()
      }))}
    />
  ) : null;

  if (gallery.galleryMode === GALLERY_MODE_GUEST) {
    return (
      <main className="min-h-screen" style={galleryBodyStyle}>
        <GalleryViewTracker galleryId={gallery.id} />
        <header className="relative overflow-hidden border-b border-ink/10 px-5 pb-14 pt-10 sm:pb-20 sm:pt-14">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background: `radial-gradient(circle at 15% 15%, ${rgbaFromHex(heroTextColor, 0.08)}, transparent 36%), radial-gradient(circle at 85% 35%, ${rgbaFromHex(heroTextColor, 0.06)}, transparent 34%)`
            }}
          />
          <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center text-center" style={{ color: heroTextColor }}>
            {showGalleryLogo ? (
              settings?.logoUrl ? (
                <Image
                  src={settings.logoUrl}
                  alt={settings.businessName || "Logo"}
                  width={280}
                  height={140}
                  unoptimized
                  className="w-auto object-contain"
                  style={{ height: `${galleryLogoSize}px`, maxWidth: "min(70vw, 420px)" }}
                />
              ) : settings?.businessName ? (
                <p className="text-sm font-semibold uppercase tracking-[0.18em] opacity-70">{settings.businessName}</p>
              ) : null
            ) : null}

            <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] opacity-60">
              {language === "hu" ? "Közös vendéggaléria" : "Gemeinsame Gästegalerie"}
            </p>
            <h1
              className="mt-3 max-w-[14ch] font-semibold leading-[0.98]"
              style={{ ...heroTitleStyle, fontSize: galleryHeroTitleSizeClamp(Math.min(heroTitleSize, 88)) }}
            >
              {gallery.title}
            </h1>
            <p className="mt-4 text-base opacity-65 sm:text-lg">{heroMeta}</p>
            <p className="mt-6 max-w-xl text-sm leading-6 opacity-70 sm:text-base">
              {language === "hu"
                ? "Oszd meg az eseményen készített saját fotóidat, és nézd meg a vendégek közös pillanatait."
                : "Teile deine eigenen Fotos vom Fest und entdecke die gemeinsamen Momente aller Gäste."}
            </p>
            {gallery.guestUploadsEnabled ? (
              <GuestPhotoUploadButton
                label={language === "hu" ? "Saját képek feltöltése" : "Eigene Fotos hochladen"}
                className="mt-7 min-w-56"
              />
            ) : (
              <span className="mt-7 inline-flex rounded-full bg-ink/5 px-4 py-2 text-sm font-medium opacity-70">
                {language === "hu" ? "A feltöltés lezárult" : "Der Upload ist geschlossen"}
              </span>
            )}
          </div>
        </header>

        <section className="mx-auto w-full max-w-7xl px-4 pb-24 sm:px-6 lg:px-8">
          {guestPhotoSection ?? (
            <div className="mt-12 rounded-lg border border-ink/10 bg-white px-5 py-12 text-center text-sm text-graphite/65 shadow-soft">
              {language === "hu" ? "Még nincs megosztott vendégfotó." : "Noch wurden keine Gästefotos geteilt."}
            </div>
          )}
        </section>

        {gallery.guestUploadsEnabled ? (
          <FloatingGuestPhotoUploadButton label={language === "hu" ? "Képek feltöltése" : "Fotos hochladen"} />
        ) : null}

        <footer className="border-t border-ink/10 px-5 py-8 text-center text-xs text-graphite/55">
          {settings?.businessName || "Spetly"}
        </footer>
      </main>
    );
  }

  if (galleryDesign === GALLERY_DESIGN_FULLSCREEN_COVER) {
    return (
      <main className="min-h-screen" style={galleryBodyStyle}>
        <GalleryViewTracker galleryId={gallery.id} />
        <header className="relative min-h-screen overflow-hidden bg-ink text-white">
          {coverPhoto ? (
            <Image
              src={coverPhotoSrc}
              alt={gallery.title}
              fill
              priority
              quality={100}
              unoptimized
              className="object-cover"
              sizes="100vw"
              style={{ objectPosition: coverPosition }}
            />
          ) : (
            <div className="absolute inset-0 bg-graphite" />
          )}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,0.10),rgba(17,17,17,0.08)_36%,rgba(17,17,17,0.54)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 h-2/5 bg-[linear-gradient(to_bottom,rgba(17,17,17,0),rgba(17,17,17,0.72))]" />

          <div className="relative mx-auto flex min-h-screen w-full max-w-[1600px] flex-col justify-end px-5 pb-8 pt-24 sm:px-8 sm:pb-10 lg:px-10">
            <div className="grid gap-8 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:items-end" style={{ color: heroTextColor }}>
              <div className="order-2 min-w-0 sm:order-1">
                {showGalleryLogo ? (
                  settings?.logoUrl ? (
                    <Image
                      src={settings.logoUrl}
                      alt={settings.businessName || "Logo"}
                      width={280}
                      height={140}
                      unoptimized
                      className="mb-3 w-auto object-contain drop-shadow-[0_8px_22px_rgba(0,0,0,0.45)]"
                      style={{ height: `${galleryLogoSize}px`, maxWidth: "min(70vw, 420px)" }}
                    />
                  ) : (
                    <p className="text-xs font-bold uppercase tracking-[0.2em] drop-shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
                      {settings?.businessName || "SPETLY"}
                    </p>
                  )
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] opacity-85">
                  {cinematicContactLinks.map((link) => (
                    <a
                      key={`${link.label}-${link.href}`}
                      href={link.href}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noreferrer" : undefined}
                      className="relative z-10 rounded-sm transition-opacity hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>

              <div className="order-1 min-w-0 text-left sm:order-2 sm:text-right">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-80 sm:text-sm">{heroMeta}</p>
                <h1
                  className="mt-2 font-semibold leading-[0.92] drop-shadow-[0_12px_34px_rgba(0,0,0,0.45)]"
                  style={heroTitleStyle}
                >
                  {gallery.title}
                </h1>
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] opacity-85">
                  {visiblePhotos.length} {language === "hu" ? "média" : "Medien"}
                </p>
                <span className="mt-4 inline-block h-6 w-px bg-current opacity-80 sm:ml-auto" aria-hidden="true" />
              </div>
            </div>
          </div>
        </header>

        <section className="mx-auto w-full max-w-7xl px-5 pb-28 lg:px-8">
          {galleryContent}
          {guestPhotoSection}
        </section>
      </main>
    );
  }

  if (galleryDesign === GALLERY_DESIGN_COVER_STICKY) {
    return (
      <main className="min-h-screen" style={galleryBodyStyle}>
        <GalleryViewTracker galleryId={gallery.id} />
        <header className="relative min-h-[56svh] overflow-hidden bg-ink text-white sm:min-h-[64vh] lg:min-h-[70vh]">
          {coverPhoto ? (
            <Image
              src={coverPhotoSrc}
              alt={gallery.title}
              fill
              priority
              quality={100}
              unoptimized
              className="object-cover"
              sizes="100vw"
              style={{ objectPosition: coverPosition }}
            />
          ) : (
            <div className="absolute inset-0 bg-graphite" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(17,17,17,0.10),rgba(17,17,17,0.20)_46%,rgba(17,17,17,0.58))]" />
          <div className="relative mx-auto flex min-h-[56svh] w-full max-w-7xl items-end px-5 pb-9 pt-24 sm:min-h-[64vh] sm:pb-11 lg:min-h-[70vh] lg:px-8 lg:pb-14">
            <div className="max-w-4xl" style={{ color: heroTextColor }}>
              {showGalleryLogo ? (
                settings?.logoUrl ? (
                  <Image
                    src={settings.logoUrl}
                    alt={settings.businessName || "Logo"}
                    width={280}
                    height={140}
                    unoptimized
                    className="mb-5 w-auto object-contain drop-shadow"
                    style={{ height: `${galleryLogoSize}px`, maxWidth: "min(70vw, 420px)" }}
                  />
                ) : settings?.businessName ? (
                  <p className="mb-3 text-xs font-semibold uppercase opacity-80 sm:text-sm">{settings.businessName}</p>
                ) : null
              ) : null}
              <p className="text-xs font-semibold uppercase opacity-75 sm:text-sm">{heroMeta}</p>
              <h1
                className="mt-2 max-w-[11ch] font-semibold leading-[0.95] drop-shadow-[0_10px_30px_rgba(0,0,0,0.35)] sm:max-w-[13ch]"
                style={heroTitleStyle}
              >
                {gallery.title}
              </h1>
            </div>
          </div>
        </header>

        <section className="mx-auto w-full max-w-7xl px-5 pb-28 lg:px-8">
          {galleryContent}
          {guestPhotoSection}
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen" style={galleryBodyStyle}>
      <GalleryViewTracker galleryId={gallery.id} />
      <header className="relative min-h-[92vh] overflow-hidden text-ink" style={{ backgroundColor: galleryBackgroundColor }}>
        <div className="absolute inset-0 overflow-hidden bg-ink">
          {coverPhoto ? (
            <Image
              src={coverPhotoSrc}
              alt={gallery.title}
              fill
              priority
              quality={100}
              unoptimized
              className="object-cover"
              sizes="100vw"
              style={{ objectPosition: coverPosition }}
            />
          ) : (
            <div className="absolute inset-0 bg-graphite" />
          )}
          <div className="absolute inset-0 bg-ink/25" />
        </div>
        <div
          className="absolute inset-x-0 bottom-0 h-[70vh]"
          style={{ ...classicGradientStyle, background: classicGradientBackground }}
        />
        <div className="relative mx-auto flex min-h-[92vh] w-full max-w-5xl flex-col items-center justify-end px-5 pb-16 pt-32 text-center lg:pb-20">
          <div className="flex w-full flex-col items-center" style={{ color: heroTextColor }}>
            {showGalleryLogo ? (
              settings?.logoUrl ? (
                <Image
                  src={settings.logoUrl}
                  alt={settings.businessName || "Logo"}
                  width={280}
                  height={140}
                  unoptimized
                  className="mb-5 w-auto object-contain"
                  style={{ height: `${galleryLogoSize}px`, maxWidth: "min(70vw, 420px)" }}
                />
              ) : settings?.businessName ? (
                <p className="mb-5 text-lg tracking-[0.18em] opacity-75">
                  {settings.businessName}
                </p>
              ) : null
            ) : null}
            <h1
              className="font-semibold leading-tight"
              style={heroTitleStyle}
            >
              {gallery.title}
            </h1>
            <p className="mt-4 text-xl opacity-75 md:text-2xl">{heroMeta}</p>
            {proofingSelection ? (
              <p className="mt-4 max-w-2xl text-sm leading-6 opacity-75 md:text-base">
                {language === "hu" ? "Válasszátok ki azokat a fotókat, amelyeket végleges kidolgozásra szeretnétek." : "Wählt die Fotos aus, die ihr final bearbeiten lassen möchtet."}
              </p>
            ) : null}
            <p className="mt-3 text-sm font-medium uppercase tracking-[0.24em]" style={{ color: heroTextColor }}>
              {visiblePhotos.length} {language === "hu" ? "média" : "Medien"}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
              <SocialShareButtons path={publicGalleryPath} title={gallery.title} variant="card" language={language} />
              {gallery.guestUploadsEnabled ? (
                <GuestPhotoUploadButton label={language === "hu" ? "Képek feltöltése" : "Fotos hochladen"} />
              ) : null}
            </div>
            {gallery.showContactBox && contactLinks.length > 0 ? (
              <div className="mt-5 w-full max-w-2xl rounded-lg border border-ink/10 bg-white/80 px-4 py-4 text-center shadow-soft backdrop-blur">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: galleryBodyTextColor }}>{contactTitle}</p>
                <p className="mt-1 text-sm" style={{ color: galleryBodyTextColor }}>{contactText}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {contactLinks.map((link) => {
                    const Icon = link.icon;

                    return (
                      <a
                        key={`${link.label}-${link.href}`}
                        href={link.href}
                        target={link.external ? "_blank" : undefined}
                        rel={link.external ? "noreferrer" : undefined}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-ink/10 bg-white px-3 text-sm font-medium transition hover:border-ink/25 hover:bg-paper"
                        style={{ color: galleryBodyTextColor }}
                      >
                        <Icon size={15} />
                        {link.label}
                      </a>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <section className="mx-auto w-full max-w-7xl px-5 pb-28 lg:px-8">
        {visibleSections.length > 0 || guestPhotoAnchorLink ? (
          <nav
            className="sticky top-0 z-30 -mx-5 -mt-8 mb-12 border-b border-ink/10 bg-paper/95 px-5 py-2.5 shadow-[0_12px_28px_rgba(17,17,17,0.05)] backdrop-blur lg:-mx-8 lg:px-8"
            aria-label={language === "hu" ? "Galéria szekciók" : "Galerie Abschnitte"}
            style={{ color: galleryBodyTextColor }}
          >
            <div className="flex min-w-full gap-2 overflow-x-auto [scrollbar-width:none] md:justify-center [&::-webkit-scrollbar]:hidden">
              {visibleVideos.length > 0 ? (
                <a
                  href="#public-gallery-videos"
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-md border border-ink/10 bg-white px-4 text-sm font-semibold shadow-sm transition hover:border-ink/25"
                  style={{ color: galleryBodyTextColor }}
                >
                  {language === "hu" ? "Videók" : "Videos"}
                  <span className="ml-2 text-xs opacity-70">{visibleVideos.length}</span>
                </a>
              ) : null}
              {visibleSections.map((section) => (
                <a
                  key={section.id}
                  href={`#gallery-section-${section.slug}`}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-md border border-ink/10 bg-white px-4 text-sm font-semibold shadow-sm transition hover:border-ink/25"
                  style={{ color: galleryBodyTextColor }}
                >
                  {section.title}
                  <span className="ml-2 text-xs opacity-70">{sectionPhotoCounts.get(section.id) ?? 0}</span>
                </a>
              ))}
              {unsectionedPhotoCount > 0 ? (
                <a
                  href="#gallery-section-rest"
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-md border border-ink/10 bg-white px-4 text-sm font-semibold shadow-sm transition hover:border-ink/25"
                  style={{ color: galleryBodyTextColor }}
                >
                  {language === "hu" ? "További képek" : "Weitere Bilder"}
                  <span className="ml-2 text-xs opacity-70">{unsectionedPhotoCount}</span>
                </a>
              ) : null}
              {guestPhotoAnchorLink ? (
                <a
                  href={guestPhotoAnchorLink.href}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-md border border-ink/10 bg-white px-4 text-sm font-semibold shadow-sm transition hover:border-ink/25"
                  style={{ color: galleryBodyTextColor }}
                >
                  {guestPhotoAnchorLink.label}
                  <span className="ml-2 text-xs opacity-70">{guestPhotoAnchorLink.count}</span>
                </a>
              ) : null}
            </div>
          </nav>
        ) : null}
        {galleryContent}
        {guestPhotoSection}
      </section>
    </main>
  );
}
