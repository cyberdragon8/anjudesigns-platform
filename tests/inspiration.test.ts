import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sniffImage } from "@/lib/inspiration/image-type";
import { extractPagePreview } from "@/lib/inspiration/page-preview";
import { parseBoardFeed, parseBoardUrl } from "@/lib/inspiration/pinterest";
import { isPrivateAddress } from "@/lib/net/safe-fetch";

describe("isPrivateAddress", () => {
  it("blocks loopback, private, link local and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1", "not-an-ip"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });
  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "172.32.0.1", "151.101.1.140", "2606:4700:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});

describe("extractPagePreview", () => {
  const html = `<html><head><title>Coastal Living &amp; Dining</title>
    <meta property="og:image" content="/media/hero.jpg"><meta name="description" content="A relaxed home.">
    </head><body>
    <img src="/assets/logo.png"><img src="/media/hero.jpg"><img src="tiny.jpg" width="40" height="40">
    <img data-src="https://cdn.example.com/a.jpg" src="data:image/gif;base64,AAAA">
    <img srcset="/b-400.jpg 400w, /b-1200.jpg 1200w" src="/b-400.jpg"><img src="/vector.svg">
    </body></html>`;
  const preview = extractPagePreview(html, "https://example.com/rooms/living");

  it("decodes entities in titles", () => {
    expect(extractPagePreview("<title>Interior Design Brisbane &mdash; Anju Designs &#038; Co</title>", "https://example.com").title).toBe("Interior Design Brisbane, Anju Designs & Co");
  });
  it("reads the title and description", () => {
    expect(preview.title).toBe("Coastal Living & Dining");
    expect(preview.description).toBe("A relaxed home.");
  });
  it("lists real images once each, lead image first, skipping logos, tiny images, placeholders and vectors", () => {
    expect(preview.images).toEqual(["https://example.com/media/hero.jpg", "https://cdn.example.com/a.jpg", "https://example.com/b-1200.jpg"]);
  });
});

describe("pinterest", () => {
  it("accepts board links in their common forms", () => {
    expect(parseBoardUrl("https://www.pinterest.com.au/anjudesigns/coastal-living/")?.feedUrl).toBe("https://www.pinterest.com/anjudesigns/coastal-living.rss");
    expect(parseBoardUrl("au.pinterest.com/anjudesigns/coastal-living")?.username).toBe("anjudesigns");
  });
  it("rejects pins, profiles, other sites and lookalike hosts", () => {
    for (const bad of ["https://www.pinterest.com/pin/12345/", "https://www.pinterest.com/anjudesigns/", "https://example.com/a/b/", "https://pinterest.com.evil.io/a/b/", "not a link", "https://www.pinterest.com/a/b/c/d/"]) {
      expect(parseBoardUrl(bad), bad).toBeNull();
    }
  });
  it("reads pins from the board feed and asks for the larger image", () => {
    const xml = `<?xml version="1.0"?><rss><channel><title>Coastal Living</title>
      <item><title>Linen sofa</title><link>https://au.pinterest.com/pin/111/</link>
      <description>&lt;a href=&quot;x&quot;&gt;&lt;img src=&quot;https://i.pinimg.com/236x/aa/bb/cc/abc.jpg&quot;&gt;&lt;/a&gt;Linen sofa</description><guid>https://au.pinterest.com/pin/111/</guid></item>
      <item><title>No image</title><link>https://au.pinterest.com/pin/222/</link><description>text only</description></item>
      <item><title>Other host</title><link>https://au.pinterest.com/pin/333/</link><description>&lt;img src=&quot;https://evil.example/x.jpg&quot;&gt;</description></item>
      </channel></rss>`;
    expect(parseBoardFeed(xml)).toEqual({
      title: "Coastal Living",
      pins: [{ externalId: "pinterest:111", title: "Linen sofa", link: "https://au.pinterest.com/pin/111/", imageUrl: "https://i.pinimg.com/736x/aa/bb/cc/abc.jpg" }],
    });
  });
});

describe("sniffImage", () => {
  it("recognises real image files and rejects everything else", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))?.contentType).toBe("image/jpeg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))?.contentType).toBe("image/png");
    expect(sniffImage(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
  });
});
