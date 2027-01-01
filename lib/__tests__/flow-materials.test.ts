import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import { flowImageEdge, flowNoteLimit, flowUploadLimit, normalizeFlowNote } from "../flow-project";
import { prepareFlowPhoto, readFlowPhoto, removeFlowObjects, storeFlowPhoto } from "../flow-photos";
import { getLocalUploadPath, STORAGE_DRIVER } from "../storage";

test("flow notes preserve lines and reject blank, oversized and binary text", () => {
  assert.equal(normalizeFlowNote("  Fények\r\nHelyszín \n"), "Fények\nHelyszín");
  assert.equal(normalizeFlowNote("a".repeat(flowNoteLimit))?.length, flowNoteLimit);
  for (const invalid of [" \n\t", "x\0y", "x".repeat(flowNoteLimit + 1)]) {
    assert.equal(normalizeFlowNote(invalid), null);
  }
});

test("reference images are decoded, oriented and resized without keeping EXIF data", async () => {
  const input = await sharp({ create: { width: 2560, height: 1280, channels: 3, background: "red" } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const result = await prepareFlowPhoto(new File([new Uint8Array(input)], "portrait.jpg"));
  assert.ok(result);
  const full = await sharp(result.photo).metadata();
  const small = await sharp(result.thumbnail).metadata();
  assert.equal(full.format, "webp");
  assert.equal(full.exif, undefined);
  assert.equal(full.height, flowImageEdge);
  assert.equal(full.width, flowImageEdge / 2);
  assert.equal(small.height, 384);
  assert.equal(small.width, 192);
});

test("unsupported content cannot pass as a JPEG based on the name or MIME type", async () => {
  const fake = (data: BlobPart) => new File([data], "photo.jpg", { type: "image/jpeg" });
  assert.equal(await prepareFlowPhoto(fake('<svg width="20" height="20"></svg>')), null);
  assert.equal(await prepareFlowPhoto(fake(new Uint8Array(flowUploadLimit + 1))), null);
  await assert.rejects(prepareFlowPhoto(fake("not an image")));
});

test("stored reference images and thumbnails require their own photo key and are removed together", {
  skip: STORAGE_DRIVER !== "local" || !!process.env.VERCEL,
}, async () => {
  const images = { photo: Buffer.from("sample photo"), thumbnail: Buffer.from("sample thumbnail") };
  const stored = await storeFlowPhoto(images);
  try {
    for (const [path, original] of [[stored.r2Key, images.photo], [stored.thumbnailR2Key, images.thumbnail]] as const) {
      const bytes = await readFile(getLocalUploadPath(path));
      assert.equal(bytes.includes(original), false);
      assert.deepEqual(await readFlowPhoto(path, stored.encryptionKey), original);
      await assert.rejects(readFlowPhoto(path, Buffer.alloc(32).toString("base64")));
    }
  } finally {
    await removeFlowObjects([stored]);
  }
  await assert.rejects(readFile(getLocalUploadPath(stored.r2Key)), { code: "ENOENT" });
  await assert.rejects(readFile(getLocalUploadPath(stored.thumbnailR2Key)), { code: "ENOENT" });
});
