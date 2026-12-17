import type { Prisma } from "@prisma/client";

export function publicGalleryMediaDownloadWhere(galleryId: string, mediaId: string): Prisma.PhotoWhereInput {
  return {
    id: mediaId,
    galleryId,
    isClientHidden: false
  };
}

export function galleryMediaCanUseSingleDownload(mediaType: string, paidGallery: boolean) {
  return !paidGallery || mediaType !== "video";
}

export function galleryMediaDownloadFallbackFilename(mediaType: string) {
  return mediaType === "video" ? "video.mp4" : "photo.jpg";
}
