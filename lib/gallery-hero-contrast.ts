import "server-only";

import { unstable_cache } from "next/cache";
import sharp from "sharp";
import {
  ensureWcagAaGalleryTextColor,
  galleryBackgroundColorOrDefault,
  galleryTextColorOrDefault,
  normalizeClassicGradientIntensity,
  normalizeGalleryTextColor
} from "@/lib/gallery-appearance";
import {
  GALLERY_DESIGN_CLASSIC,
  GALLERY_DESIGN_COVER_STICKY,
  GALLERY_DESIGN_FULLSCREEN_COVER,
  normalizeGalleryDesign
} from "@/lib/gallery-design";
import { getR2KeyFromPublicUrl, loadPhotoObjectBuffer } from "@/lib/storage";

type Rgb = { r: number; g: number; b: number };

type ResolveGalleryHeroTextColorInput = {
  preferredColor: unknown;
  backgroundColor: unknown;
  design: unknown;
  classicGradientIntensity: unknown;
  coverImageUrl?: string | null;
  coverPositionX?: number | null;
  coverPositionY?: number | null;
};

function clampChannel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseHexColor(value: unknown): Rgb {
  const color = normalizeGalleryTextColor(value) ?? "#111111";

  return {
    r: Number.parseInt(color.slice(1, 3), 16),
    g: Number.parseInt(color.slice(3, 5), 16),
    b: Number.parseInt(color.slice(5, 7), 16)
  };
}

function rgbToHex(color: Rgb) {
  return `#${[color.r, color.g, color.b]
    .map((channel) => clampChannel(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

function blendColors(background: Rgb, overlay: Rgb, overlayAlpha: number): Rgb {
  const alpha = Math.max(0, Math.min(1, overlayAlpha));

  return {
    r: background.r * (1 - alpha) + overlay.r * alpha,
    g: background.g * (1 - alpha) + overlay.g * alpha,
    b: background.b * (1 - alpha) + overlay.b * alpha
  };
}

function sharpFocalPosition(x: number, y: number) {
  const horizontal = x < 34 ? "west" : x > 66 ? "east" : "";
  const vertical = y < 34 ? "north" : y > 66 ? "south" : "";

  if (!horizontal && !vertical) return "centre";
  if (!horizontal) return vertical;
  if (!vertical) return horizontal;

  return `${vertical}${horizontal}`;
}

const sampleHeroImageColor = unstable_cache(
  async (coverImageUrl: string, coverPositionX: number, coverPositionY: number) => {
    const r2Key = getR2KeyFromPublicUrl(coverImageUrl);
    const bytes = await loadPhotoObjectBuffer({ r2Key, publicUrl: coverImageUrl });
    const { data, info } = await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize(96, 54, {
        fit: "cover",
        position: sharpFocalPosition(coverPositionX, coverPositionY)
      })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const sampleTop = Math.floor(info.height * 0.58);
    let red = 0;
    let green = 0;
    let blue = 0;
    let pixels = 0;

    for (let y = sampleTop; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        const index = (y * info.width + x) * info.channels;
        red += data[index] ?? 0;
        green += data[index + 1] ?? 0;
        blue += data[index + 2] ?? 0;
        pixels += 1;
      }
    }

    if (pixels === 0) {
      throw new Error("The gallery cover image did not contain analyzable pixels.");
    }

    return rgbToHex({ r: red / pixels, g: green / pixels, b: blue / pixels });
  },
  ["gallery-hero-background-color-v1"],
  { revalidate: 7 * 24 * 60 * 60 }
);

function effectiveHeroBackgroundColor({
  sampledImageColor,
  galleryBackgroundColor,
  design,
  classicGradientIntensity
}: {
  sampledImageColor: string;
  galleryBackgroundColor: string;
  design: string;
  classicGradientIntensity: number;
}) {
  const sampled = parseHexColor(sampledImageColor);
  const black = parseHexColor("#111111");

  if (design === GALLERY_DESIGN_FULLSCREEN_COVER) {
    return rgbToHex(blendColors(sampled, black, 0.72));
  }

  if (design === GALLERY_DESIGN_COVER_STICKY) {
    return rgbToHex(blendColors(sampled, black, 0.58));
  }

  if (design === GALLERY_DESIGN_CLASSIC) {
    const darkenedImage = blendColors(sampled, black, 0.25);
    const gradientAlpha = 0.92 * (classicGradientIntensity / 100);

    return rgbToHex(blendColors(darkenedImage, parseHexColor(galleryBackgroundColor), gradientAlpha));
  }

  return galleryBackgroundColor;
}

export async function resolveGalleryHeroTextColor(input: ResolveGalleryHeroTextColorInput) {
  const design = normalizeGalleryDesign(input.design);
  const backgroundColor = galleryBackgroundColorOrDefault(input.backgroundColor);
  const preferredColor = galleryTextColorOrDefault(
    input.preferredColor,
    design === GALLERY_DESIGN_COVER_STICKY || design === GALLERY_DESIGN_FULLSCREEN_COVER
      ? "#ffffff"
      : "#111111"
  );

  if (!input.coverImageUrl) {
    const fallbackBackground =
      design === GALLERY_DESIGN_COVER_STICKY || design === GALLERY_DESIGN_FULLSCREEN_COVER
        ? "#3f3f3f"
        : backgroundColor;

    return ensureWcagAaGalleryTextColor(preferredColor, fallbackBackground);
  }

  try {
    const sampledImageColor = await sampleHeroImageColor(
      input.coverImageUrl,
      input.coverPositionX ?? 50,
      input.coverPositionY ?? 50
    );
    const effectiveBackground = effectiveHeroBackgroundColor({
      sampledImageColor,
      galleryBackgroundColor: backgroundColor,
      design,
      classicGradientIntensity: normalizeClassicGradientIntensity(input.classicGradientIntensity)
    });

    return ensureWcagAaGalleryTextColor(preferredColor, effectiveBackground);
  } catch {
    const fallbackBackground =
      design === GALLERY_DESIGN_COVER_STICKY || design === GALLERY_DESIGN_FULLSCREEN_COVER
        ? "#3f3f3f"
        : backgroundColor;

    return ensureWcagAaGalleryTextColor(preferredColor, fallbackBackground);
  }
}
