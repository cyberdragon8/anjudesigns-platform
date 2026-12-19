// Received email HTML is untrusted. It is cleaned here with an allow list: only known safe tags and attributes
// survive, links may only be web or mail links, styles keep a short list of harmless properties, and tracking
// pixels are removed. The result is still only ever shown in a sandboxed frame that runs no scripts and, until
// someone chooses Show Images, loads no remote pictures. Pure functions, unit tested.

const ALLOWED_TAGS = new Set([
  "a", "abbr", "address", "b", "big", "blockquote", "br", "caption", "center", "cite", "code", "col", "colgroup", "dd", "del", "div", "dl", "dt", "em",
  "font", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "ins", "kbd", "li", "mark", "ol", "p", "pre", "q", "s", "small", "span", "strike", "strong",
  "sub", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "tt", "u", "ul",
]);
const VOID_TAGS = new Set(["br", "hr", "img", "col"]);
// Removed along with everything inside them.
const DROP_WITH_CONTENT = new Set(["script", "style", "head", "title", "iframe", "frame", "frameset", "object", "embed", "applet", "form", "button", "textarea", "select", "option", "svg", "math", "template", "noscript", "audio", "video", "canvas", "xml"]);

const GLOBAL_ATTRS = new Set(["title", "dir", "lang", "align", "valign", "style", "width", "height", "bgcolor", "border", "cellpadding", "cellspacing", "colspan", "rowspan", "nowrap"]);
const TAG_ATTRS: Record<string, Set<string>> = { a: new Set(["href", "name"]), img: new Set(["src", "alt"]), font: new Set(["color", "face", "size"]), td: new Set(["abbr", "scope"]), th: new Set(["abbr", "scope"]), ol: new Set(["start", "type"]), ul: new Set(["type"]) };

const STYLE_PROPS = new Set([
  "color", "background-color", "font", "font-family", "font-size", "font-style", "font-weight", "text-align", "text-decoration", "text-transform", "line-height",
  "letter-spacing", "white-space", "vertical-align", "width", "max-width", "min-width", "height", "max-height", "margin", "margin-top", "margin-right", "margin-bottom",
  "margin-left", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left", "border", "border-top", "border-right", "border-bottom", "border-left",
  "border-color", "border-style", "border-width", "border-radius", "border-collapse", "border-spacing", "display", "list-style", "list-style-type", "table-layout",
]);

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", colon: ":", tab: "\t", newline: "\n" };

/** Turns character references back into characters, so a disguised "javascript:" link is seen for what it is. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (whole, ref: string) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[ref.toLowerCase()] ?? whole;
  });
}

const escapeAttr = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeText = (value: string) => value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
const controls = /[\u0000- \u007f-\u009f]+/g;

/** Web, mail and phone links only. Anything else, including javascript: in disguise, is dropped. */
export function safeHref(value: string): string | null {
  const v = decodeEntities(value).replace(controls, "").trim();
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  if (/^#[\w-]*$/.test(v)) return v;
  return null;
}

/** Pictures from the web, attached pictures (cid:) and inline data pictures. */
export function safeImageSrc(value: string): string | null {
  const v = decodeEntities(value).replace(controls, "").trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^cid:/i.test(v)) return v;
  if (/^data:image\/(png|gif|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  return null;
}

const SUSPICIOUS_STYLE = /expression|javascript:|vbscript:|behaviou?r|-moz-binding|@import|url\s*\(|\\/i;

/** Keeps only harmless style declarations. */
export function safeStyle(value: string): string {
  const decoded = decodeEntities(value).replace(/\/\*[\s\S]*?\*\//g, "");
  return decoded
    .split(";")
    .map((d) => d.trim())
    .filter((d) => d && !SUSPICIOUS_STYLE.test(d))
    .map(cleanDeclaration)
    .filter(Boolean)
    .join("; ");
}

function cleanDeclaration(declaration: string): string {
  const at = declaration.indexOf(":");
  if (at < 1) return "";
  const prop = declaration.slice(0, at).trim().toLowerCase();
  const value = declaration.slice(at + 1).trim();
  if (!STYLE_PROPS.has(prop) || !value || /[<>"]/.test(value)) return "";
  if (prop === "display" && !/^(none|block|inline|inline-block|table|table-row|table-cell|list-item)$/i.test(value)) return "";
  return `${prop}: ${value}`;
}

type Attr = { name: string; value: string };

function parseAttrs(source: string): Attr[] {
  const attrs: Attr[] = [];
  const re = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const m of source.matchAll(re)) attrs.push({ name: m[1].toLowerCase(), value: m[2] ?? m[3] ?? m[4] ?? "" });
  return attrs;
}

const KNOWN_TRACKERS = [
  /\/(open|opened|track|tracking|pixel|beacon|wf\/open|e\/o|o\.gif|t\.gif|imp)(\/|\.|\?|$)/i,
  /list-manage\.com\/track/i,
  /mandrillapp\.com\/track/i,
  /sendgrid\.net\/wf\/open/i,
  /mailtrack\.io/i,
  /hubspotlinks?\.com\/.*\/e1t/i,
  /google-analytics\.com\/collect/i,
  /\bpixel\b/i,
  /mailstat\.us|getnotify\.com|bananatag|yesware|mixmax\.com\/api\/track|superhuman\.com\/.*pixel|streak\.com\/.*pixel/i,
];

const tiny = (value: string | undefined) => value !== undefined && /^\s*[0-2](\.\d+)?\s*(px)?\s*$/i.test(value);

/** A picture that only exists to report back when an email is opened: one pixel, hidden, or from a known tracker. */
export function isTrackingPixel(attrs: Attr[]): boolean {
  const get = (name: string) => attrs.find((a) => a.name === name)?.value;
  const src = decodeEntities(get("src") ?? "");
  const style = decodeEntities(get("style") ?? "").toLowerCase();
  const styleWidth = style.match(/(?:^|;)\s*(?:max-)?width\s*:\s*([^;]+)/)?.[1];
  const styleHeight = style.match(/(?:^|;)\s*(?:max-)?height\s*:\s*([^;]+)/)?.[1];
  if ((tiny(get("width")) || tiny(styleWidth)) && (tiny(get("height")) || tiny(styleHeight))) return true;
  if (/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(\D|$)/.test(style)) return true;
  if (/^https?:/i.test(src) && KNOWN_TRACKERS.some((re) => re.test(src))) return true;
  return false;
}

// One piece of markup at a time: a comment, a doctype, a tag, a stray "<", or a run of text. Sticky, so each
// match starts exactly where the last one ended.
const TOKEN = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^>]*>|<\?[^>]*>|<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>|<|[^<]+/y;

/**
 * Cleans received HTML with an allow list. Comments, scripts, styles and forms are removed, event handlers and
 * unknown attributes are dropped, links open in a new tab without passing on where they came from, and
 * tracking pixels are removed. Returns the body content only.
 */
export function sanitizeEmailHtml(html: string, options: { maxLength?: number } = {}): string {
  const input = html.slice(0, options.maxLength ?? 400_000);
  const out: string[] = [];
  const open: string[] = [];
  const token = new RegExp(TOKEN.source, "y");
  let pos = 0;
  while (pos < input.length) {
    token.lastIndex = pos;
    const m = input.match(token);
    if (!m || !m[0]) break;
    pos += m[0].length;
    const whole = m[0];
    const tag = m[1]?.toLowerCase();
    if (!tag) {
      // Comments, doctypes and processing instructions go. Text stays, with any stray angle brackets escaped.
      if (whole.startsWith("<!") || whole.startsWith("<?")) continue;
      out.push(escapeText(whole));
      continue;
    }
    const closing = whole.startsWith("</");
    if (DROP_WITH_CONTENT.has(tag)) {
      if (!closing && !whole.endsWith("/>")) {
        // Skip to the matching close tag, or to the end if there is none.
        const found = input.slice(pos).match(new RegExp(`</${tag}\\s*>`, "i"));
        pos = found?.index !== undefined ? pos + found.index + found[0].length : input.length;
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      const at = open.lastIndexOf(tag);
      if (at === -1) continue;
      // Close anything left open inside it, so the structure stays balanced.
      while (open.length > at) out.push(`</${open.pop()}>`);
      continue;
    }
    const attrs = parseAttrs(m[2] ?? "");
    if (tag === "img" && isTrackingPixel(attrs)) continue;
    const kept: string[] = [];
    for (const { name, value } of attrs) {
      if (name.startsWith("on") || !(GLOBAL_ATTRS.has(name) || TAG_ATTRS[tag]?.has(name))) continue;
      if (name === "href") {
        const href = safeHref(value);
        if (href) kept.push(`href="${escapeAttr(href)}"`);
        continue;
      }
      if (name === "src") {
        const src = safeImageSrc(value);
        if (src) kept.push(`src="${escapeAttr(src)}"`);
        continue;
      }
      if (name === "style") {
        const style = safeStyle(value);
        if (style) kept.push(`style="${escapeAttr(style)}"`);
        continue;
      }
      const clean = decodeEntities(value).replace(/[\u0000-\u001f]/g, "").slice(0, 500);
      kept.push(`${name}="${escapeAttr(clean)}"`);
    }
    if (tag === "img" && !kept.some((k) => k.startsWith("src="))) continue;
    if (tag === "a" && kept.some((k) => k.startsWith("href="))) kept.push('target="_blank"', 'rel="noopener noreferrer nofollow"');
    out.push(`<${tag}${kept.length ? ` ${kept.join(" ")}` : ""}>`);
    if (!VOID_TAGS.has(tag)) open.push(tag);
  }
  while (open.length) out.push(`</${open.pop()}>`);
  return out.join("").trim();
}

/** Whether cleaned HTML shows any pictures from the web, so the reader can offer Show Images. */
export function hasRemoteImages(html: string): boolean {
  return /<img\b[^>]*\ssrc="https?:/i.test(html);
}

/**
 * The document put in the sandboxed reading frame. A content policy inside it blocks every script, and every
 * remote picture unless showImages is true, so nothing reports back that the email was opened.
 */
export function emailFrameDocument(cleanHtml: string, options: { showImages: boolean }): string {
  const body = options.showImages ? cleanHtml : cleanHtml.replace(/(<img\b[^>]*?\s)src="(https?:[^"]*)"/gi, '$1data-blocked-src="$2"');
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data: cid:${options.showImages ? " https: http:" : ""}; font-src data:`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html,body{margin:0;padding:0;background:#fff;color:#1a1714;font:15px/1.6 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Helvetica,Arial,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}body{padding:2px}img{max-width:100%;height:auto}img[data-blocked-src]{display:inline-block;min-width:24px;min-height:16px;background:#f1eee8;border-radius:4px}table{max-width:100%}blockquote{margin:0 0 0 .5em;padding-left:.8em;border-left:3px solid #ddd6ca;color:#5f5a52}pre{white-space:pre-wrap}</style></head><body>${body}</body></html>`;
}

/** Plain text from cleaned HTML, for search, snippets and AI. */
export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<(br|\/p|\/div|\/tr|\/h[1-6]|\/li|\/blockquote)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n* ")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(stripped)
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Turns plain text into simple HTML paragraphs, with web addresses made into links. */
export function textToHtml(text: string): string {
  const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((para) => {
      const linked = escape(para).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, (url) => `<a href="${url}" class="sa-ink" style="color:#1a1714">${url}</a>`);
      return `<p style="margin:0 0 14px">${linked.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}
