import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/metadata";

// Search engines may read the few pages meant for anyone and the brand pictures those pages use. Everything
// else is behind sign in or opened from a private link, and is closed to them. Sign In is allowed here so
// that crawlers can read the instruction on the page itself not to list it.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/privacy$", "/terms$", "/sign-in$", "/brand/"], disallow: "/" },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
