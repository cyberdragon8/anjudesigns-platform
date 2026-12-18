// Pretend product pages for tests. The unit tests read them directly. The browser tests have the app serve
// them from a test-only route, so Add From a Link can be tried without visiting a real supplier.

export type TestPageOptions = { origin: string; price?: string; inStock?: boolean };

// A page with full product data: a schema.org block, preview tags, three pictures and a specification sheet.
export function oakTablePage({ origin, price = "2450.00", inStock = true }: TestPageOptions): string {
  const base = `${origin}/api/clipper/test-page`;
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Harbour Oak Dining Table",
    sku: "HB-DT-220",
    brand: { "@type": "Brand", name: "Fieldwork" },
    category: "Dining Tables",
    description: "A solid oak dining table with a chamfered edge. Seats eight.",
    material: "Solid American oak",
    color: "Natural Oak",
    image: [`${base}/picture-1.png`, `${base}/picture-2.png`],
    url: `${base}/oak-table`,
    offers: { "@type": "Offer", price, priceCurrency: "AUD", availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
  };
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<title>Harbour Oak Dining Table | Fieldwork</title>
<meta property="og:title" content="Harbour Oak Dining Table | Fieldwork">
<meta property="og:site_name" content="Fieldwork">
<meta property="og:image" content="${base}/picture-1.png">
<meta property="og:image" content="${base}/picture-3.png">
<meta property="og:description" content="A solid oak dining table with a chamfered edge.">
<meta property="product:price:amount" content="${price}">
<meta property="product:price:currency" content="AUD">
<script type="application/ld+json">${JSON.stringify(data)}</script>
</head>
<body>
<nav><a href="/">Home</a><img src="${base}/logo.svg" alt="Fieldwork logo"></nav>
<h1>Harbour Oak Dining Table</h1>
<p class="price">$${price}</p>
<p>Dimensions: W2200 x D1000 x H750mm. Lead Time: 8 to 10 weeks.</p>
<p><a href="${base}/harbour-oak-spec-sheet.pdf">Specification Sheet</a> <a href="${base}/care-guide.pdf"><span>Care Guide</span></a></p>
</body>
</html>`;
}

// A page with only link preview tags.
export function previewOnlyPage({ origin }: TestPageOptions): string {
  const base = `${origin}/api/clipper/test-page`;
  return `<!doctype html>
<html lang="en-AU">
<head>
<title>Dune Linen Armchair - Shorehouse</title>
<meta property="og:title" content="Dune Linen Armchair - Shorehouse">
<meta property="og:site_name" content="Shorehouse">
<meta property="og:type" content="product">
<meta property="og:image" content="${base}/picture-1.png">
<meta property="og:description" content="A deep armchair in washed linen.">
<meta property="product:price:amount" content="1,890.00">
<meta property="product:price:currency" content="NZD">
<meta property="product:retailer_item_id" content="SH-DUNE-AC">
</head>
<body><h1>Dune Linen Armchair</h1><p>Colour: Oatmeal. Materials: washed linen, oak legs.</p><p>Width 86cm Depth 92cm Height 78cm</p></body>
</html>`;
}

// A page with no product data at all, which only the AI reader can make sense of.
export function plainPage(): string {
  return `<!doctype html><html lang="en-AU"><head><title>Our Range</title></head><body><h1>Ridge Stoneware Lamp</h1><p>Hand thrown stoneware base with a linen shade. $640.00</p></body></html>`;
}

// The smallest valid PNG: one white pixel.
export const pixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", "base64");

// A one page PDF that says nothing.
export const tinyPdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n", "latin1");
