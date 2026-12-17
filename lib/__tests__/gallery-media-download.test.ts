import assert from "node:assert/strict";
import test from "node:test";
import {
  galleryMediaCanUseSingleDownload,
  galleryMediaDownloadFallbackFilename,
  publicGalleryMediaDownloadWhere
} from "../gallery-media-download";

test("public gallery media lookup accepts visible photos and videos", () => {
  assert.deepEqual(publicGalleryMediaDownloadWhere("gallery-1", "media-1"), {
    id: "media-1",
    galleryId: "gallery-1",
    isClientHidden: false
  });
});

test("single downloads include videos in regular galleries without widening paid photo sales", () => {
  assert.equal(galleryMediaCanUseSingleDownload("image", false), true);
  assert.equal(galleryMediaCanUseSingleDownload("video", false), true);
  assert.equal(galleryMediaCanUseSingleDownload("image", true), true);
  assert.equal(galleryMediaCanUseSingleDownload("video", true), false);
});

test("video downloads retain a useful fallback extension", () => {
  assert.equal(galleryMediaDownloadFallbackFilename("video"), "video.mp4");
  assert.equal(galleryMediaDownloadFallbackFilename("image"), "photo.jpg");
});
