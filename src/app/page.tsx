import { preload } from "react-dom";
import { HomeView } from "@/components/views/HomeView";
import { restaurant } from "@/data/restaurant";
import cloudflareImageLoader from "@/lib/cf-image-loader";
import { getShowcasePosts } from "@/lib/showcase-posts";
import { getFeaturedMenuItems } from "@/lib/menu-service";
import { getInitialReviewsForSsr } from "@/lib/reviews-service";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteContent } from "@/lib/site-content-service";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: `${restaurant.name} (${restaurant.chineseName}) | Authentic Chinese Street Food in Camden`,
  description: restaurant.description.en,
  path: "/",
});

export default async function HomePage() {
  const [initialReviews, featuredItems, { posts }, siteContent] =
    await Promise.all([
      getInitialReviewsForSsr(),
      getFeaturedMenuItems(),
      getShowcasePosts(true),
      getSiteContent(),
    ]);

  const heroPhoto = siteContent.home.hero.mainPhoto;
  if (heroPhoto) {
    const widths = [384, 512, 640, 828, 1080, 1280];
    const srcSet = widths
      .map(
        (w) =>
          `${cloudflareImageLoader({ src: heroPhoto, width: w, quality: 62 })} ${w}w`
      )
      .join(", ");
    preload(cloudflareImageLoader({ src: heroPhoto, width: 640, quality: 62 }), {
      as: "image",
      imageSrcSet: srcSet,
      imageSizes: "(max-width: 640px) 320px, (max-width: 1024px) calc(100vw - 2rem), 56vw",
      fetchPriority: "high",
    });
  }

  return (
    <HomeView
      initialReviews={initialReviews}
      featuredItems={featuredItems}
      posts={posts}
    />
  );
}
