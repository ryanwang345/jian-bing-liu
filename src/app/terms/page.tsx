import { TermsView } from "@/components/views/TermsView";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Terms, Allergens & Offer Rules",
  description:
    "Jian Bing Liu UK consumer terms, FSA 14 food allergen & shared-kitchen notice, transparent GBP pricing, and voucher/stamp card promotion rules.",
  path: "/terms",
});

export default function TermsPage() {
  return <TermsView />;
}
