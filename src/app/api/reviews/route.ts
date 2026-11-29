import { NextResponse } from "next/server";
import { getDynamicReviews, refreshDynamicReviews } from "@/lib/reviews-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isCronRefresh =
    url.searchParams.get("refresh") === "1" &&
    request.headers.get("x-cron-refresh") === "1";

  const payload = isCronRefresh
    ? await refreshDynamicReviews()
    : await getDynamicReviews();

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": isCronRefresh
        ? "no-store"
        : "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
