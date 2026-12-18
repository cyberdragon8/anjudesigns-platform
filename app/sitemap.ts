import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/metadata";

// Only the pages a search engine may list. The public site has its own sitemap at its own address.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
