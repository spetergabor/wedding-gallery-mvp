import assert from "node:assert/strict";
import test from "node:test";
import { albumPhotoCropRect, clampPhotoZoom } from "../album-photo-crop";

test("old spreads and invalid zoom inputs retain cover sizing", () => {
  assert.equal(clampPhotoZoom(NaN), 1);
  assert.equal(clampPhotoZoom(0.5), 1);
  assert.equal(clampPhotoZoom(9), 3);
  assert.deepEqual(albumPhotoCropRect(6000, 4000, 2000, 1000, 1, 50, 50), {
    left: 0, top: 500, width: 6000, height: 3000
  });
});

test("zoom keeps the crop anchor in place and allows dragging to both edges", () => {
  const frame = [6000, 4000, 2000, 1000, 2] as const;
  assert.deepEqual(albumPhotoCropRect(...frame, 50, 50), { left: 1500, top: 1250, width: 3000, height: 1500 });
  assert.deepEqual(albumPhotoCropRect(...frame, 0, 100), { left: 0, top: 2500, width: 3000, height: 1500 });
  assert.deepEqual(albumPhotoCropRect(...frame, 100, 0), { left: 3000, top: 0, width: 3000, height: 1500 });
});

test("a portrait in a landscape frame matches the editor at zoom and offset", () => {
  const crop = albumPhotoCropRect(3000, 4500, 2400, 1200, 2.5, 25, 75);
  assert.deepEqual(crop, { left: 450, top: 2925, width: 1200, height: 600 });
});
