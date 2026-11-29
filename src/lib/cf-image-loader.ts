import type { ImageLoaderProps } from "next/image";
import menuPhotoSources from "@/data/menu-photo-sources.json";

const IMAGE_SOURCE_MAP = menuPhotoSources as Record<string, string>;
const WIDTH_BUCKETS = [128, 256, 384, 512, 640, 828, 1080, 1280];

function snapWidth(requested: number): number {
  for (const w of WIDTH_BUCKETS) {
    if (requested <= w) return w;
  }
  return 1280;
}

export default function cloudflareImageLoader({
  src,
  width,
  quality,
}: ImageLoaderProps): string {
  if (
    !src ||
    src.startsWith("data:") ||
    src.startsWith("blob:") ||
    src.toLowerCase().endsWith(".svg")
  ) {
    return src;
  }

  const targetW = snapWidth(width);
  const targetQ = Math.min(80, Math.max(45, quality ?? 58));

  // Avoid redirect hop for mapped /images/*.webp files by targeting /api/media/site/... directly
  if (src in IMAGE_SOURCE_MAP) {
    try {
      const mappedUrl = new URL(IMAGE_SOURCE_MAP[src]);
      return `${mappedUrl.pathname}?w=${targetW}&q=${targetQ}`;
    } catch {
      // Fall through cleanly
    }
  }

  if (src.startsWith("/api/media/")) {
    const cleanPath = src.split("?")[0];
    return `${cleanPath}?w=${targetW}&q=${targetQ}`;
  }

  if (src.startsWith("/images/")) {
    const relativeName = src.slice("/images/".length).split("?")[0];
    return `/api/media/asset/${relativeName}?w=${targetW}&q=${targetQ}`;
  }

  if (src.startsWith("https://jianbingliu.uk/api/media/")) {
    try {
      const parsed = new URL(src);
      return `${parsed.pathname}?w=${targetW}&q=${targetQ}`;
    } catch {
      return src;
    }
  }

  return src;
}
