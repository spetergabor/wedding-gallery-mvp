import { getFinalGalleryEmailDraft } from "@/lib/gallery-email-template";
import { loadGalleryEmailCover } from "@/lib/gallery-email-cover";
import { galleryEmailIdentity } from "@/lib/gallery-email-identity";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Camera, Check, Columns3, CreditCard, Download, ExternalLink, Heart, ImageIcon, KeyRound, Landmark, Mail, Palette, Plus, Share2, UserRound } from "lucide-react";
import { Alert } from "@/components/alert";
import { AdminShell } from "@/components/admin-shell";
import { ButtonLink } from "@/components/button";
import { FormSubmitButton } from "@/components/form-submit-button";
import { CoverPositionControl } from "@/components/cover-position-control";
import { CopyClientLinkButton } from "@/components/copy-client-link-button";
import { CopyPublicLinkButton } from "@/components/copy-public-link-button";
import { DownloadLog } from "@/components/download-log";
import { FavoriteListsLog } from "@/components/favorite-lists-log";
import { GallerySectionSortableList } from "@/components/gallery-section-sortable-list";
import { GalleryDangerZone } from "@/components/gallery-danger-zone";
import { GalleryDeliveryEmailComposer } from "@/components/gallery-delivery-email-composer";
import { GalleryDesignLiveControls } from "@/components/gallery-design-live-controls";
import { GalleryForm } from "@/components/gallery-form";
import { GalleryTabController } from "@/components/gallery-tab-controller";
import { MediaProcessingStatus } from "@/components/media-processing-status";
import { MultipartUploadRecovery } from "@/components/multipart-upload-recovery";
import { PhotoDownloadLog } from "@/components/photo-download-log";
import { PhotoManager } from "@/components/photo-manager";
import { PhotoUploadForm } from "@/components/photo-upload-form";
import { ProofingInviteComposer } from "@/components/proofing-invite-composer";
import { ProofingStatusPanel } from "@/components/proofing-status-panel";
import { UploadSessionLog } from "@/components/upload-session-log";
import { ViewLocationMap } from "@/components/view-location-map";
import { ViewLog } from "@/components/view-log";
import { ZipPreparationStatus } from "@/components/zip-preparation-status";
import { requireAdmin } from "@/lib/auth";
import { adminOwnedWhere, albumDesignOwnedWhere, ownerAdminId } from "@/lib/admin-scope";
import { loadAdminGalleryPhotoPage } from "@/lib/admin-gallery-photo-page";
import { customerTypeLabel } from "@/lib/customer-options";
import { normalizeCustomerLanguage } from "@/lib/customer-language";
import { APP_TIME_ZONE } from "@/lib/date-format";
import { appBaseUrl, getClientFinalDeliveryDraft, getClientProofingInviteDraft, proofingGalleryUrl, publicGalleryUrl } from "@/lib/email";
import { PUBLIC_DOWNLOAD_SCOPE } from "@/lib/download-packages";
import {
  createGallerySectionAction,
  generateClientAccessLinkAction,
  updateGalleryDesignAction,
  updateGalleryProofingStatusAction
} from "@/lib/gallery-actions";
import { prisma } from "@/lib/prisma";
import {
  GALLERY_DESIGN_CLASSIC,
  GALLERY_DESIGN_COVER_STICKY,
  GALLERY_DESIGN_FULLSCREEN_COVER,
  GALLERY_DESIGNS,
  normalizeGalleryDesign
} from "@/lib/gallery-design";
import {
  GALLERY_TITLE_FONTS,
  galleryBackgroundColorOrDefault,
  galleryBodyFontDefinition,
  galleryBodyTextColorOrDefault,
  galleryTextColorOrDefault,
  galleryTitleFontDefinition,
  normalizeClassicGradientIntensity,
  normalizeGalleryGridGap,
  normalizeGalleryImageRadius,
  normalizeGalleryLogoSize,
  normalizeGalleryTitleSize
} from "@/lib/gallery-appearance";
import { resolveGalleryHeroTextColor } from "@/lib/gallery-hero-contrast";
import { galleryDeliveryAllowsDownloads, galleryDeliveryLabel, galleryDeliveryUsesPayment } from "@/lib/gallery-delivery";
import { paidGalleryScope } from "@/lib/gallery-sales-shared";
import {
  GALLERY_MODE_ALBUM_SOURCE,
  GALLERY_MODE_GUEST,
  PHOTO_DELIVERY_STAGE_FINAL,
  PROOFING_STATUS_DELIVERED,
  defaultPhotoDeliveryStageForGalleryMode,
  isProofingGallery
} from "@/lib/proofing";
import { createViewLocationPoints } from "@/lib/view-location-points";

type GalleryTab = "photos" | "activity" | "appearance" | "settings";

const galleryTabs: Array<{
  key: GalleryTab;
  label: string;
  icon: "Camera" | "Activity" | "Palette" | "Settings";
}> = [
  { key: "photos", label: "Fotók", icon: "Camera" },
  { key: "activity", label: "Ügyfélaktivitás", icon: "Activity" },
  { key: "appearance", label: "Megjelenés", icon: "Palette" },
  { key: "settings", label: "Beállítások", icon: "Settings" }
];

const sectionMetaClass = "text-xs font-medium uppercase tracking-[0.16em] text-graphite/65";

function getActiveTab(flags: {
  activated?: string;
  archived?: string;
  coverPosition?: string;
  design?: string;
  deliveryEmail?: string;
  zip?: string;
  error?: string;
  mediaProcessing?: string;
  proofingInvite?: string;
  saved?: string;
  tab?: string;
}): GalleryTab {
  if (["client", "views", "downloads"].includes(flags.tab ?? "")) {
    return "activity";
  }

  if (galleryTabs.some((tab) => tab.key === flags.tab)) {
    return flags.tab as GalleryTab;
  }

  if (flags.coverPosition || flags.design) {
    return "appearance";
  }

  if (flags.proofingInvite || flags.deliveryEmail) {
    return "activity";
  }

  if (flags.saved || flags.archived || flags.activated || flags.error) {
    return "settings";
  }

  return "photos";
}

export default async function GalleryDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    activated?: string;
    archived?: string;
    coverPosition?: string;
    coverSet?: string;
    design?: string;
    deliveryEmail?: string;
    finalDeliveryPrompt?: string;
    downloadEmail?: string;
    zip?: string;
    duplicateCleanup?: string;
    error?: string;
    mediaProcessing?: string;
    ordered?: string;
    photoAdded?: string;
    photoError?: string;
    photoSearch?: string;
    photoSet?: string;
    lightroom?: string;
    lightroomToken?: string;
    proofingInvite?: string;
    proofingInvitePrompt?: string;
    proofingStatus?: string;
    bulkDelete?: string;
    bulkHide?: string;
    bulkMove?: string;
    clientLink?: string;
    sectionCreated?: string;
    sectionDeleted?: string;
    sectionOrdered?: string;
    sectionError?: string;
    saved?: string;
    tab?: string;
    videoThumbnail?: string;
  }>;
}) {
  const admin = await requireAdmin();

  const { id } = await params;
  const flags = await searchParams;
  const gallery = await prisma.gallery.findFirst({
    where: {
      id,
      ...adminOwnedWhere(admin)
    },
    include: {
      downloads: {
        orderBy: { createdAt: "desc" },
        include: {
          package: {
            select: {
              id: true,
              groupId: true,
              scope: true,
              status: true,
              partIndex: true,
              partCount: true,
              fileSize: true,
              downloadUrl: true,
              errorMessage: true,
              generatedAt: true,
              updatedAt: true
            }
          }
        }
      },
      photoDownloads: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          id: true,
          photoId: true,
          email: true,
          filename: true,
          source: true,
          country: true,
          region: true,
          city: true,
          createdAt: true
        }
      },
      downloadPackages: {
        orderBy: { createdAt: "desc" },
        take: 120,
        select: {
          id: true,
          groupId: true,
          scope: true,
          status: true,
          photoCount: true,
          processedCount: true,
          processedBytes: true,
          partIndex: true,
          partCount: true,
          fileSize: true,
          r2Key: true,
          downloadUrl: true,
          errorMessage: true,
          generatedAt: true,
          createdAt: true,
          updatedAt: true
        }
      },
      favoriteLists: {
        orderBy: [{ submittedAt: "desc" }, { updatedAt: "desc" }],
        select: {
          id: true,
          email: true,
          name: true,
          submittedAt: true,
          updatedAt: true,
          items: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              photo: {
                select: {
                  id: true,
                  filename: true
                }
              }
            }
          }
        }
      },
      mediaProcessingJobs: {
        where: { status: { in: ["pending", "processing", "failed"] } },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          photoId: true,
          status: true,
          attempts: true,
          errorMessage: true,
          claimedAt: true,
          completedAt: true,
          updatedAt: true
        }
      },
      sections: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, title: true }
      },
      customer: {
        select: {
          id: true,
          customerType: true,
          coupleName: true,
          primaryEmail: true,
          preferredLanguage: true
        }
      },
      project: {
        select: {
          id: true,
          customerId: true,
          title: true,
          projectType: true
        }
      },
      uploadSessions: {
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          section: {
            select: {
              id: true,
              title: true
            }
          },
          items: {
            where: { status: "failed" },
            orderBy: { updatedAt: "desc" },
            take: 25,
            select: {
              id: true,
              filename: true,
              status: true,
              errorMessage: true
            }
          }
        }
      },
      views: {
        orderBy: { createdAt: "desc" },
        take: 25
      },
      admin: {
        select: {
          name: true,
          email: true,
          siteSettings: {
            select: {
              publicSubdomain: true,
              businessName: true,
              contactEmail: true,
              logoUrl: true,
              logoHeight: true
            }
          }
        }
      }
    }
  });

  if (!gallery) {
    notFound();
  }

  if (gallery.galleryMode === GALLERY_MODE_GUEST) {
    redirect(`/admin/guest-galleries/${gallery.id}`);
  }

  if (gallery.galleryMode === GALLERY_MODE_ALBUM_SOURCE) {
    const sourceDesign = await prisma.albumDesign.findFirst({
      where: {
        sourceGalleryId: gallery.id,
        ...albumDesignOwnedWhere(admin)
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        customerId: true
      }
    });

    if (sourceDesign?.customerId) {
      redirect(
        `/admin/clients/${sourceDesign.customerId}?tab=album&albumMode=editor&albumWorkspace=projects&albumDesignId=${sourceDesign.id}&albumEditor=1`
      );
    }

    if (sourceDesign) {
      redirect(`/admin/albums?albumMode=editor&albumWorkspace=projects&albumDesignId=${sourceDesign.id}&albumEditor=1`);
    }

    redirect("/admin/albums");
  }

  const stripeIntegration = await prisma.stripeConnectIntegration.findUnique({
    where: { adminId: ownerAdminId(admin) },
    select: { chargesEnabled: true }
  });

  const customers = await prisma.customer.findMany({
    where: adminOwnedWhere(admin),
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      customerType: true,
      coupleName: true,
      primaryEmail: true,
      weddingDate: true
    }
  });
  const projects = await prisma.customerProject.findMany({
    where: {
      customer: adminOwnedWhere(admin)
    },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      customerId: true,
      title: true,
      projectType: true,
      eventDate: true,
      venue: true,
      customer: {
        select: {
          coupleName: true
        }
      }
    }
  });

  const activeTab = getActiveTab(flags);
  const locationPoints = createViewLocationPoints(gallery.views);
  const proofingGallery = isProofingGallery(gallery.galleryMode);
  const renderedGalleryTabs = galleryTabs;
  const selectedPhotoIds = Array.from(
    new Set(gallery.favoriteLists.flatMap((list) => list.items.map((item) => item.photo.id)))
  );
  const deliveryPhotoWhere = {
    galleryId: gallery.id,
    mediaType: { not: "video" },
    ...(proofingGallery ? { deliveryStage: PHOTO_DELIVERY_STAGE_FINAL } : {})
  };
  const [
    photoSummary,
    initialPhotoPage,
    mediaProcessingPhotos,
    requestedCoverPhoto,
    firstPhoto,
    deliveryEmailPhotoCount,
    requestedDeliveryCoverPhoto,
    firstDeliveryPhoto,
    designPreviewCandidates
  ] = await Promise.all([
    prisma.photo.findMany({
      where: { galleryId: gallery.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        sectionId: true,
        filename: true,
        deliveryStage: true,
        mediaType: true,
        fileSize: true
      }
    }),
    loadAdminGalleryPhotoPage({
      galleryId: gallery.id,
      galleryMode: gallery.galleryMode,
      selectedPhotoIds,
      activeSet: flags.photoSet,
      activeSearch: flags.photoSearch
    }),
    prisma.photo.findMany({
      where: { galleryId: gallery.id },
      select: {
        id: true,
        filename: true,
        imageUrl: true,
        thumbnailUrl: true,
        previewUrl: true,
        mediaType: true,
        processingStatus: true,
        processingError: true,
        processingRequestedAt: true,
        processingCompletedAt: true
      }
    }),
    gallery.coverPhotoId
      ? prisma.photo.findFirst({
          where: { galleryId: gallery.id, id: gallery.coverPhotoId },
          select: { id: true, filename: true, imageUrl: true, previewUrl: true, mediaType: true }
        })
      : Promise.resolve(null),
    prisma.photo.findFirst({
      where: { galleryId: gallery.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, filename: true, imageUrl: true, previewUrl: true, mediaType: true }
    }),
    prisma.photo.count({ where: deliveryPhotoWhere }),
    gallery.coverPhotoId
      ? prisma.photo.findFirst({
          where: { ...deliveryPhotoWhere, id: gallery.coverPhotoId },
          select: { id: true, imageUrl: true, previewUrl: true }
        })
      : Promise.resolve(null),
    prisma.photo.findFirst({
      where: deliveryPhotoWhere,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, filename: true, imageUrl: true, previewUrl: true }
    }),
    prisma.photo.findMany({
      where: { galleryId: gallery.id, mediaType: { not: "video" }, isClientHidden: false },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: 6,
      select: { id: true, filename: true, imageUrl: true, previewUrl: true }
    })
  ]);
  const rawPhotoCount = photoSummary.filter((photo) => photo.deliveryStage === "raw").length;
  const finalPhotoCount = photoSummary.filter((photo) => photo.deliveryStage === "final").length;
  const submittedListCount = gallery.favoriteLists.filter((list) => list.submittedAt).length;
  const paidGallery = galleryDeliveryUsesPayment(gallery.deliveryMode);
  const selectedGalleryDesign = normalizeGalleryDesign(gallery.galleryDesign);
  const selectedGalleryDesignLabel =
    GALLERY_DESIGNS.find((design) => design.key === selectedGalleryDesign)?.label ?? "Timeless";
  const selectedGalleryTextColor = galleryTextColorOrDefault(
    gallery.galleryTextColor,
    selectedGalleryDesign === GALLERY_DESIGN_COVER_STICKY || selectedGalleryDesign === GALLERY_DESIGN_FULLSCREEN_COVER
      ? "#ffffff"
      : "#111111"
  );
  const selectedGalleryBodyTextColor = galleryBodyTextColorOrDefault(gallery.galleryBodyTextColor);
  const selectedGalleryBackgroundColor = galleryBackgroundColorOrDefault(gallery.galleryBackgroundColor);
  const selectedGalleryTitleFont = galleryTitleFontDefinition(gallery.galleryTitleFont);
  const selectedGalleryBodyFont = galleryBodyFontDefinition(gallery.galleryBodyFont);
  const selectedGalleryTitleSize = normalizeGalleryTitleSize(gallery.galleryTitleSize);
  const defaultGalleryLogoSize =
    selectedGalleryDesign === GALLERY_DESIGN_FULLSCREEN_COVER
      ? Math.min(62, gallery.admin.siteSettings?.logoHeight ?? 80)
      : selectedGalleryDesign === GALLERY_DESIGN_COVER_STICKY
        ? Math.min(88, gallery.admin.siteSettings?.logoHeight ?? 80)
        : gallery.admin.siteSettings?.logoHeight ?? 80;
  const selectedGalleryLogoSize = normalizeGalleryLogoSize(
    gallery.galleryLogoSize,
    defaultGalleryLogoSize
  );
  const previewTitleSize = Math.max(24, Math.round(selectedGalleryTitleSize * 0.34));
  const selectedClassicGradientIntensity = normalizeClassicGradientIntensity(gallery.classicGradientIntensity);
  const selectedPublicGridGap = normalizeGalleryGridGap(gallery.publicGridGap);
  const selectedPublicImageRadius = normalizeGalleryImageRadius(gallery.publicImageRadius);
  const activeDownloadScope = paidGallery ? paidGalleryScope(gallery.id) : PUBLIC_DOWNLOAD_SCOPE;
  const canPrepareZip =
    (paidGallery || (gallery.downloadsEnabled && galleryDeliveryAllowsDownloads(gallery.deliveryMode))) &&
    photoSummary.length > 0 &&
    (!proofingGallery || gallery.proofingStatus === PROOFING_STATUS_DELIVERED);
  const publicDownloadPackages = gallery.downloadPackages.filter((downloadPackage) => downloadPackage.scope === activeDownloadScope);
  const publicDownloadEntries = gallery.downloads.filter((download) => !download.package || download.package.scope === activeDownloadScope);
  const resumableUploadSessions = gallery.uploadSessions
    .filter((session) => session.status !== "completed" && session.totalCount > 0 && session.completedCount < session.totalCount)
    .map((session) => ({
      id: session.id,
      status: session.status,
      deliveryStage: session.deliveryStage,
      totalCount: session.totalCount,
      uploadedCount: session.uploadedCount,
      completedCount: session.completedCount,
      failedCount: session.failedCount,
      sectionId: session.sectionId,
      sectionTitle: session.section?.title ?? null,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString()
    }));
  const sectionPhotoCounts = new Map<string, number>();

  for (const photo of photoSummary) {
    if (photo.sectionId) {
      sectionPhotoCounts.set(photo.sectionId, (sectionPhotoCounts.get(photo.sectionId) ?? 0) + 1);
    }
  }
  const coverPhoto = requestedCoverPhoto ?? firstPhoto;
  const deliveryEmailCoverPhoto = requestedDeliveryCoverPhoto ?? firstDeliveryPhoto;
  const designPreviewCoverPhoto =
    (coverPhoto?.mediaType !== "video" ? coverPhoto : null) ??
    designPreviewCandidates[0] ??
    null;
  const accessibleGalleryHeroTextColor = await resolveGalleryHeroTextColor({
    preferredColor: selectedGalleryTextColor,
    backgroundColor: selectedGalleryBackgroundColor,
    design: selectedGalleryDesign,
    classicGradientIntensity: selectedClassicGradientIntensity,
    coverImageUrl: designPreviewCoverPhoto?.previewUrl || designPreviewCoverPhoto?.imageUrl || null,
    coverPositionX: gallery.coverPositionX,
    coverPositionY: gallery.coverPositionY
  });
  const galleryHeroTextColorAdjusted = accessibleGalleryHeroTextColor !== selectedGalleryTextColor;
  const designPreviewGridPhotos = designPreviewCandidates
    .filter((photo) => photo.id !== designPreviewCoverPhoto?.id)
    .slice(0, 4);
  const coverPositionControlProps =
    coverPhoto && coverPhoto.mediaType !== "video"
      ? {
          galleryId: gallery.id,
          imageUrl: coverPhoto.previewUrl || coverPhoto.imageUrl,
          imageAlt: coverPhoto.filename,
          initialX: gallery.coverPositionX ?? 50,
          initialY: gallery.coverPositionY ?? 50
        }
      : null;
  const publicSubdomain = gallery.admin.siteSettings?.publicSubdomain ?? null;
  const customerLanguage = normalizeCustomerLanguage(gallery.customer?.preferredLanguage);
  const galleryPublicUrl = publicGalleryUrl(gallery.slug, customerLanguage, publicSubdomain);
  const proofingPublicUrl = proofingGalleryUrl(gallery.id, gallery.slug, customerLanguage, publicSubdomain);
  const deliveryEmailDraft = getClientFinalDeliveryDraft({
    galleryTitle: gallery.title,
    downloadsEnabled: gallery.downloadsEnabled,
    language: customerLanguage
  });
  const emailCover = proofingGallery ? await loadGalleryEmailCover(gallery.id, proofingPublicUrl, "proofing") : null;
  const finalEmailCover = proofingGallery ? await loadGalleryEmailCover(gallery.id, galleryPublicUrl, "final") : null;
  const finalEmailDraft = getFinalGalleryEmailDraft(gallery.title, customerLanguage, gallery.downloadsEnabled);
  const proofingInviteDraft = getClientProofingInviteDraft({
    galleryTitle: gallery.title,
    language: customerLanguage
  });
  const guestUploadUrl = `${galleryPublicUrl}#guest-photos`;
  const lightroomUploadTargetUrl = new URL("/api/lightroom/upload-target", appBaseUrl()).toString();
  const lightroomUploadsUrl = new URL("/api/lightroom/uploads", appBaseUrl()).toString();

  return (
    <AdminShell>
      {resumableUploadSessions.length > 0 ? <MultipartUploadRecovery galleryId={gallery.id} /> : null}
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className={sectionMetaClass}>Galéria</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">{gallery.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="text-sm text-graphite/70">/g/{gallery.slug}</p>
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${gallery.isActive ? "bg-sage/15 text-sage" : "bg-ink/5 text-graphite"}`}>
              {gallery.isActive ? "Aktív" : "Archivált"}
            </span>
            <span className="rounded-full bg-brass/10 px-3 py-1 text-xs font-medium text-brass">
              {galleryDeliveryLabel(gallery.deliveryMode)}
            </span>
            {gallery.customer ? (
              <Link
                href={`/admin/clients/${gallery.customer.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink/5 px-3 py-1 text-xs font-medium text-graphite hover:bg-ink/10"
              >
                <UserRound size={13} />
                {gallery.customer.coupleName} · {customerTypeLabel(gallery.customer.customerType)}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-700">
                <UserRound size={13} />
                Nincs ügyfélhez rendelve
              </span>
            )}
            {gallery.project ? (
              <Link
                href={`/admin/clients/${gallery.project.customerId}?tab=projects`}
                className="inline-flex items-center gap-1.5 rounded-full bg-brass/10 px-3 py-1 text-xs font-medium text-brass hover:bg-brass/15"
              >
                <Camera size={13} />
                {gallery.project.title}
              </Link>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <CopyPublicLinkButton slug={gallery.slug} url={galleryPublicUrl} variant="primary" />
          <GalleryDeliveryEmailComposer
            galleryId={gallery.id}
            galleryTitle={gallery.title}
            galleryUrl={galleryPublicUrl}
            recipient={gallery.clientEmail || gallery.customer?.primaryEmail || ""}
            replyTo={gallery.admin.siteSettings?.contactEmail || gallery.admin.email}
            defaultSubject={deliveryEmailDraft.subject}
            defaultMessage={deliveryEmailDraft.message}
            coverImageUrl={deliveryEmailCoverPhoto?.previewUrl || deliveryEmailCoverPhoto?.imageUrl || null}
            coverPositionX={gallery.coverPositionX ?? 50}
            coverPositionY={gallery.coverPositionY ?? 50}
            logoUrl={gallery.admin.siteSettings?.logoUrl ?? null}
            photographerName={gallery.admin.siteSettings?.businessName || gallery.admin.name}
            language={customerLanguage}
            hasPhotos={deliveryEmailPhotoCount > 0}
          />
          <ButtonLink href={galleryPublicUrl} variant="secondary">
            <ExternalLink size={16} />
            Publikus nézet
          </ButtonLink>
        </div>
      </div>
      <div className="mb-6">
        <GalleryTabController tabs={renderedGalleryTabs} initialTab={activeTab} />
      </div>

      <div className="mb-5 space-y-3">
        {flags.saved ? <Alert title="Galéria mentve." variant="success" /> : null}
        {flags.photoAdded ? <Alert title="Fotók feltöltve." variant="success" /> : null}
        {flags.bulkDelete && flags.bulkDelete !== "none" ? <Alert title={`${flags.bulkDelete} kép törölve.`} variant="success" /> : null}
        {flags.bulkDelete === "none" ? <Alert title="Nem volt törölhető kijelölt kép." variant="error" /> : null}
        {flags.bulkHide && flags.bulkHide !== "none" ? <Alert title={`${flags.bulkHide} kép elrejtve a publikus galériából.`} variant="success" /> : null}
        {flags.bulkHide === "none" ? <Alert title="Nem volt elrejthető kijelölt kép." variant="error" /> : null}
        {flags.bulkMove && flags.bulkMove !== "none" && flags.bulkMove !== "section" ? <Alert title={`${flags.bulkMove} kép áthelyezve.`} variant="success" /> : null}
        {flags.bulkMove === "none" ? <Alert title="Nem volt áthelyezhető kijelölt kép." variant="error" /> : null}
        {flags.bulkMove === "section" ? <Alert title="A kiválasztott címke nem található." variant="error" /> : null}
        {flags.sectionCreated ? <Alert title="Címke létrehozva." variant="success" /> : null}
        {flags.sectionDeleted ? <Alert title="Címke törölve." variant="success">A benne lévő képek az általános galériában maradtak.</Alert> : null}
        {flags.sectionOrdered ? <Alert title="Címke sorrend mentve." variant="success" /> : null}
        {flags.sectionError === "missing" ? <Alert title="Adj meg egy címke nevet." variant="error" /> : null}
        {flags.sectionError === "order" ? <Alert title="A címkék sorrendjét nem sikerült menteni." variant="error" /> : null}
        {flags.duplicateCleanup && flags.duplicateCleanup !== "none" ? (
          <Alert title={`${flags.duplicateCleanup} duplikált fotó törölve.`} variant="success" />
        ) : null}
        {flags.duplicateCleanup === "none" ? <Alert title="Nem találtam törölhető duplikátumot." variant="info" /> : null}
        {flags.mediaProcessing === "queued" ? <Alert title="Hiányzó előnézetek újra sorba állítva." variant="success" /> : null}
        {flags.mediaProcessing === "none" ? <Alert title="Nincs újraindítható előnézet." variant="info" /> : null}
        {flags.videoThumbnail === "updated" ? <Alert title="Videó thumbnail mentve." variant="success" /> : null}
        {flags.videoThumbnail === "missing" ? <Alert title="Válassz ki egy képet a videó thumbnailhez." variant="error" /> : null}
        {flags.videoThumbnail === "missing-photo" ? <Alert title="A videó nem található." variant="error" /> : null}
        {flags.videoThumbnail === "type" ? <Alert title="A videó thumbnail csak képfájl lehet." variant="error" /> : null}
        {flags.videoThumbnail === "not-video" ? <Alert title="Thumbnailt csak videóhoz tudsz beállítani." variant="error" /> : null}
        {flags.videoThumbnail === "storage" ? <Alert title="A videó thumbnail feltöltése nem sikerült." variant="error" /> : null}
        {flags.clientLink ? <Alert title="Ügyfél kezelő link létrehozva." variant="success" /> : null}
        {flags.lightroom === "token" ? <Alert title="Lightroom feltöltési token létrehozva." variant="success">Másold el most, később csak újragenerálni lehet.</Alert> : null}
        {flags.lightroom === "disabled" ? <Alert title="Lightroom feltöltési cél kikapcsolva." variant="success" /> : null}
        {flags.zip === "queued" ? <Alert title="ZIP csomag feldolgozásra beütemezve." variant="success" /> : null}
        {flags.zip === "manual-uploaded" ? <Alert title="Kész ZIP feltöltve." variant="success">A vendég letöltés most ezt a csomagot használja.</Alert> : null}
        {flags.zip === "already-running" ? <Alert title="A ZIP készítése már fut." variant="info" /> : null}
        {flags.zip === "already-ready" ? <Alert title="A ZIP már kész, újraindításra nem volt szükség." variant="success" /> : null}
        {flags.zip === "deleted" ? <Alert title="ZIP csomag törölve." variant="success">A hozzá tartozó R2 fájlok is törölve lettek.</Alert> : null}
        {flags.zip === "delete-active" ? <Alert title="Futó ZIP-et nem lehet törölni." variant="error">Várd meg, amíg befejeződik vagy hibára fut, utána törölhető.</Alert> : null}
        {flags.zip === "manual-required" ? (
          <Alert title="A ZIP nem indult el automatikusan." variant="info">
            Indítsd el az online ZIP készítést vagy tölts fel saját ZIP-et, amikor a galéria végleges.
          </Alert>
        ) : null}
        {flags.zip === "downloads-disabled" ? <Alert title="A letöltés ki van kapcsolva ehhez a galériához." variant="error" /> : null}
        {flags.downloadEmail === "resent" ? <Alert title="A letöltési e-mail újraküldve." variant="success" /> : null}
        {flags.downloadEmail === "missing" ? <Alert title="Nem található újraküldhető letöltési kérés." variant="error" /> : null}
        {flags.zip === "no-photos" ? <Alert title="Nincs letölthető fotó a galériában." variant="error" /> : null}
        {flags.zip === "not-active" ? <Alert title="Ez a galéria nem aktív." variant="error" /> : null}
        {flags.zip === "proofing-pending" ? <Alert title="A galéria még nem került átadásra." variant="error" /> : null}
        {flags.coverSet ? <Alert title="Borítókép beállítva." variant="success" /> : null}
        {flags.coverPosition ? <Alert title="Borítókép pozíciója mentve." variant="success" /> : null}
        {flags.design ? <Alert title="Galéria stílus mentve." variant="success" /> : null}
        {flags.proofingInvite === "sent" ? <Alert title="Válogató link elküldve emailben." variant="success" /> : null}
        {flags.proofingInvite === "missing-email" ? (
          <Alert title="Hiányzik az ügyfél email címe." variant="error">
            Add meg az ügyfél e-mail címét a galéria beállításaiban vagy a nyers feltöltésnél.
          </Alert>
        ) : null}
        {flags.proofingInvite === "failed" ? (
          <Alert title="A válogató email küldése nem sikerült." variant="error">
            {gallery.proofingInviteEmailError ?? "Ellenőrizd a Resend beállításokat, majd próbáld újra."}
          </Alert>
        ) : null}
        {flags.deliveryEmail === "sent" ? <Alert title="Kész képek email elküldve az ügyfélnek." variant="success" /> : null}
        {flags.deliveryEmail === "missing-email" ? (
          <Alert title="Hiányzik az ügyfél email címe." variant="error">
            Add meg az ügyfél e-mail címét a galéria beállításaiban, majd próbáld újra.
          </Alert>
        ) : null}
        {flags.deliveryEmail === "no-final-photos" ? (
          <Alert title="Még nincs feltöltött kész kép." variant="error">
            Előbb töltsd fel a kidolgozott képeket, utána tudod átadni a galériát az ügyfélnek.
          </Alert>
        ) : null}
        {flags.deliveryEmail === "failed" ? (
          <Alert title="A kész képek email küldése nem sikerült." variant="error">
            {gallery.finalDeliveryEmailError ?? "Ellenőrizd a Resend beállításokat, majd próbáld újra."}
          </Alert>
        ) : null}
        {flags.proofingStatus ? <Alert title="Ügyfélválogató státusz frissítve." variant="success" /> : null}
        {flags.ordered ? <Alert title="Fotósorrend frissítve." variant="success" /> : null}
        {flags.archived ? <Alert title="Galéria archiválva." variant="success">A publikus link most nem elérhető.</Alert> : null}
        {flags.activated ? <Alert title="Galéria aktiválva." variant="success">A publikus link újra elérhető.</Alert> : null}
        {flags.error === "slug" ? (
          <Alert title="Ez a slug már foglalt." variant="error">Adj meg egy egyedi publikus linket.</Alert>
        ) : null}
        {flags.error === "missing" ? <Alert title="Hiányzó kötelező mező." variant="error" /> : null}
        {flags.error === "email" ? <Alert title="Érvénytelen email cím." variant="error" /> : null}
        {flags.error === "customer" ? <Alert title="Válassz érvényes ügyfelet." variant="error" /> : null}
        {flags.error === "project" ? <Alert title="Válassz az ügyfélhez tartozó projektet." variant="error" /> : null}
        {flags.error === "stripe_required" ? (
          <Alert title="A fizetős galériához előbb Stripe kapcsolat kell." variant="error">
            Kösd össze a saját Stripe fiókodat a Beállítások / Integrációk alatt, utána választható a megvásárolható galéria mód.
          </Alert>
        ) : null}
        {flags.error === "price_required" ? (
          <Alert title="Adj meg árat a fizetős galériához." variant="error">
            A megvásárolható galéria csak pozitív árral menthető.
          </Alert>
        ) : null}
        {flags.photoError === "missing" ? <Alert title="Nem választottál ki fotót." variant="error" /> : null}
        {flags.photoError === "storage" ? (
          <Alert title="A feltöltés nem sikerült." variant="error">
            Ellenőrizd az R2 bucket nevét, endpointját és a hozzáférési kulcsokat Vercelben.
          </Alert>
        ) : null}
      </div>

      {proofingGallery ? (
        <ProofingInviteComposer
          galleryTitle={gallery.title}
          language={customerLanguage}
          galleryId={gallery.id}
          recipient={gallery.clientEmail}
          cover={emailCover}
          {...galleryEmailIdentity(gallery.admin)}
          galleryUrl={proofingPublicUrl}
          defaultSubject={proofingInviteDraft.subject}
          defaultMessage={proofingInviteDraft.message}
          autoOpen={flags.proofingInvitePrompt === "1"}
          alreadySent={Boolean(gallery.proofingInviteSentAt)}
          showTrigger={false}
        />
      ) : null}

      <div className="space-y-6">
        <div data-gallery-tab-panel="photos" hidden={activeTab !== "photos"}>
          <div className="space-y-8">
            <section className="rounded-lg border border-ink/10 bg-white p-6 shadow-soft">
              <details className="mb-6 rounded-md border border-ink/10 bg-paper">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <Columns3 size={16} />
                    Címkék és anchor blokkok
                  </span>
                  <span className="text-xs font-medium uppercase tracking-[0.14em] text-graphite/55">Opcionális</span>
                </summary>
                <div className="border-t border-ink/10 p-5">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div>
                    <p className={sectionMetaClass}>Galéria címkék</p>
                    <h2 className="mt-2 text-xl font-semibold text-ink">Anchor blokkok a publikus galériában</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-graphite/70">
                      Hozz létre címkéket feltöltés előtt, majd az upload panelen válaszd ki, hova kerüljenek az új képek. A címkék sorrendje lesz a publikus galéria blokk-sorrendje is.
                    </p>
                  </div>
                  <form action={createGallerySectionAction.bind(null, gallery.id)} className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-md">
                    <input
                      name="title"
                      placeholder="pl. Készülődés"
                      className="h-11 min-w-0 flex-1 rounded-md border border-ink/15 bg-paper px-3 text-sm text-ink outline-none transition placeholder:text-graphite/45 focus:border-ink/50"
                    />
                    <FormSubmitButton className="h-11 px-4" pendingLabel="Mentés...">
                      <Plus size={16} />
                      Címke
                    </FormSubmitButton>
                  </form>
                </div>
                {gallery.sections.length > 0 ? (
                  <GallerySectionSortableList
                    galleryId={gallery.id}
                    sections={gallery.sections.map((section) => ({
                      id: section.id,
                      title: section.title,
                      count: sectionPhotoCounts.get(section.id) ?? 0
                    }))}
                  />
                ) : (
                  <div className="mt-5 rounded-md border border-dashed border-ink/15 bg-paper px-4 py-4 text-sm text-graphite/70">
                    Még nincs címke. A publikus galéria egyben jelenik meg, a feltöltés pedig a megszokott módon működik.
                  </div>
                )}
                </div>
              </details>
              <div>
                <PhotoUploadForm
                  galleryId={gallery.id}
                  galleryMode={gallery.galleryMode}
                  defaultDeliveryStage={defaultPhotoDeliveryStageForGalleryMode(gallery.galleryMode)}
                  proofingInviteSent={Boolean(gallery.proofingInviteSentAt)}
                  framed={false}
                  sections={gallery.sections.map((section) => ({ id: section.id, title: section.title }))}
                  resumableSessions={resumableUploadSessions}
                />
              </div>
            </section>
            <MediaProcessingStatus galleryId={gallery.id} photos={mediaProcessingPhotos} jobs={gallery.mediaProcessingJobs} />
            <PhotoManager
              coverPhotoId={gallery.coverPhotoId}
              galleryId={gallery.id}
              galleryMode={gallery.galleryMode}
              photos={initialPhotoPage.photos}
              photoSummary={photoSummary}
              filteredPhotoCount={initialPhotoPage.totalCount}
              sections={gallery.sections.map((section) => ({ id: section.id, title: section.title }))}
              activeSet={flags.photoSet}
              activeSearch={flags.photoSearch}
              selectedPhotoIds={selectedPhotoIds}
            />
          </div>
        </div>

        <div data-gallery-tab-panel="activity" hidden={activeTab !== "activity"}>
          <div className="space-y-6">
            <div>
              <p className={sectionMetaClass}>Ügyfélaktivitás</p>
              <h2 className="mt-2 text-xl font-semibold text-ink">Válogatások, megtekintések és letöltések</h2>
              <p className="mt-2 text-sm text-graphite/70">Minden ügyféloldali esemény egyetlen, áttekinthető munkaterületen.</p>
            </div>
            {proofingGallery ? (
              <ProofingStatusPanel
                galleryId={gallery.id}
                status={gallery.proofingStatus}
                updatedAt={gallery.proofingStatusUpdatedAt}
                metrics={{
                  rawPhotoCount,
                  selectedPhotoCount: selectedPhotoIds.length,
                  submittedListCount,
                  finalPhotoCount,
                  clientEmail: gallery.clientEmail,
                  proofingInviteSentAt: gallery.proofingInviteSentAt,
                  finalDeliveryEmailSentAt: gallery.finalDeliveryEmailSentAt
                }}
              />
            ) : null}
            {proofingGallery ? (
              <section className="rounded-md border border-ink/12 bg-white p-4">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                  <div>
                    <div className={sectionMetaClass}>
                      <Download size={15} />
                      Kész képek átadása
                    </div>
                    <h2 className="mt-2 text-lg font-semibold text-ink">
                      {gallery.proofingStatus === PROOFING_STATUS_DELIVERED ? "A kész képek át vannak adva" : "Kész anyag publikálása"}
                    </h2>
                    <p className="mt-1 text-sm text-graphite/70">
                      Ha feltöltötted a kidolgozott képeket, ezzel váltod át az ügyfél galériáját a kész képekre. Onnantól a letöltések is ezekből készülnek.
                    </p>
                    <p className="mt-3 text-sm font-medium text-ink">Kész képek: {finalPhotoCount}</p>
                    <div className="mt-4 grid gap-3 text-sm text-graphite md:grid-cols-2">
                      <div className="rounded-md bg-paper px-3 py-2">
                        <p className={sectionMetaClass}>Ügyfél email</p>
                        <p className="mt-1 font-medium text-ink">{gallery.clientEmail ?? "Nincs megadva"}</p>
                      </div>
                      <div className="rounded-md bg-paper px-3 py-2">
                        <p className={sectionMetaClass}>Átadás email</p>
                        <p className="mt-1 font-medium text-ink">
                          {gallery.finalDeliveryEmailSentAt
                            ? `${gallery.finalDeliveryEmailSentAt.toLocaleString("hu-HU", { timeZone: APP_TIME_ZONE })} · ${gallery.finalDeliveryEmailSentTo ?? gallery.clientEmail ?? ""}`
                            : gallery.finalDeliveryEmailError
                              ? "Hibás"
                              : "Még nem lett kiküldve"}
                        </p>
                      </div>
                    </div>
                    {!gallery.clientEmail ? (
                      <p className="mt-3 text-sm text-red-700">Az e-mail címzettjét küldés előtt megadhatod a levélszerkesztőben.</p>
                    ) : null}
                    <div className="mt-5 rounded-md border border-ink/10 bg-paper/80 p-4">
                      <p className={sectionMetaClass}>Fizetés / hozzáférés váz</p>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div className="rounded-md border border-sage/20 bg-paper px-3 py-3">
                          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <Landmark size={16} />
                            Most: számla és utalás
                          </div>
                          <p className="mt-2 text-sm leading-6 text-graphite/70">
                            Az átadás elérhetővé teszi a kész képeket, és megnyitja a levélszerkesztőt. E-mail csak a szerkesztő Küldés gombjára kattintva megy ki.
                          </p>
                        </div>
                        <div className="rounded-md border border-ink/10 bg-paper px-3 py-3">
                          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <CreditCard size={16} />
                            Később: Stripe kártyás fizetés
                          </div>
                          <p className="mt-2 text-sm leading-6 text-graphite/70">
                            Ide kerül majd a kártyás fizetés: sikeres Stripe fizetés után a rendszer automatikusan átadhatja a kész galériát.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <form action={updateGalleryProofingStatusAction.bind(null, gallery.id, PROOFING_STATUS_DELIVERED)}>
                      <FormSubmitButton
                        variant={gallery.proofingStatus === PROOFING_STATUS_DELIVERED ? "secondary" : "primary"}
                        disabled={finalPhotoCount === 0 || gallery.proofingStatus === PROOFING_STATUS_DELIVERED}
                        className={finalPhotoCount === 0 || gallery.proofingStatus === PROOFING_STATUS_DELIVERED ? "opacity-60" : ""}
                        pendingLabel="Átadás..."
                      >
                        Kész képek átadása és levél szerkesztése
                      </FormSubmitButton>
                    </form>
                    {gallery.proofingStatus === PROOFING_STATUS_DELIVERED ? (
                      <ProofingInviteComposer kind="final" galleryId={gallery.id} galleryTitle={gallery.title} language={customerLanguage} recipient={gallery.clientEmail} {...galleryEmailIdentity(gallery.admin)} galleryUrl={galleryPublicUrl} cover={finalEmailCover} defaultSubject={finalEmailDraft.subject} defaultMessage={finalEmailDraft.message} alreadySent={Boolean(gallery.finalDeliveryEmailSentAt)} autoOpen={flags.finalDeliveryPrompt === "1"} />
                    ) : null}
                  </div>
                </div>
              </section>
            ) : null}
            {proofingGallery ? (
              <PhotoUploadForm
                galleryId={gallery.id}
                galleryMode={gallery.galleryMode}
                defaultDeliveryStage={PHOTO_DELIVERY_STAGE_FINAL}
                deliveryStageMode="fixed"
                sections={gallery.sections.map((section) => ({ id: section.id, title: section.title }))}
                resumableSessions={resumableUploadSessions}
                title="Kész képek feltöltése"
                description="Ide töltsd fel a kidolgozott képeket, amelyeket az ügyfél kiválasztott. Ezek külön kész képként kerülnek a galériába."
              />
            ) : null}
            {proofingGallery ? (
              <section className="rounded-md border border-ink/12 bg-white p-4">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                  <div>
                    <div className={sectionMetaClass}>
                      <KeyRound size={15} />
                      Válogató link
                    </div>
                    <h2 className="mt-2 text-lg font-semibold text-ink">Normál galéria link válogatáshoz</h2>
                    <p className="mt-1 text-sm text-graphite/70">
                      Nyers válogatásnál ezt a galéria linket kapja meg az ügyfél. Itt tud kedvenceket jelölni és leadni, melyik képeket szeretné megvenni.
                    </p>
                    <div className="mt-4 grid gap-3 text-sm text-graphite md:grid-cols-2">
                      <div className="rounded-md bg-paper px-3 py-2">
                        <p className={sectionMetaClass}>Ügyfél email</p>
                        <p className="mt-1 font-medium text-ink">{gallery.clientEmail ?? "Nincs megadva"}</p>
                      </div>
                      <div className="rounded-md bg-paper px-3 py-2">
                        <p className={sectionMetaClass}>Válogató email</p>
                        <p className="mt-1 font-medium text-ink">
                          {gallery.proofingInviteSentAt
                            ? `${gallery.proofingInviteSentAt.toLocaleString("hu-HU", { timeZone: APP_TIME_ZONE })} · ${gallery.proofingInviteSentTo ?? gallery.clientEmail ?? ""}`
                            : "Még nem lett kiküldve"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <ProofingInviteComposer
                      galleryTitle={gallery.title}
                      language={customerLanguage}
                      galleryId={gallery.id}
                      recipient={gallery.clientEmail}
                      cover={emailCover}
                      {...galleryEmailIdentity(gallery.admin)}
                      galleryUrl={proofingPublicUrl}
                      defaultSubject={proofingInviteDraft.subject}
                      defaultMessage={proofingInviteDraft.message}
                      alreadySent={Boolean(gallery.proofingInviteSentAt)}
                    />
                    <CopyPublicLinkButton
                      slug={gallery.slug}
                      url={proofingPublicUrl}
                      label="Válogató link másolása"
                    />
                  </div>
                </div>
              </section>
            ) : null}
            <FavoriteListsLog lists={gallery.favoriteLists} mode={proofingGallery ? "proofing" : "favorites"} />
            <div className="border-t border-ink/10 pt-6"><p className={sectionMetaClass}>Megtekintések</p></div>
            <ViewLog views={gallery.views} />
            <ViewLocationMap
              points={locationPoints}
              title="Album megtekintések térképe"
              description="Összesített helyszínek kizárólag ennek a galériának a publikus megnyitásaiból. Görgetéssel vagy csippentéssel nagyítható."
            />
            <div className="border-t border-ink/10 pt-6"><p className={sectionMetaClass}>Letöltések</p></div>
            <PhotoDownloadLog downloads={gallery.photoDownloads} />
            <ZipPreparationStatus galleryId={gallery.id} packages={publicDownloadPackages} photoCount={photoSummary.length} canPrepareZip={canPrepareZip} />
            <DownloadLog galleryId={gallery.id} downloads={publicDownloadEntries} packages={publicDownloadPackages.slice(0, 8)} />
          </div>
        </div>

        <div data-gallery-tab-panel="appearance" hidden={activeTab !== "appearance"}>
          <div className="space-y-6">
            {coverPositionControlProps ? <CoverPositionControl {...coverPositionControlProps} returnTab="appearance" /> : null}
            <form
              action={updateGalleryDesignAction.bind(null, gallery.id)}
              className="rounded-lg border border-ink/10 bg-white p-6 shadow-soft"
              data-gallery-design-form
            >
              <GalleryDesignLiveControls />
              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                <div>
                  <p className={sectionMetaClass}>Megjelenés</p>
                  <h2 className="mt-2 text-xl font-semibold text-ink">Galéria dizájn</h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-graphite/70">
                    Válaszd ki a publikus galéria alapnézetét, majd finomhangold a közös megjelenési beállításokat.
                  </p>
                </div>
                <span className="inline-flex w-fit rounded-full bg-sage/15 px-3 py-1 text-xs font-medium text-sage">
                  {selectedGalleryDesignLabel}
                </span>
              </div>

              <div className="mt-5 grid items-stretch gap-3 lg:grid-cols-3">
                {GALLERY_DESIGNS.map((design) => {
                  const selected = selectedGalleryDesign === design.key;
                  const coverSticky = design.key === GALLERY_DESIGN_COVER_STICKY;
                  const fullscreenCover = design.key === GALLERY_DESIGN_FULLSCREEN_COVER;

                  return (
                    <label key={design.key} className="block h-full cursor-pointer">
                      <input
                        type="radio"
                        name="galleryDesign"
                        value={design.key}
                        defaultChecked={selected}
                        className="peer sr-only"
                      />
                      <div className="flex h-full flex-col rounded-lg border border-ink/10 bg-white p-3 transition peer-checked:border-ink peer-checked:bg-paper peer-checked:shadow-soft">
                        <div className="flex min-h-28 items-start gap-3">
                          <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-md ${
                              selected ? "bg-ink text-white" : "bg-paper text-graphite"
                            }`}
                          >
                            <Palette size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className={sectionMetaClass}>{design.eyebrow}</p>
                            <h3 className="mt-1 text-lg font-semibold text-ink">{design.label}</h3>
                            <p className="mt-2 min-h-10 overflow-hidden text-sm leading-5 text-graphite/70 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]">
                              {design.description}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium ${
                              selected ? "bg-sage/15 text-sage" : "bg-ink/5 text-graphite"
                            }`}
                          >
                            {selected ? <Check size={13} /> : null}
                            {selected ? "Kiválasztva" : "Választható"}
                          </span>
                        </div>

                        <div className="mt-3 overflow-hidden rounded-md border border-ink/10 bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] lg:mt-auto">
                          {fullscreenCover ? (
                            <div style={{ backgroundColor: selectedGalleryBackgroundColor }}>
                              <div className="relative h-32 overflow-hidden bg-ink">
                                {designPreviewCoverPhoto ? (
                                  <Image
                                    src={designPreviewCoverPhoto.previewUrl || designPreviewCoverPhoto.imageUrl}
                                    alt={designPreviewCoverPhoto.filename}
                                    fill
                                    unoptimized
                                    className="object-cover"
                                    sizes="(min-width: 1024px) 320px, 90vw"
                                    style={{ objectPosition: `${gallery.coverPositionX ?? 50}% ${gallery.coverPositionY ?? 50}%` }}
                                  />
                                ) : (
                                  <div className="absolute inset-0 bg-graphite" />
                                )}
                                <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(17,17,17,0.04),rgba(17,17,17,0.18)_48%,rgba(17,17,17,0.62))]" />
                                <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-4" style={{ color: accessibleGalleryHeroTextColor }}>
                                  <div className="min-w-0">
                                    <p className="text-[9px] font-bold uppercase tracking-[0.16em] opacity-85">SPETLY</p>
                                    <div className="mt-1 flex gap-1">
                                      <span className="size-1.5 rounded-full bg-current opacity-80" />
                                      <span className="size-1.5 rounded-full bg-current opacity-80" />
                                      <span className="size-1.5 rounded-full bg-current opacity-80" />
                                    </div>
                                  </div>
                                  <div className="min-w-0 text-right">
                                    <p
                                      className="max-w-[8ch] font-semibold leading-[0.92] drop-shadow"
                                      style={{ fontFamily: selectedGalleryTitleFont.family, fontSize: `${Math.max(22, previewTitleSize - 6)}px` }}
                                    >
                                      {gallery.title}
                                    </p>
                                    <p className="mt-1 text-[9px] font-semibold uppercase opacity-80">Private Galerie</p>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center justify-between border-b border-ink/10 bg-white px-3 py-2">
                                <div className="min-w-0">
                                  <div className="h-3 w-28 max-w-full rounded" style={{ backgroundColor: selectedGalleryBodyTextColor }} />
                                  <div className="mt-1.5 h-2 w-20 rounded opacity-30" style={{ backgroundColor: selectedGalleryBodyTextColor }} />
                                </div>
                                <div className="flex shrink-0 gap-1.5">
                                  <span className="grid size-6 place-items-center rounded border border-ink/10 bg-white text-graphite">
                                    <Heart size={13} />
                                  </span>
                                  <span className="grid size-6 place-items-center rounded bg-ink text-white">
                                    <Download size={13} />
                                  </span>
                                  <span className="grid size-6 place-items-center rounded border border-ink/10 bg-white text-graphite">
                                    <Share2 size={13} />
                                  </span>
                                </div>
                              </div>
                              <div
                                className="grid grid-cols-3 p-2"
                                style={{ gap: `${Math.max(2, Math.round(selectedPublicGridGap / 2))}px` }}
                              >
                                {[42, 58, 42].map((height, index) => {
                                  const previewPhoto = designPreviewGridPhotos[index];

                                  return (
                                    <div
                                      key={`${design.key}-preview-${index}`}
                                      className="relative overflow-hidden bg-white shadow-sm"
                                      style={{
                                        height: `${height}px`,
                                        borderRadius: `${Math.max(2, Math.round(selectedPublicImageRadius / 2))}px`
                                      }}
                                    >
                                      {previewPhoto ? (
                                        <Image
                                          src={previewPhoto.previewUrl || previewPhoto.imageUrl}
                                          alt={previewPhoto.filename}
                                          fill
                                          unoptimized
                                          className="object-cover"
                                          sizes="120px"
                                        />
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : coverSticky ? (
                            <div style={{ backgroundColor: selectedGalleryBackgroundColor }}>
                              <div className="relative h-28 overflow-hidden bg-ink">
                                {designPreviewCoverPhoto ? (
                                  <Image
                                    src={designPreviewCoverPhoto.previewUrl || designPreviewCoverPhoto.imageUrl}
                                    alt={designPreviewCoverPhoto.filename}
                                    fill
                                    unoptimized
                                    className="object-cover"
                                    sizes="(min-width: 1024px) 420px, 90vw"
                                    style={{ objectPosition: `${gallery.coverPositionX ?? 50}% ${gallery.coverPositionY ?? 50}%` }}
                                  />
                                ) : (
                                  <div className="absolute inset-0 bg-graphite" />
                                )}
                                <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(17,17,17,0.12),rgba(17,17,17,0.56))]" />
                                <div className="absolute inset-x-4 bottom-4" style={{ color: accessibleGalleryHeroTextColor }}>
                                  <p className="text-[10px] font-semibold uppercase opacity-75">Editorial</p>
                                  <p
                                    className="mt-1 max-w-[9ch] font-semibold leading-[0.95] drop-shadow"
                                    style={{ fontFamily: selectedGalleryTitleFont.family, fontSize: `${Math.max(22, previewTitleSize - 6)}px` }}
                                  >
                                    {gallery.title}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center justify-between border-b border-ink/10 bg-white px-3 py-2">
                                <div className="min-w-0">
                                  <div className="h-3 w-32 max-w-full rounded" style={{ backgroundColor: selectedGalleryBodyTextColor }} />
                                  <div className="mt-1.5 h-2 w-24 rounded opacity-30" style={{ backgroundColor: selectedGalleryBodyTextColor }} />
                                </div>
                                <div className="flex shrink-0 gap-1.5">
                                  <span className="grid size-6 place-items-center rounded border border-ink/10 bg-white text-graphite">
                                    <Heart size={13} />
                                  </span>
                                  <span className="grid size-6 place-items-center rounded bg-ink text-white">
                                    <Download size={13} />
                                  </span>
                                  <span className="grid size-6 place-items-center rounded border border-ink/10 bg-white text-graphite">
                                    <Share2 size={13} />
                                  </span>
                                </div>
                              </div>
                              <div
                                className="grid grid-cols-3 p-2"
                                style={{ gap: `${Math.max(2, Math.round(selectedPublicGridGap / 2))}px` }}
                              >
                                {[42, 58, 42].map((height, index) => {
                                  const previewPhoto = designPreviewGridPhotos[index];

                                  return (
                                    <div
                                      key={`${design.key}-preview-${index}`}
                                      className="relative overflow-hidden bg-white shadow-sm"
                                      style={{
                                        height: `${height}px`,
                                        borderRadius: `${Math.max(2, Math.round(selectedPublicImageRadius / 2))}px`
                                      }}
                                    >
                                      {previewPhoto ? (
                                        <Image
                                          src={previewPhoto.previewUrl || previewPhoto.imageUrl}
                                          alt={previewPhoto.filename}
                                          fill
                                          unoptimized
                                          className="object-cover"
                                          sizes="140px"
                                        />
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2 p-2" style={{ backgroundColor: selectedGalleryBackgroundColor }}>
                              <div className="relative h-20 overflow-hidden rounded bg-ink/10">
                                {designPreviewCoverPhoto ? (
                                  <Image
                                    src={designPreviewCoverPhoto.previewUrl || designPreviewCoverPhoto.imageUrl}
                                    alt={designPreviewCoverPhoto.filename}
                                    fill
                                    unoptimized
                                    className="object-cover opacity-65"
                                    sizes="(min-width: 1024px) 420px, 90vw"
                                    style={{ objectPosition: `${gallery.coverPositionX ?? 50}% ${gallery.coverPositionY ?? 50}%` }}
                                  />
                                ) : null}
                                <div className="absolute inset-0 bg-white/35" />
                              </div>
                              <div
                                className="mx-auto h-3 w-32 rounded"
                                style={{
                                  backgroundColor: accessibleGalleryHeroTextColor,
                                  fontFamily: selectedGalleryTitleFont.family
                                }}
                              />
                              <div className="mx-auto h-1.5 w-20 rounded bg-graphite/30" />
                              <div
                                className="grid grid-cols-3"
                                style={{ gap: `${Math.max(2, Math.round(selectedPublicGridGap / 2))}px` }}
                              >
                                {[42, 58, 42].map((height, index) => {
                                  const previewPhoto = designPreviewGridPhotos[index];

                                  return (
                                    <div
                                      key={`${design.key}-preview-${index}`}
                                      className="relative overflow-hidden bg-white shadow-sm"
                                      style={{
                                        height: `${height}px`,
                                        borderRadius: `${Math.max(2, Math.round(selectedPublicImageRadius / 2))}px`
                                      }}
                                    >
                                      {previewPhoto ? (
                                        <Image
                                          src={previewPhoto.previewUrl || previewPhoto.imageUrl}
                                          alt={previewPhoto.filename}
                                          fill
                                          unoptimized
                                          className="object-cover"
                                          sizes="140px"
                                        />
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <input
                type="hidden"
                name="classicGradientIntensity"
                value={selectedClassicGradientIntensity}
                disabled={selectedGalleryDesign === GALLERY_DESIGN_CLASSIC}
                data-gallery-design-fallback={GALLERY_DESIGN_CLASSIC}
              />

              <details className="mt-5 rounded-lg border border-ink/10 bg-paper">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2">
                    <Palette size={16} />
                    Megjelenési beállítások
                  </span>
                  <span className="text-xs font-medium uppercase tracking-[0.14em] text-graphite/55">Opciók</span>
                </summary>

                <div className="grid gap-3 border-t border-ink/10 p-3 lg:grid-cols-2">
                <div
                  className="rounded-md border border-ink/10 bg-white p-3"
                  hidden={selectedGalleryDesign !== GALLERY_DESIGN_CLASSIC}
                  data-gallery-design-option={GALLERY_DESIGN_CLASSIC}
                >
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Timeless átmenet
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A Timeless hero alsó világos átmenetének erőssége. 0-nál alig látszik, 100-nál erős, puha kifutást ad.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">
                        Átmenet
                        <span>{selectedClassicGradientIntensity}%</span>
                      </span>
                      <input
                        type="range"
                        name="classicGradientIntensity"
                        min={0}
                        max={100}
                        step={1}
                        defaultValue={selectedClassicGradientIntensity}
                        disabled={selectedGalleryDesign !== GALLERY_DESIGN_CLASSIC}
                        className="w-full accent-ink"
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3 lg:col-span-2">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Betűtípusok
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        Külön állítható a nagy hero cím és a galéria többi szövegének betűtípusa.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Hero cím</span>
                        <select
                          name="galleryTitleFont"
                          defaultValue={selectedGalleryTitleFont.key}
                          className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                        >
                          {GALLERY_TITLE_FONTS.map((font) => (
                            <option key={font.key} value={font.key}>
                              {font.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Galéria szövegek</span>
                        <select
                          name="galleryBodyFont"
                          defaultValue={selectedGalleryBodyFont.key}
                          className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                        >
                          {GALLERY_TITLE_FONTS.map((font) => (
                            <option key={font.key} value={font.key}>
                              {font.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <p className="rounded-md bg-paper px-3 py-2 text-sm text-graphite/70">
                      Hero: {selectedGalleryTitleFont.description}
                    </p>
                    <p className="rounded-md bg-paper px-3 py-2 text-sm text-graphite/70">
                      Szövegek: {selectedGalleryBodyFont.description}
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3 lg:col-span-2">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-start">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Szöveg színek
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        Külön állítható a borító szövege és a borító alatti galéria szövegeinek alapszíne.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block space-y-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Hero szöveg</span>
                        <div className="flex items-center gap-2 rounded-md border border-ink/15 bg-white px-2 py-2">
                          <input
                            type="color"
                            name="galleryTextColor"
                            defaultValue={selectedGalleryTextColor}
                            className="size-8 shrink-0 cursor-pointer rounded border border-ink/10 bg-white"
                          />
                          <span className="font-mono text-xs uppercase text-graphite">{selectedGalleryTextColor}</span>
                        </div>
                      </label>
                      <label className="block space-y-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Galéria szöveg</span>
                        <div className="flex items-center gap-2 rounded-md border border-ink/15 bg-white px-2 py-2">
                          <input
                            type="color"
                            name="galleryBodyTextColor"
                            defaultValue={selectedGalleryBodyTextColor}
                            className="size-8 shrink-0 cursor-pointer rounded border border-ink/10 bg-white"
                          />
                          <span className="font-mono text-xs uppercase text-graphite">{selectedGalleryBodyTextColor}</span>
                        </div>
                      </label>
                    </div>
                  </div>
                  <p
                    className={`mt-3 rounded-md px-3 py-2 text-sm leading-5 ${
                      galleryHeroTextColorAdjusted
                        ? "border border-brass/20 bg-brass/10 text-ink"
                        : "bg-paper text-graphite/70"
                    }`}
                  >
                    {galleryHeroTextColorAdjusted
                      ? `WCAG 2.2 AA: a választott hero szín kontrasztja kevés, ezért a publikus galéria automatikusan ${accessibleGalleryHeroTextColor.toUpperCase()} színt használ.`
                      : "WCAG 2.2 AA védelem aktív: ha a hero szín nem éri el a 4,5:1 kontrasztot, a publikus galéria automatikusan világos vagy sötét színre vált."}
                  </p>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Hero cím mérete
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A borítóképen megjelenő nagy cím maximális mérete. Mobilon automatikusan kisebb lesz.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Méret</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          name="galleryTitleSize"
                          min={48}
                          max={128}
                          step={2}
                          defaultValue={selectedGalleryTitleSize}
                          className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                        />
                        <span className="text-sm font-medium text-graphite">px</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3 lg:col-span-2">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <ImageIcon size={16} />
                        Galéria logó
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        Kapcsold ki vagy be a márkabeállításokban feltöltött logót, és add meg a magasságát. Minden galériastílusnál érvényes.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px] sm:items-end">
                      <label className="flex h-11 items-center justify-between gap-3 rounded-md border border-ink/15 bg-white px-3 text-sm font-semibold text-ink">
                        <span>Megjelenik</span>
                        <input
                          type="checkbox"
                          name="showGalleryLogo"
                          value="on"
                          defaultChecked={gallery.showGalleryLogo}
                          className="size-4 accent-ink"
                        />
                        <input type="hidden" name="showGalleryLogo" value="off" />
                      </label>
                      <label className="block space-y-2">
                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Méret</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            name="galleryLogoSize"
                            min={32}
                            max={140}
                            step={4}
                            defaultValue={selectedGalleryLogoSize}
                            className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                          />
                          <span className="text-sm font-medium text-graphite">px</span>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <label className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Mail size={16} />
                        Kapcsolat box
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A publikus Timeless galériában megjelenő „Fotograf kontaktieren / Fragen zur Galerie?” doboz ki- és bekapcsolása.
                      </p>
                    </div>
                    <span className="inline-flex w-fit items-center gap-3 rounded-full border border-ink/10 bg-white px-3 py-2 text-sm font-semibold text-ink">
                      <input
                        type="checkbox"
                        name="showContactBox"
                        defaultChecked={gallery.showContactBox}
                        className="size-4 accent-ink"
                      />
                      Megjelenik
                    </span>
                  </label>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Galéria háttérszín
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A publikus galéria oldalának alap háttere. Minden stílusnál érvényes.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Háttér</span>
                      <div className="flex items-center gap-2 rounded-md border border-ink/15 bg-white px-2 py-2">
                        <input
                          type="color"
                          name="galleryBackgroundColor"
                          defaultValue={selectedGalleryBackgroundColor}
                          className="size-8 shrink-0 cursor-pointer rounded border border-ink/10 bg-white"
                        />
                        <span className="font-mono text-xs uppercase text-graphite">{selectedGalleryBackgroundColor}</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Columns3 size={16} />
                        Mobil fotórács
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        Állítsd be, hány oszlopban jelenjenek meg a képek telefonon. Asztali nézetben továbbra is automatikus, reszponzív rácsot használunk.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Telefonos oszlopok</span>
                      <select
                        name="publicColumnCount"
                        defaultValue={Math.min(3, Math.max(1, gallery.publicColumnCount))}
                        className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                      >
                        <option value="1">1 oszlop</option>
                        <option value="2">2 oszlop</option>
                        <option value="3">3 oszlop</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Columns3 size={16} />
                        Képek közti tér
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A publikus fotórács képei közti távolság pixelben. 0 és 32 px között állítható.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Távolság</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          name="publicGridGap"
                          min={0}
                          max={32}
                          step={1}
                          defaultValue={selectedPublicGridGap}
                          className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                        />
                        <span className="text-sm font-medium text-graphite">px</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="rounded-md border border-ink/10 bg-white p-3">
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px] lg:items-center">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <Palette size={16} />
                        Képek lekerekítése
                      </p>
                      <p className="mt-1 text-sm leading-6 text-graphite/70">
                        A publikus galéria fotóinak saroklekerekítése pixelben. 0 és 32 px között állítható.
                      </p>
                    </div>
                    <label className="block space-y-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-graphite/55">Lekerekítés</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          name="publicImageRadius"
                          min={0}
                          max={32}
                          step={1}
                          defaultValue={selectedPublicImageRadius}
                          className="h-11 w-full rounded-md border border-ink/15 bg-white px-3 text-sm text-ink outline-none transition focus:border-ink/50"
                        />
                        <span className="text-sm font-medium text-graphite">px</span>
                      </div>
                    </label>
                  </div>
                </div>
                </div>
              </details>

              <div className="mt-6 flex justify-end border-t border-ink/10 pt-5">
                <FormSubmitButton pendingLabel="Mentés...">Stílus mentése</FormSubmitButton>
              </div>
            </form>
          </div>
        </div>

        <div data-gallery-tab-panel="settings" hidden={activeTab !== "settings"}>
          <div className="space-y-8">
            <details className="rounded-lg border border-ink/10 bg-white shadow-soft">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2"><KeyRound size={17} /> Ügyfél kezelő link</span>
                <span className="text-xs font-medium uppercase tracking-[0.14em] text-graphite/55">Speciális</span>
              </summary>
              <div className="flex flex-col justify-between gap-4 border-t border-ink/10 p-5 md:flex-row md:items-center">
                <div>
                  <h2 className="text-lg font-semibold text-ink">Saját kép-elrejtő felület az ügyfélnek</h2>
                  <p className="mt-1 max-w-3xl text-sm leading-6 text-graphite/70">Külön kezelőfelület, ahol az ügyfél elrejtheti a publikus galériából és a ZIP-ből kihagyandó képeket. A fájlok nem törlődnek.</p>
                  <p className="mt-3 text-sm text-graphite/70">{gallery.clientAccessToken ? `/client/${gallery.slug}?token=${gallery.clientAccessToken}` : "Még nincs létrehozott kezelő link."}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                  {gallery.clientAccessToken ? (
                    <>
                      <CopyClientLinkButton slug={gallery.slug} token={gallery.clientAccessToken} label="Kezelő link másolása" />
                      <ButtonLink href={`/client/${gallery.slug}?token=${gallery.clientAccessToken}`} variant="secondary"><ExternalLink size={16} /> Megnyitás</ButtonLink>
                    </>
                  ) : (
                    <form action={generateClientAccessLinkAction.bind(null, gallery.id)}>
                      <FormSubmitButton pendingLabel="Létrehozás..."><KeyRound size={16} /> Link létrehozása</FormSubmitButton>
                    </form>
                  )}
                </div>
              </div>
            </details>
            <GalleryForm
              gallery={gallery}
              customers={customers}
              projects={projects}
              selectedCustomerId={gallery.customerId}
              selectedProjectId={gallery.projectId}
              stripeReady={Boolean(stripeIntegration?.chargesEnabled)}
              guestUploadUrl={guestUploadUrl}
              lightroomToken={flags.lightroomToken ?? null}
              lightroomUploadTargetUrl={lightroomUploadTargetUrl}
              lightroomUploadsUrl={lightroomUploadsUrl}
            />
            <UploadSessionLog sessions={gallery.uploadSessions} />
            <GalleryDangerZone galleryId={gallery.id} isActive={gallery.isActive} />
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
