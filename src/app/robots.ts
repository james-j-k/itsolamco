import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Everything public may be crawled; the admin, the API and the personal links (RSVP, unsubscribe) may not.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/rsvp/", "/unsubscribe"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
