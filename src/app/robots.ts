import type { MetadataRoute } from "next";
import { NOT_INDEXED, PROTECTED } from "@/lib/routes";
import { siteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...new Set([...PROTECTED, ...NOT_INDEXED])] },
    sitemap: `${siteUrl()}/sitemap.xml`,
    host: siteUrl(),
  };
}
