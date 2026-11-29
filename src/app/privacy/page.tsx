import { PrivacyView } from "@/components/views/PrivacyView";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildPageMetadata({
  title: "Privacy & Cookie Notice",
  description:
    "How Jian Bing Liu (124 Camden Rd, London NW1 9EE) protects your personal data under UK GDPR, the Data Protection Act 2018, and PECR strictly necessary cookie rules.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return <PrivacyView />;
}
