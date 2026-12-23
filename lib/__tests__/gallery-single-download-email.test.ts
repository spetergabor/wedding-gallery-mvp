import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("single gallery file downloads do not require an email address", async () => {
  const actions = await readFile(new URL("../public-actions.ts", import.meta.url), "utf8");
  const start = actions.indexOf("export async function requestGalleryPhotoDownloadAction");
  const end = actions.indexOf("export async function requestGalleryDownloadPackageAction", start);
  const singleDownloadAction = actions.slice(start, end);

  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(singleDownloadAction, /email_required|invalid_email/);
  assert.match(singleDownloadAction, /sessionId:\s*downloadSession\?\.id\s*\?\?\s*null/);
  assert.match(singleDownloadAction, /if\s*\(!downloadSession\s*&&\s*email\)/);

  const gallery = await readFile(new URL("../../components/public-gallery.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(gallery, /singleDownloadPrompt|submitSinglePhotoDownloadEmail/);
});

test("ZIP gallery downloads still require a valid email address", async () => {
  const actions = await readFile(new URL("../public-actions.ts", import.meta.url), "utf8");
  const start = actions.indexOf("export async function requestGalleryDownloadPackageAction");
  const end = actions.indexOf("export async function requestFavoriteListDownloadPackageAction", start);
  const zipDownloadAction = actions.slice(start, end);

  assert.ok(start >= 0 && end > start);
  assert.match(zipDownloadAction, /isValidEmail\(normalizedEmail\)/);
});
