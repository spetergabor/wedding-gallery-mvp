export const MAX_PHOTO_ZOOM = 3;

export function clampPhotoZoom(value: number) {
  return Number.isFinite(value) ? Math.min(MAX_PHOTO_ZOOM, Math.max(1, value)) : 1;
}

// Crop coordinates are percentages of the extra image area on each axis.
export function albumPhotoScale(sourceWidth: number, sourceHeight: number, width: number, height: number, zoom: number) {
  return Math.max(width / sourceWidth, height / sourceHeight) * clampPhotoZoom(zoom);
}

export function albumPhotoCropRect(
  sourceWidth: number, sourceHeight: number, width: number, height: number,
  zoom: number, cropX: number, cropY: number
) {
  const scale = albumPhotoScale(sourceWidth, sourceHeight, width, height, zoom);
  const cropWidth = Math.max(1, Math.round(width / scale));
  const cropHeight = Math.max(1, Math.round(height / scale));
  return {
    left: Math.round((sourceWidth - cropWidth) * cropX / 100),
    top: Math.round((sourceHeight - cropHeight) * cropY / 100),
    width: cropWidth,
    height: cropHeight
  };
}
