import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
import { flowImageEdge, flowUploadLimit } from "./flow-project";
import { deletePhotoObject, loadPhotoObjectBuffer, savePhotoObject } from "./storage";

type PhotoKeys = { r2Key: string; thumbnailR2Key: string };

// Gallery storage may have a public CDN. Only the workspace-scoped database
// record holds the random key that opens this photo and its thumbnail.
function seal(bytes: Buffer, key: Buffer, path: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(path));
  const payload = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), payload]);
}

export async function readFlowPhoto(r2Key: string, encryptionKey: string) {
  const bytes = await loadPhotoObjectBuffer({ r2Key });
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(encryptionKey, "base64"), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(r2Key));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
}

export async function prepareFlowPhoto(file: File) {
  if (!file.size || file.size > flowUploadLimit) return null;
  const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 64_000_000 });
  const metadata = await input.metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format) || (metadata.pages ?? 1) !== 1) return null;
  const photo = await input.rotate()
    .resize(flowImageEdge, flowImageEdge, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();
  const thumbnail = await sharp(photo)
    .resize(384, 384, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  return { photo, thumbnail };
}

export async function removeFlowObjects(photos: PhotoKeys[]) {
  for (let i = 0; i < photos.length; i += 5) {
    await Promise.all(photos.slice(i, i + 5).flatMap(({ r2Key, thumbnailR2Key }) => [
      deletePhotoObject(r2Key),
      deletePhotoObject(thumbnailR2Key),
    ]));
  }
}

export async function storeFlowPhoto(images: { photo: Buffer; thumbnail: Buffer }) {
  const root = "flow-photos/" + randomUUID();
  const keys = { r2Key: root + ".bin", thumbnailR2Key: root + "-thumb.bin" };
  const key = randomBytes(32);
  const full = seal(images.photo, key, keys.r2Key);
  const small = seal(images.thumbnail, key, keys.thumbnailR2Key);
  const writes = await Promise.allSettled([
    savePhotoObject({ r2Key: keys.r2Key, bytes: full }),
    savePhotoObject({ r2Key: keys.thumbnailR2Key, bytes: small }),
  ]);
  if (writes.some((write) => write.status === "rejected")) {
    await removeFlowObjects([keys]);
    throw new Error("Could not store the reference photo.");
  }
  return { ...keys, encryptionKey: key.toString("base64"), fileSize: full.length + small.length };
}
