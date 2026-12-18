// Draws the picture shown when a Studio Anju link is shared (public/brand/studio-anju-share.png) and the
// small icons made from the main icon. The results are committed, so this only needs running again when the
// brand changes: node scripts/build-share-image.mjs
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { ImageResponse } from "next/og.js";

const brand = new URL("../public/brand/", import.meta.url);
const WIDTH = 1200;
const HEIGHT = 630;
const TAGLINE = "The Interior Design Studio Platform";

// The body typeface, as a plain TrueType file. Without a connection the picture falls back to the built-in face.
async function bodyFont() {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500", { headers: { "User-Agent": "Mozilla/4.0" } })).text();
    const url = css.match(/url\((https:[^)]+\.ttf)\)/)?.[1];
    if (!url) return [];
    return [{ name: "Instrument Sans", data: await (await fetch(url)).arrayBuffer(), weight: 500, style: "normal" }];
  } catch {
    console.warn("Could not fetch Instrument Sans, using the built-in typeface.");
    return [];
  }
}

const h = (type, style, children) => ({ type, key: null, props: { style, children } });

async function shareImage() {
  const logo = `data:image/svg+xml;base64,${(await readFile(new URL("studio-anju-logo-white.svg", brand))).toString("base64")}`;
  const fonts = await bodyFont();
  const tree = h(
    "div",
    {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "72px 88px",
      backgroundColor: "#141311",
      // The same warm glow as the sign in and presentation screens: clay from the lower left, a soft blush from the upper right.
      backgroundImage: "radial-gradient(circle at 8% 108%, rgba(176, 72, 43, 0.62) 0%, rgba(176, 72, 43, 0) 58%), radial-gradient(circle at 104% -12%, rgba(227, 161, 132, 0.3) 0%, rgba(227, 161, 132, 0) 52%)",
      color: "#f4f2ee",
      fontFamily: fonts.length ? "Instrument Sans" : undefined,
    },
    [
      h("div", { display: "flex", width: 56, height: 2, backgroundColor: "#e3a184" }),
      h("div", { display: "flex", flexDirection: "column" }, [
        { type: "img", key: null, props: { src: logo, width: 676, height: 168, alt: "" } },
        h("div", { display: "flex", marginTop: 44, fontSize: 23, letterSpacing: 5.6, textTransform: "uppercase", color: "rgba(244, 242, 238, 0.82)" }, TAGLINE),
      ]),
      h("div", { display: "flex", fontSize: 22, letterSpacing: 1, color: "rgba(244, 242, 238, 0.55)" }, "app.studioanju.com.au"),
    ],
  );
  const image = new ImageResponse(tree, { width: WIDTH, height: HEIGHT, fonts: fonts.length ? fonts : undefined });
  await writeFile(new URL("studio-anju-share.png", brand), Buffer.from(await image.arrayBuffer()));
}

// A 192 pixel icon for home screens, and a favicon holding the 32 and 48 pixel pictures. Uses sips, which ships with macOS.
async function smallIcons() {
  const source = new URL("studio-anju-icon.png", brand).pathname;
  const sized = (size, out) => execFileSync("sips", ["-z", String(size), String(size), source, "--out", out], { stdio: "ignore" });
  sized(192, new URL("studio-anju-icon-192.png", brand).pathname);

  const tmp = process.env.TMPDIR ?? "/tmp";
  const pictures = [];
  for (const size of [32, 48]) {
    const out = `${tmp}/studio-anju-favicon-${size}.png`;
    sized(size, out);
    pictures.push({ size, data: await readFile(out) });
  }
  // An .ico file is a short directory followed by the pictures themselves, which may be PNGs.
  const header = Buffer.alloc(6 + 16 * pictures.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pictures.length, 4);
  let offset = header.length;
  pictures.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  await writeFile(new URL("../app/favicon.ico", import.meta.url), Buffer.concat([header, ...pictures.map((p) => p.data)]));
}

await shareImage();
await smallIcons();
console.log("Wrote the share image, the 192 pixel icon and the favicon.");
