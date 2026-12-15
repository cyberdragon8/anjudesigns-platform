// Finds and fills a supplier portal's sign in form. Pure functions, no network.

export type LoginForm = { action: string; method: "post" | "get"; fields: Record<string, string>; userField: string; passwordField: string };

const attr = (tag: string, name: string): string | null => {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? (match[1] ?? match[2] ?? match[3] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"') : null;
};

// Looks for the first form on the page that has a password box, and works out which box takes the username.
export function findLoginForm(html: string, pageUrl: string): LoginForm | null {
  for (const form of html.match(/<form\b[\s\S]*?<\/form>/gi) ?? []) {
    const inputs = (form.match(/<input\b[^>]*>/gi) ?? []).map((tag) => ({ name: attr(tag, "name"), type: (attr(tag, "type") ?? "text").toLowerCase(), value: attr(tag, "value") ?? "" }));
    const password = inputs.find((i) => i.type === "password" && i.name);
    if (!password) continue;
    const candidates = inputs.filter((i) => i.name && ["text", "email", "tel"].includes(i.type));
    const user = candidates.find((i) => i.type === "email") ?? candidates.find((i) => /user|email|login|customer|account/i.test(i.name!)) ?? candidates[0];
    if (!user) continue;

    // Hidden fields carry things like anti forgery tokens and must be sent back unchanged.
    const fields: Record<string, string> = {};
    for (const input of inputs) if (input.name && input.type === "hidden") fields[input.name] = input.value;
    const opening = form.match(/<form\b[^>]*>/i)![0];
    let action: string;
    try {
      action = new URL(attr(opening, "action") || pageUrl, pageUrl).toString();
    } catch {
      continue;
    }
    return { action, method: (attr(opening, "method") ?? "post").toLowerCase() === "get" ? "get" : "post", fields, userField: user.name!, passwordField: password.name! };
  }
  return null;
}

export const hasPasswordBox = (html: string) => /<input\b[^>]*type\s*=\s*["']?password/i.test(html);

// A minimal cookie store for one sign in session.
export class CookieJar {
  private cookies = new Map<string, string>();
  constructor(header?: string) {
    for (const part of (header ?? "").split(";")) {
      const [name, ...rest] = part.trim().split("=");
      if (name && rest.length) this.cookies.set(name, rest.join("="));
    }
  }
  // Takes the Set-Cookie lines from a response. A cookie set to empty or already expired is removed.
  absorb(setCookies: string[]) {
    for (const line of setCookies) {
      const [pair, ...attributes] = line.split(";");
      const split = pair.indexOf("=");
      if (split < 1) continue;
      const name = pair.slice(0, split).trim();
      const value = pair.slice(split + 1).trim();
      const expired = attributes.some((a) => /^\s*max-age\s*=\s*(0|-\d+)\s*$/i.test(a) || (/^\s*expires\s*=/i.test(a) && Date.parse(a.split("=").slice(1).join("=")) < Date.now()));
      if (!value || expired) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }
  get size() {
    return this.cookies.size;
  }
}

// Session cookies are only ever sent back to the site that issued them, or its subdomains.
export function sameSite(url: string, host: string) {
  const target = new URL(url).hostname.toLowerCase();
  const base = host.toLowerCase().replace(/^www\./, "");
  return target === base || target.endsWith(`.${base}`);
}
