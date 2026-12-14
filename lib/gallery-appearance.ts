const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export const GALLERY_TITLE_FONTS = [
  {
    key: "playfair",
    label: "Playfair",
    description: "Elegáns, editorial alapértelmezés.",
    family: '"Playfair Display", Georgia, serif'
  },
  {
    key: "cormorant",
    label: "Cormorant",
    description: "Klasszikus, finom esküvői karakter.",
    family: '"Cormorant Garamond", Georgia, serif'
  },
  {
    key: "lora",
    label: "Lora",
    description: "Lágy, jól olvasható serif.",
    family: '"Lora", Georgia, serif'
  },
  {
    key: "inter",
    label: "Inter",
    description: "Modern, letisztult sans.",
    family: "Inter, ui-sans-serif, system-ui, sans-serif"
  },
  {
    key: "montserrat",
    label: "Montserrat",
    description: "Határozott, prémium brand hangulat.",
    family: '"Montserrat", Arial, sans-serif'
  }
] as const;

export type GalleryTitleFontKey = (typeof GALLERY_TITLE_FONTS)[number]["key"];
export type GalleryBodyFontKey = GalleryTitleFontKey;

export function normalizeGalleryTextColor(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const color = value.trim();

  return HEX_COLOR_PATTERN.test(color) ? color.toLowerCase() : null;
}

export function galleryTextColorOrDefault(value: unknown, fallback: string) {
  return normalizeGalleryTextColor(value) ?? fallback;
}

export function normalizeGalleryBackgroundColor(value: unknown) {
  return normalizeGalleryTextColor(value);
}

export function galleryBackgroundColorOrDefault(value: unknown, fallback = "#f8f7f4") {
  return normalizeGalleryBackgroundColor(value) ?? fallback;
}

export function normalizeGalleryBodyTextColor(value: unknown) {
  return normalizeGalleryTextColor(value);
}

export function galleryBodyTextColorOrDefault(value: unknown, fallback = "#111111") {
  return normalizeGalleryBodyTextColor(value) ?? fallback;
}

function colorChannelToLinear(value: number) {
  const channel = value / 255;

  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export function galleryColorRelativeLuminance(value: unknown) {
  const color = normalizeGalleryTextColor(value);

  if (!color) {
    return null;
  }

  const r = Number.parseInt(color.slice(1, 3), 16);
  const g = Number.parseInt(color.slice(3, 5), 16);
  const b = Number.parseInt(color.slice(5, 7), 16);

  return 0.2126 * colorChannelToLinear(r) + 0.7152 * colorChannelToLinear(g) + 0.0722 * colorChannelToLinear(b);
}

export function galleryColorContrastRatio(foreground: unknown, background: unknown) {
  const foregroundLuminance = galleryColorRelativeLuminance(foreground);
  const backgroundLuminance = galleryColorRelativeLuminance(background);

  if (foregroundLuminance === null || backgroundLuminance === null) {
    return null;
  }

  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

export function ensureWcagAaGalleryTextColor(
  preferredColor: unknown,
  backgroundColor: unknown,
  minimumContrast = 4.5
) {
  const background = normalizeGalleryTextColor(backgroundColor) ?? "#ffffff";
  const preferred = normalizeGalleryTextColor(preferredColor) ?? "#111111";
  const preferredContrast = galleryColorContrastRatio(preferred, background) ?? 0;

  if (preferredContrast >= minimumContrast) {
    return preferred;
  }

  const dark = "#111111";
  const light = "#ffffff";
  const darkContrast = galleryColorContrastRatio(dark, background) ?? 0;
  const lightContrast = galleryColorContrastRatio(light, background) ?? 0;

  return lightContrast > darkContrast ? light : dark;
}

function normalizePixelValue(value: unknown, fallback: number, min: number, max: number) {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : Number.NaN;

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

export function normalizeGalleryGridGap(value: unknown, fallback = 8) {
  return normalizePixelValue(value, fallback, 0, 32);
}

export function normalizeGalleryImageRadius(value: unknown, fallback = 8) {
  return normalizePixelValue(value, fallback, 0, 32);
}

export function normalizeClassicGradientIntensity(value: unknown, fallback = 100) {
  return normalizePixelValue(value, fallback, 0, 100);
}

export function normalizeGalleryTitleFont(value: unknown): GalleryTitleFontKey {
  if (typeof value !== "string") {
    return "playfair";
  }

  return GALLERY_TITLE_FONTS.some((font) => font.key === value) ? (value as GalleryTitleFontKey) : "playfair";
}

export function galleryTitleFontDefinition(value: unknown) {
  const key = normalizeGalleryTitleFont(value);

  return GALLERY_TITLE_FONTS.find((font) => font.key === key) ?? GALLERY_TITLE_FONTS[0];
}

export function normalizeGalleryBodyFont(value: unknown): GalleryBodyFontKey {
  if (typeof value !== "string") {
    return "inter";
  }

  return GALLERY_TITLE_FONTS.some((font) => font.key === value) ? (value as GalleryBodyFontKey) : "inter";
}

export function galleryBodyFontDefinition(value: unknown) {
  const key = normalizeGalleryBodyFont(value);

  return GALLERY_TITLE_FONTS.find((font) => font.key === key) ?? GALLERY_TITLE_FONTS[3];
}

export function normalizeGalleryTitleSize(value: unknown, fallback = 96) {
  return normalizePixelValue(value, fallback, 48, 128);
}

export function normalizeGalleryLogoSize(value: unknown, fallback = 80) {
  return normalizePixelValue(value, normalizePixelValue(fallback, 80, 32, 140), 32, 140);
}

export function galleryHeroTitleSizeClamp(size: number) {
  const safeSize = normalizeGalleryTitleSize(size);
  const mobileSize = Math.max(44, Math.round(safeSize * 0.54));
  const preferredViewportSize = Math.max(11, Math.round(safeSize / 8));

  return `clamp(${mobileSize}px, ${preferredViewportSize}vw, ${safeSize}px)`;
}
