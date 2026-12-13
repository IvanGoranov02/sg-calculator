import { PublicHome } from "@/components/home/PublicHome";
import { publicHomeJsonLd, publicHomeMetadata } from "@/lib/publicHome";

export const metadata = publicHomeMetadata;

/** Public homepage. The dashboard stays at /dashboard and is not indexed. */
export default function HomePage() {
  const jsonLd = JSON.stringify(publicHomeJsonLd()).replace(/</g, "\\u003c");
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <PublicHome />
    </>
  );
}
