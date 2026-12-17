import { createHash } from "node:crypto";
import { createPresignedPhotoDownloadUrl, loadPhotoObjectBuffer } from "@/lib/storage";

// Keep in sync with IrisMoment's MobileGalleryDelivery. The email cover must
// reveal neither the gallery token nor the paths of any other objects.
export function irisDeliveryKey(token: string, part: string) {
  const hash = createHash("sha256").update(token + ":" + part).digest("hex");
  return "irismoment/gallery-v1/" + hash + "." + part.split(".").at(-1);
}

const formats = new Set(["png", "jpg", "jpeg", "tif", "tiff", "heic", "webp"]);
const signingMargin = 5;

export async function resolveIrisDelivery(token: string, load = loadPhotoObjectBuffer, sign = createPresignedPhotoDownloadUrl) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const key = (part: string) => irisDeliveryKey(token, part);
  const bytes = await load({ r2Key: key("index.json") });
  if (bytes.length > 64 * 1024) return null;
  const { version, expiresAt, images } = JSON.parse(bytes.toString("utf8"));
  if (version !== 1 || !Number.isSafeInteger(expiresAt) || !Array.isArray(images) ||
      !images.length || images.length > 500 || !images.every(image =>
        image && formats.has(image.ext) && Number.isSafeInteger(image.bytes) && image.bytes > 0)) return null;
  const seconds = expiresAt - Math.floor(Date.now() / 1000);
  if (seconds <= signingMargin || seconds > 604800 + 60) return null;
  const expiresIn = Math.min(604800, seconds - signingMargin);
  const url = (part: string, filename?: string) => sign({ r2Key: key(part), filename, expiresIn });
  // The manifest cannot supply storage keys, filenames, URLs or redirect targets.
  return {
    expiresAt,
    archive: await url("all.zip", "Irisbilder.zip"),
    images: await Promise.all(images.map(async ({ ext, bytes }: { ext: string; bytes: number }, i: number) => {
      const filename = "Irisbild-" + String(i + 1).padStart(2, "0") + "." + ext;
      const [preview, original] = await Promise.all([
        url("preview-" + i + ".jpg"), url("image-" + i + "." + ext, filename)
      ]);
      return { filename, bytes, preview, original };
    }))
  };
}
