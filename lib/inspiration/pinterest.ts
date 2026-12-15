// Pinterest board links and the public board feed. Pure functions, no network.

export type BoardRef = { username: string; boardSlug: string; url: string; feedUrl: string };
export type FeedPin = { externalId: string; title: string; link: string; imageUrl: string };

const reserved = new Set(["pin", "search", "ideas", "explore", "today", "business", "login", "signup", "settings", "_", "about", "categories", "topics", "videos", "shopping"]);

// Accepts links like https://www.pinterest.com.au/username/board-name/ and returns null for anything else.
export function parseBoardUrl(input: string): BoardRef | null {
  let url: URL;
  try {
    url = new URL(input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (!/^([a-z]{2,3}\.)?pinterest\.(com|com\.au|co\.uk|ca|nz|co\.nz|ie|de|fr|es|it)$/.test(host)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;
  const [username, boardSlug] = parts.map((p) => decodeURIComponent(p));
  if (reserved.has(username.toLowerCase()) || !/^[\w.-]{1,60}$/.test(username) || !/^[\w\p{L}\p{N}.%-]{1,120}$/u.test(boardSlug)) return null;
  const path = `${encodeURIComponent(username)}/${encodeURIComponent(boardSlug)}`;
  return { username, boardSlug, url: `https://www.pinterest.com/${path}/`, feedUrl: `https://www.pinterest.com/${path}.rss` };
}

const decode = (value: string) =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

const tag = (xml: string, name: string) => {
  const match = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return match ? decode(match[1]) : "";
};

// The feed lists the board's most recent pins (Pinterest decides how many, usually 25).
export function parseBoardFeed(xml: string): { title: string; pins: FeedPin[] } {
  const channel = xml.split(/<item[\s>]/i)[0];
  const pins: FeedPin[] = [];
  for (const item of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []) {
    const link = tag(item, "link") || tag(item, "guid");
    const image = tag(item, "description").match(/<img[^>]+src="([^"]+)"/i)?.[1];
    const pinId = link.match(/\/pin\/([^/]+)/)?.[1];
    if (!image || !pinId || !/^https:\/\/i\.pinimg\.com\//.test(image)) continue;
    pins.push({
      externalId: `pinterest:${pinId}`,
      title: tag(item, "title").slice(0, 200),
      link,
      // Feed thumbnails are 236px wide. The same image is served larger from the 736x path.
      imageUrl: image.replace(/\/\d+x\//, "/736x/"),
    });
  }
  return { title: tag(channel, "title").slice(0, 200), pins };
}
