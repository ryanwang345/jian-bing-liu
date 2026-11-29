import { NextResponse } from "next/server";
import { getCfEnv, getMenuImagesBucket } from "@/lib/cf-bindings";

const ALLOWED_WIDTHS = [128, 256, 384, 512, 640, 828, 1080, 1280];

function parseTargetWidth(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  for (const w of ALLOWED_WIDTHS) {
    if (n <= w) return w;
  }
  return 1280;
}

function parseQuality(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 40) return 58;
  return Math.min(82, Math.round(n));
}

function resolveOutputFormat(request: Request): "image/avif" | "image/webp" {
  const accept = request.headers.get("accept") || "";
  return accept.includes("image/avif") ? "image/avif" : "image/webp";
}

function getEdgeCache(): Cache | null {
  try {
    const globalCaches = globalThis.caches as
      | (CacheStorage & { default?: Cache })
      | undefined;
    return globalCaches?.default ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  const { key: segments } = await context.params;
  if (
    !segments ||
    segments.length === 0 ||
    segments.some(
      (seg) => !seg || seg === "." || seg === ".." || seg.includes("\\")
    )
  ) {
    return new NextResponse("Invalid media key", { status: 400 });
  }

  const url = new URL(request.url);
  const targetWidth = parseTargetWidth(url.searchParams.get("w"));
  const targetQuality = parseQuality(url.searchParams.get("q"));
  const outputFormat = resolveOutputFormat(request);
  const effectiveQuality =
    outputFormat === "image/avif"
      ? Math.max(40, Math.round(targetQuality * 0.85))
      : targetQuality;
  const objectKey = segments.join("/");

  const edgeCache = getEdgeCache();
  const cacheUrl = new URL(url.toString());
  if (targetWidth) {
    cacheUrl.searchParams.set("_fmt", outputFormat === "image/avif" ? "avif" : "webp");
  }
  const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
  if (edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) return cached;
    } catch {
      // Ignore cache match errors
    }
  }

  const env = await getCfEnv();

  // Virtual prefix `/api/media/asset/<filename>` for resizing static `/public/images/*` assets
  if (segments[0] === "asset") {
    const assetRelative = segments.slice(1).join("/");
    if (!assetRelative) {
      return new NextResponse("Invalid asset key", { status: 400 });
    }
    const staticAssetUrl = new URL(`/images/${assetRelative}`, url.origin);
    if (!env?.ASSETS?.fetch) {
      return NextResponse.redirect(staticAssetUrl, 307);
    }

    const assetRes = await env.ASSETS.fetch(new Request(staticAssetUrl.toString()));
    if (!assetRes.ok || !assetRes.body) {
      return new NextResponse("Not found", { status: 404 });
    }

    const fallbackContentType =
      assetRes.headers.get("Content-Type") || "image/webp";

    if (targetWidth && env.IMAGES && !assetRelative.toLowerCase().endsWith(".svg")) {
      try {
        const result = await env.IMAGES.input(assetRes.body)
          .transform({
            width: targetWidth,
            height: Math.round(targetWidth * 2),
            fit: "scale-down",
          })
          .output({ format: outputFormat, quality: effectiveQuality });
        const imgRes = result.response();
        if (imgRes.ok) {
          const outHeaders = new Headers();
          outHeaders.set("Content-Type", outputFormat);
          outHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
          outHeaders.set("Vary", "Accept");
          const response = new NextResponse(imgRes.body, {
            status: 200,
            headers: outHeaders,
          });
          if (edgeCache) {
            try {
              await edgeCache.put(cacheKey, response.clone());
            } catch {
              // Ignore cache put errors
            }
          }
          return response;
        }
      } catch {
        // Re-fetch unresized asset below if transform fails
      }
    }

    const passthroughRes = env.ASSETS
      ? await env.ASSETS.fetch(new Request(staticAssetUrl.toString()))
      : assetRes;
    const outHeaders = new Headers();
    outHeaders.set("Content-Type", fallbackContentType);
    outHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
    return new NextResponse(passthroughRes.body, {
      status: 200,
      headers: outHeaders,
    });
  }

  const bucket = await getMenuImagesBucket();
  if (!bucket) {
    return new NextResponse("R2 bucket not configured", { status: 404 });
  }

  const object = await bucket.get(objectKey);
  if (!object) {
    return new NextResponse("Not found", { status: 404 });
  }

  const headers = new Headers();
  headers.set(
    "Content-Type",
    object.httpMetadata?.contentType || "image/webp"
  );
  headers.set(
    "Cache-Control",
    object.httpMetadata?.cacheControl || "public, max-age=31536000, immutable"
  );
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }

  if (targetWidth && env?.IMAGES) {
    try {
      const result = await env.IMAGES.input(object.body)
        .transform({
          width: targetWidth,
          height: Math.round(targetWidth * 2),
          fit: "scale-down",
        })
        .output({ format: outputFormat, quality: effectiveQuality });
      const imgRes = result.response();
      if (imgRes.ok) {
        const transformedHeaders = new Headers();
        transformedHeaders.set("Content-Type", outputFormat);
        transformedHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
        transformedHeaders.set("Vary", "Accept");
        const response = new NextResponse(imgRes.body, {
          status: 200,
          headers: transformedHeaders,
        });
        if (edgeCache) {
          try {
            await edgeCache.put(cacheKey, response.clone());
          } catch {
            // Ignore cache put errors
          }
        }
        return response;
      }
    } catch {
      // Fallback: re-read original R2 object cleanly below if stream was consumed
      const fallbackObj = await bucket.get(objectKey);
      if (fallbackObj) {
        return new NextResponse(fallbackObj.body, { status: 200, headers });
      }
    }
  }

  return new NextResponse(object.body, { status: 200, headers });
}
