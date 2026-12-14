import { describe, expect, it } from "vitest";
import { parseJsonLdProducts } from "@/lib/scraping/jsonld";
import { parseShopifyProducts, shopifyFeedUrl } from "@/lib/scraping/shopify";
import { looksLikeProductUrl, parseSitemap, robotsAllows } from "@/lib/scraping/site";

describe("shopify", () => {
  it("builds the feed address for a shop or a collection", () => {
    expect(shopifyFeedUrl("https://shop.example.com/", 1)).toBe("https://shop.example.com/products.json?limit=250&page=1");
    expect(shopifyFeedUrl("https://shop.example.com/collections/sofas?sort=new", 3)).toBe("https://shop.example.com/collections/sofas/products.json?limit=250&page=3");
    expect(shopifyFeedUrl("https://shop.example.com/collections/all", 2)).toBe("https://shop.example.com/products.json?limit=250&page=2");
  });
  it("reads products, variants and prices in cents", () => {
    const products = parseShopifyProducts(
      {
        products: [
          {
            id: 1,
            handle: "linen-sofa",
            title: "Linen Sofa",
            vendor: "Maker & Co",
            product_type: "Sofas",
            body_html: "<p>A deep <strong>linen</strong> sofa.</p><script>x()</script>",
            images: [{ src: "https://cdn.example.com/sofa.jpg" }],
            variants: [
              { id: 11, title: "3 Seater / Oatmeal", sku: "LS-3-OAT", price: "3499.00", available: true },
              { id: 12, title: "2 Seater / Oatmeal", sku: "", price: "2899.50", available: false },
            ],
          },
          { id: 2, handle: "gift-card", title: "Gift Card", variants: [{ id: 21, title: "Default Title", price: "50.00" }] },
          { id: 3, title: "No handle", variants: [{ id: 31, price: "1" }] },
        ],
      },
      "https://shop.example.com",
    );
    expect(products).toHaveLength(2);
    expect(products[0]).toMatchObject({ externalId: "linen-sofa", brand: "Maker & Co", category: "Sofas", description: "A deep linen sofa.", url: "https://shop.example.com/products/linen-sofa", imageUrl: "https://cdn.example.com/sofa.jpg" });
    expect(products[0].variants).toEqual([
      { externalId: "11", sku: "LS-3-OAT", name: "3 Seater / Oatmeal", retailCents: 349900, tradeCents: null, available: true },
      { externalId: "12", sku: null, name: "2 Seater / Oatmeal", retailCents: 289950, tradeCents: null, available: false },
    ]);
    expect(products[1].variants[0].name).toBe("Standard");
  });
  it("returns nothing for a page that is not a product feed", () => {
    expect(parseShopifyProducts({ error: "nope" }, "https://x.example")).toEqual([]);
    expect(parseShopifyProducts(null, "https://x.example")).toEqual([]);
  });
});

describe("json-ld", () => {
  const page = (data: unknown) => `<html><script type="application/ld+json">${JSON.stringify(data)}</script><script type="application/ld+json">{broken</script></html>`;
  it("reads a product with one offer", () => {
    const [p] = parseJsonLdProducts(page({ "@context": "https://schema.org", "@type": "Product", name: "Oak Side Table", sku: "OST-1", brand: { "@type": "Brand", name: "Timberline" }, image: ["/img/ost.jpg"], description: "<b>Solid</b> oak.", offers: { "@type": "Offer", price: "649.00", priceCurrency: "AUD", availability: "https://schema.org/InStock" } }), "https://shop.example.com/product/oak-side-table");
    expect(p).toMatchObject({ externalId: "OST-1", name: "Oak Side Table", brand: "Timberline", description: "Solid oak.", url: "https://shop.example.com/product/oak-side-table" });
    expect(p.variants).toEqual([{ externalId: "OST-1#0", sku: null, name: "Standard", retailCents: 64900, tradeCents: null, available: true }]);
  });
  it("finds products inside a graph and marks sold out offers", () => {
    const products = parseJsonLdProducts(page({ "@graph": [{ "@type": "WebPage" }, { "@type": ["Product"], name: "Pendant", url: "/p/pendant", offers: [{ sku: "P-BRASS", name: "Brass", price: 420, availability: "http://schema.org/OutOfStock" }] }] }), "https://shop.example.com/x");
    expect(products).toHaveLength(1);
    expect(products[0].externalId).toBe("/p/pendant");
    expect(products[0].variants[0]).toMatchObject({ externalId: "P-BRASS", sku: "P-BRASS", name: "Brass", retailCents: 42000, available: false });
  });
  it("ignores pages with no product data", () => {
    expect(parseJsonLdProducts("<html><body>Hello</body></html>", "https://x.example/")).toEqual([]);
  });
});

describe("site helpers", () => {
  it("reads sitemap indexes and page lists", () => {
    expect(parseSitemap(`<sitemapindex><sitemap><loc>https://x.example/sitemap_products_1.xml?a=1&amp;b=2</loc></sitemap></sitemapindex>`)).toEqual({ sitemaps: ["https://x.example/sitemap_products_1.xml?a=1&b=2"], urls: [] });
    expect(parseSitemap(`<urlset><url><loc>https://x.example/products/a</loc><image:image><image:loc>https://cdn/x.jpg</image:loc></image:image></url><url><loc> https://x.example/pages/about </loc></url></urlset>`).urls).toEqual(["https://x.example/products/a", "https://x.example/pages/about"]);
  });
  it("recognises product pages", () => {
    expect(looksLikeProductUrl("https://x.example/products/linen-sofa")).toBe(true);
    expect(looksLikeProductUrl("https://x.example/product/oak-table/")).toBe(true);
    expect(looksLikeProductUrl("https://x.example/pages/about")).toBe(false);
    expect(looksLikeProductUrl("https://x.example/products/")).toBe(false);
  });
  it("follows robots rules, longest match first", () => {
    const robots = `User-agent: *\nDisallow: /cart\nDisallow: /admin\nAllow: /admin/public\nDisallow: /*?sort=\n\nUser-agent: BadBot\nDisallow: /`;
    expect(robotsAllows(robots, "/products/sofa")).toBe(true);
    expect(robotsAllows(robots, "/cart")).toBe(false);
    expect(robotsAllows(robots, "/admin/settings")).toBe(false);
    expect(robotsAllows(robots, "/admin/public/page")).toBe(true);
    expect(robotsAllows(robots, "/collections/all?sort=price")).toBe(false);
    expect(robotsAllows("User-agent: AnjuStudioBot\nDisallow: /\n\nUser-agent: *\nAllow: /", "/products/a")).toBe(false);
    expect(robotsAllows("", "/anything")).toBe(true);
  });
});

import { parseCsv, productsFromCsv } from "@/lib/catalogue/csv";

describe("csv price lists", () => {
  it("handles quotes, commas, line breaks inside cells and Windows line endings", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"two\nlines",z\r\n\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["two\nlines", "z"],
    ]);
  });
  it("groups rows with the same name into options and reads prices in cents", () => {
    const result = productsFromCsv(`Name,SKU,Variant,Brand,Category,Retail Price,Trade Price,Width mm\nLinen Sofa,LS-3,3 Seater,Maker,Sofas,"3,499.00",2099.40,2200\nLinen Sofa,LS-2,2 Seater,Maker,Sofas,2899,,\nOak Table,,,,Tables,649,,`);
    expect(result.errors).toEqual([]);
    expect(result.products).toHaveLength(2);
    expect(result.products[0]).toMatchObject({ externalId: "linen-sofa", brand: "Maker", category: "Sofas", extras: { widthMm: 2200 } });
    expect(result.products[0].variants).toEqual([
      { externalId: "LS-3", sku: "LS-3", name: "3 Seater", retailCents: 349900, tradeCents: 209940, available: true },
      { externalId: "LS-2", sku: "LS-2", name: "2 Seater", retailCents: 289900, tradeCents: null, available: true },
    ]);
    expect(result.products[1].variants[0]).toMatchObject({ externalId: "standard", name: "Standard", retailCents: 64900 });
  });
  it("reports problems by line and keeps going", () => {
    const result = productsFromCsv(`name,retail_price,width_mm,url,mystery\n,100,,,\nChair,abc,wide,notalink,\nChair,50,,,\n`);
    expect(result.products).toHaveLength(1);
    expect(result.errors.map((e) => e.line)).toEqual([1, 2, 3, 3, 3, 4]);
    expect(result.errors[0].message).toContain("mystery");
    expect(result.errors.at(-1)?.message).toContain("Duplicate");
  });
  it("needs a name column and at least one row", () => {
    expect(productsFromCsv("sku,price\n1,2").errors[0].message).toContain('"name" column');
    expect(productsFromCsv("name").errors[0].message).toContain("at least one product row");
  });
});

import { CookieJar, findLoginForm, hasPasswordBox, sameSite } from "@/lib/scraping/login-form";

describe("portal sign in form", () => {
  const html = `<html><body>
    <form action="/search"><input type="text" name="q"></form>
    <form id="login" method="POST" action="/account/login?next=%2Ftrade&amp;x=1">
      <input type="hidden" name="csrf_token" value="abc123"><input type="hidden" name="form_type" value="customer_login">
      <input type="email" name="customer[email]"><input type="password" name="customer[password]">
      <input type="checkbox" name="remember"><button type="submit">Sign in</button>
    </form></body></html>`;

  it("finds the form with a password box, its fields and where it posts", () => {
    expect(findLoginForm(html, "https://trade.example.com/account/login")).toEqual({
      action: "https://trade.example.com/account/login?next=%2Ftrade&x=1",
      method: "post",
      fields: { csrf_token: "abc123", form_type: "customer_login" },
      userField: "customer[email]",
      passwordField: "customer[password]",
    });
  });
  it("picks the username box by name when there is no email box, and posts back to the page when no action is given", () => {
    const form = findLoginForm(`<form><input type=text name=ref><input type=text name=username><input type=password name=pw></form>`, "https://x.example/login");
    expect(form).toMatchObject({ userField: "username", passwordField: "pw", action: "https://x.example/login", method: "post" });
  });
  it("returns nothing when there is no sign in form", () => {
    expect(findLoginForm(`<form><input name="q"></form><div id="app"></div>`, "https://x.example/login")).toBeNull();
    expect(hasPasswordBox(html)).toBe(true);
    expect(hasPasswordBox("<p>Welcome back</p>")).toBe(false);
  });
});

describe("session cookies", () => {
  it("keeps the latest value, drops removed cookies and builds the header", () => {
    const jar = new CookieJar();
    jar.absorb(["session=one; Path=/; HttpOnly", "cart=abc; Path=/", "theme=dark"]);
    jar.absorb(["session=two; Path=/; Secure", "cart=; Max-Age=0", "old=x; Expires=Thu, 01 Jan 1970 00:00:00 GMT"]);
    expect(jar.header()).toBe("session=two; theme=dark");
    expect(new CookieJar(jar.header()).header()).toBe("session=two; theme=dark");
  });
  it("only sends cookies back to the site that issued them", () => {
    expect(sameSite("https://trade.example.com/products", "trade.example.com")).toBe(true);
    expect(sameSite("https://cdn.trade.example.com/a.jpg", "www.trade.example.com")).toBe(true);
    expect(sameSite("https://example.com.evil.io/x", "example.com")).toBe(false);
    expect(sameSite("https://other.com/x", "trade.example.com")).toBe(false);
  });
});

import { parseMetaProduct } from "@/lib/scraping/meta";
import { chooseChildSitemaps, productUrlsFromSitemap, sitemapCandidates, sitemapsFromRobots, topLevelPages } from "@/lib/scraping/site";

describe("finding product pages", () => {
  const robots = "User-agent: *\nDisallow: /cart\nSitemap: https://shop.test/sg/sitemap.xml\nsitemap: https://shop.test/au/sitemap.xml\nSitemap: not an address\n";
  it("reads the sitemaps a site names in robots.txt", () => {
    expect(sitemapsFromRobots(robots)).toEqual(["https://shop.test/sg/sitemap.xml", "https://shop.test/au/sitemap.xml"]);
  });
  it("keeps to the section of the site the start page is in", () => {
    expect(sitemapCandidates("https://shop.test/au", robots)).toEqual(["https://shop.test/au/sitemap.xml"]);
    expect(sitemapCandidates("https://shop.test/nz/", robots)).toEqual(["https://shop.test/nz/sitemap.xml"]);
    expect(sitemapCandidates("https://shop.test/", robots)).toEqual(["https://shop.test/sg/sitemap.xml", "https://shop.test/au/sitemap.xml"]);
  });
  it("falls back to the usual address, uses the start page's host and ignores other sites", () => {
    expect(sitemapCandidates("https://www.shop.test/", "")).toEqual(["https://www.shop.test/sitemap.xml"]);
    expect(sitemapCandidates("https://www.shop.test/", "Sitemap: http://shop.test/sitemap_index.xml.gz\nSitemap: https://elsewhere.test/sitemap.xml")).toEqual(["https://www.shop.test/sitemap_index.xml.gz"]);
  });
  it("trusts a sitemap named for products whatever the addresses look like", () => {
    const urls = ["https://shop.test/oak-dresser-eth-nor", "https://shop.test/furniture/sunlounger", "https://shop.test/asset/spec.pdf", "https://shop.test/sofa.html", "https://other.test/x", "https://shop.test/"];
    expect(productUrlsFromSitemap("https://shop.test/media/sitemap-products.xml", urls, "https://shop.test")).toEqual(["https://shop.test/oak-dresser-eth-nor", "https://shop.test/furniture/sunlounger", "https://shop.test/sofa.html"]);
    expect(productUrlsFromSitemap("https://shop.test/sitemap.xml", [...urls, "https://shop.test/products/oak-table"], "https://shop.test")).toEqual(["https://shop.test/products/oak-table"]);
  });
  it("reads every product sitemap in an index, or the first few when none is named for products", () => {
    const index = ["https://shop.test/sitemap-pages.xml", "https://shop.test/xmlsitemap.php?type=products&page=1", "https://shop.test/sitemap-blogs.xml", "https://shop.test/xmlsitemap.php?type=products&page=2"];
    expect(chooseChildSitemaps(index)).toEqual([index[1], index[3]]);
    expect(chooseChildSitemaps(Array.from({ length: 14 }, (_, i) => `https://shop.test/sitemap_${i}.xml`))).toHaveLength(10);
  });
  it("picks out top level pages for shops that keep products there", () => {
    expect(topLevelPages(["https://shop.test/", "https://shop.test/outdoor/tables/", "https://shop.test/long-rattan-tray~71772", "https://shop.test/blog/a-story/", "https://shop.test/frank-lounge-chair", "https://shop.test/price-list.pdf"], "https://shop.test")).toEqual(["https://shop.test/long-rattan-tray~71772", "https://shop.test/frank-lounge-chair"]);
  });
});

describe("page preview tags", () => {
  it("reads a product from them when there is no product block", () => {
    const html = `<meta content="Grazia &amp; Co" property="og:site_name"><meta content="Grazia &amp; Co | Salina Sunlounger" property="og:title"><meta property="og:description" content="Made in Australia."><meta content="/asset/salina.jpg?mtime=1&amp;v=2" property="og:image">`;
    const [product] = parseMetaProduct(html, "https://shop.test/furniture/salina-sunlounger");
    expect(product).toMatchObject({ externalId: "/furniture/salina-sunlounger", name: "Salina Sunlounger", description: "Made in Australia.", imageUrl: "https://shop.test/asset/salina.jpg?mtime=1&v=2", url: "https://shop.test/furniture/salina-sunlounger" });
    expect(product.variants).toEqual([{ externalId: "/furniture/salina-sunlounger", sku: null, name: "Standard", retailCents: null, tradeCents: null, available: true }]);
  });
  it("reads a price when the page gives one, and nothing from a page without a title", () => {
    const [product] = parseMetaProduct(`<meta property="og:title" content="Braveheart Console Table"><meta property="product:price:amount" content="4395" />`, "https://shop.test/braveheart.html");
    expect(product.variants[0].retailCents).toBe(439500);
    expect(parseMetaProduct("<html><title>About</title></html>", "https://shop.test/about")).toEqual([]);
  });
});

describe("product pictures in page data", () => {
  const page = (product: object) => `<script type="application/ld+json">${JSON.stringify(product)}</script>`;
  const url = "https://shop.test/products/tote-chair";
  it("reads a picture given as an address, an object or a list, and completes short addresses", () => {
    const picture = (image: unknown) => parseJsonLdProducts(page({ "@type": "Product", name: "Tote Chair", image }), url)[0].imageUrl;
    expect(picture("https://cdn.test/a.jpg")).toBe("https://cdn.test/a.jpg");
    expect(picture("//cdn.test/a.jpg")).toBe("https://cdn.test/a.jpg");
    expect(picture("/files/a.jpg")).toBe("https://shop.test/files/a.jpg");
    expect(picture({ "@type": "ImageObject", url: "https://cdn.test/b.jpg" })).toBe("https://cdn.test/b.jpg");
    expect(picture({ "@type": "ImageObject", contentUrl: "https://cdn.test/c.jpg" })).toBe("https://cdn.test/c.jpg");
    expect(picture(["", { url: "https://cdn.test/d.jpg" }, "https://cdn.test/e.jpg"])).toBe("https://cdn.test/d.jpg");
    expect(picture("javascript:alert(1)")).toBeNull();
    expect(picture(undefined)).toBeNull();
  });
  it("uses an option's picture when the product itself has none", () => {
    const [product] = parseJsonLdProducts(page({ "@type": "ProductGroup", name: "Tote Chair", hasVariant: [{ "@type": "Product", name: "Brick", sku: "T-1", offers: { price: "450" } }, { "@type": "Product", name: "Sand", sku: "T-2", image: "//cdn.test/sand.jpg", offers: { price: "450" } }] }), url);
    expect(product.imageUrl).toBe("https://cdn.test/sand.jpg");
    expect(product.variants).toHaveLength(2);
  });
});

import { parseDimensions } from "@/lib/scraping/dimensions";

describe("reading sizes", () => {
  it("reads the ways shops write a labelled size", () => {
    expect(parseDimensions("W160 x D90 x H76cm")).toEqual({ widthMm: 1600, depthMm: 900, heightMm: 760 });
    expect(parseDimensions("Dimensions (mm) 1000W × 1200H × 100D")).toEqual({ widthMm: 1000, depthMm: 100, heightMm: 1200 });
    expect(parseDimensions("Width 0.830m Depth 0.800m Height 0.760m")).toEqual({ widthMm: 830, depthMm: 800, heightMm: 760 });
    expect(parseDimensions("Width: 220cm, Depth: 95cm, Height: 80cm")).toEqual({ widthMm: 2200, depthMm: 950, heightMm: 800 });
    expect(parseDimensions("Materials: Solid Oak Measurements: DIA70 x H41 cm Download")).toEqual({ widthMm: 700, depthMm: 700, heightMm: 410 });
    expect(parseDimensions("2200mm W x 950mm D x 800mm H")).toEqual({ widthMm: 2200, depthMm: 950, heightMm: 800 });
  });
  it("treats length as the long side, and keeps what it can when a part is not a plain size", () => {
    expect(parseDimensions("L 2400 x W 1100 x H 750 mm")).toEqual({ widthMm: 2400, depthMm: 1100, heightMm: 750 });
    // Seat height and back height are not the overall height.
    expect(parseDimensions("Dimensions 1950L x 750D x 425sh / 535bh")).toEqual({ widthMm: 1950, depthMm: 750, heightMm: null });
  });
  it("works out the unit when none is written", () => {
    expect(parseDimensions("W 2200 D 950 H 800")).toEqual({ widthMm: 2200, depthMm: 950, heightMm: 800 });
    expect(parseDimensions("W 220 D 95 H 80")).toEqual({ widthMm: 2200, depthMm: 950, heightMm: 800 });
  });
  it("skips shipping sizes and uses the product's own", () => {
    expect(parseDimensions("Shipping Width 0.872m Shipping Depth 0.840m Shipping Height 0.798m Cubic 0.5m3 Width 0.830m Depth 0.800m Height 0.760m")).toEqual({ widthMm: 830, depthMm: 800, heightMm: 760 });
  });
  it("leaves unlabelled numbers and ordinary sentences alone", () => {
    expect(parseDimensions("220 x 95 x 80 cm")).toBeNull();
    expect(parseDimensions("A new height (now 58cm, previously 62cm) and will not match.")).toBeNull();
    expect(parseDimensions("Supporting a 32mm solid timber tabletop with a deep seat.")).toBeNull();
    expect(parseDimensions("Seats 6 to 8 people. Delivered in 2 to 3 weeks.")).toBeNull();
    expect(parseDimensions("Model D 450 in a W 12 finish")).toBeNull();
    expect(parseDimensions("")).toBeNull();
    expect(parseDimensions(null)).toBeNull();
  });
  it("is picked up from a product block's named properties", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Nico Dining Table", additionalProperty: [{ "@type": "PropertyValue", name: "Dimension", value: "W160 x D90 x H76cm" }] })}</script>`;
    expect(parseJsonLdProducts(html, "https://shop.test/products/nico")[0].sizes).toEqual({ widthMm: 1600, depthMm: 900, heightMm: 760 });
  });
});
