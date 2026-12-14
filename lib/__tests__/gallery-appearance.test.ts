import assert from "node:assert/strict";
import test from "node:test";
import {
  ensureWcagAaGalleryTextColor,
  galleryColorContrastRatio,
  galleryColorRelativeLuminance
} from "@/lib/gallery-appearance";

test("WCAG luminance and contrast use the sRGB formula", () => {
  assert.equal(galleryColorRelativeLuminance("#000000"), 0);
  assert.equal(galleryColorRelativeLuminance("#ffffff"), 1);
  assert.equal(galleryColorContrastRatio("#000000", "#ffffff"), 21);
});

test("a compliant preferred hero color is preserved", () => {
  assert.equal(ensureWcagAaGalleryTextColor("#ffffff", "#3f3f3f"), "#ffffff");
  assert.equal(ensureWcagAaGalleryTextColor("#111111", "#f8f7f4"), "#111111");
});

test("a failing hero color is replaced with the higher-contrast alternative", () => {
  assert.equal(ensureWcagAaGalleryTextColor("#777777", "#ffffff"), "#111111");
  assert.equal(ensureWcagAaGalleryTextColor("#333333", "#333333"), "#ffffff");
});
