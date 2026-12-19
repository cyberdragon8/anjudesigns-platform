// Runs inside the page the designer has open, when they click the Web Clipper. It only reads: the page's
// product data, preview tags, large pictures, links to PDF files and any highlighted text. It changes
// nothing on the page and sends nothing anywhere. It must stand alone, because the browser copies this one
// function into the page.
export function collectPage() {
  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const prop = (name) => all(`[itemprop="${name}"]`).map((el) => el.getAttribute("content") || el.getAttribute("src") || el.getAttribute("href") || el.textContent || "").map((v) => v.trim()).filter(Boolean).slice(0, 8);
  const scope = document.querySelector('[itemtype*="schema.org/Product"]');
  return {
    url: location.href,
    title: document.title,
    h1: (document.querySelector("h1")?.textContent ?? "").trim().slice(0, 300),
    jsonLd: all('script[type="application/ld+json"]').map((el) => el.textContent ?? "").filter((t) => t.length < 400000).slice(0, 30),
    meta: all("meta[property], meta[name]").map((el) => [el.getAttribute("property") || el.getAttribute("name") || "", el.getAttribute("content") || ""]).filter(([k, v]) => k && v).slice(0, 400),
    microdata: scope ? { name: prop("name").slice(0, 1), price: prop("price"), priceCurrency: prop("priceCurrency"), sku: prop("sku"), brand: prop("brand"), description: prop("description").slice(0, 1), image: prop("image"), availability: prop("availability") } : {},
    images: all("img")
      .filter((img) => img.naturalWidth >= 300 && img.naturalHeight >= 300 && img.getBoundingClientRect().width >= 120)
      .map((img) => ({ src: img.currentSrc || img.src, alt: img.alt || "", width: img.naturalWidth, height: img.naturalHeight }))
      .filter((img) => /^https?:/.test(img.src))
      .slice(0, 60),
    links: all('a[href$=".pdf"], a[href*=".pdf?"]').map((a) => ({ href: a.href, text: (a.textContent ?? "").trim().slice(0, 200) })).slice(0, 40),
    text: (document.body?.innerText ?? "").slice(0, 30000),
    selection: String(window.getSelection?.() ?? "").trim().slice(0, 600),
  };
}
