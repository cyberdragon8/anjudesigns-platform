// pnpm learn:capture: takes the pictures and clips for every Learn step, from the demo studio only.
//
//   pnpm learn:capture                 every step (refreshes the demo studio first)
//   pnpm learn:capture --only leads    one module, one step such as leads.board, or a prefix such as pic.
//   pnpm learn:capture --skip catalogue   everything except one module or prefix
//   pnpm learn:capture --url http://localhost:3217 --no-seed   use a dev server that is already running
//
// It starts the app on a free port (never 3100, which the browser tests use), signs in as the demo admin by
// reading the code from the captured mail file, opens each step's page, finds its data-guide anchor, and saves
// small content-hashed WebP files to public/learn-pictures with a manifest in content/learn/manifest.json. Clips are
// animated WebP made from frames, so no video tools are needed. Only the learn-demo studio is ever shown.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { modules } from "../content/learn/modules";
import { pictures } from "../content/learn/pictures";
import type { CaptureAction, CapturedImage, CapturedStep, LearnManifest, LessonStep, MarkerBox } from "../content/learn/types";
import { fillRoute } from "../lib/learn/routes";

// Not under /learn, which is a page of the app: a picture there would be read as a lesson address.
const OUT_DIR = "public/learn-pictures";
const MANIFEST = "content/learn/manifest.json";
const MAIL_FILE = "/tmp/studioanju-learn-mail.jsonl";
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const FORBIDDEN_PORT = 3100;

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = arg("--only");
const givenUrl = arg("--url");
const skipSeed = args.includes("--no-seed");
const skip = arg("--skip");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, () => {
      const port = (srv.address() as { port: number }).port;
      srv.close(() => (port === FORBIDDEN_PORT ? freePort().then(resolve, reject) : resolve(port)));
    });
    srv.on("error", reject);
  });
}

async function waitFor(url: string, ms = 180_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`The app did not start at ${url}`);
}

function startApp(port: number): ChildProcess {
  const base = `http://localhost:${port}`;
  // In its own process group, so stopping it stops the Next.js server under it too.
  const child = spawn("pnpm", ["exec", "next", "dev", "-p", String(port)], {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      RATE_LIMITS: "off",
      XERO_MOCK: "1",
      STRIPE_MOCK: "1",
      AI_MOCK: "1",
      EMAIL_CAPTURE_FILE: MAIL_FILE,
      SMS_CAPTURE_FILE: "/tmp/studioanju-learn-sms.jsonl",
      BETTER_AUTH_URL: base,
      RESEND_API_KEY: "",
    },
  });
  child.stdout?.on("data", () => {});
  child.stderr?.on("data", (d) => process.env.LEARN_DEBUG && process.stderr.write(d));
  return child;
}

function latestCode(email: string, after: number): Promise<string> {
  const read = () => (existsSync(MAIL_FILE) ? readFileSync(MAIL_FILE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { to: string; text: string }).filter((m) => m.to === email) : []);
  return new Promise((resolve, reject) => {
    const until = Date.now() + 30_000;
    const tick = () => {
      const mail = read();
      if (mail.length > after) {
        const code = mail.at(-1)!.text.match(/\b(\d{6})\b/)?.[1];
        return code ? resolve(code) : reject(new Error("No code in the captured email"));
      }
      if (Date.now() > until) return reject(new Error("No sign in email arrived"));
      setTimeout(tick, 300);
    };
    tick();
  });
}

const mailCount = (email: string) => (existsSync(MAIL_FILE) ? readFileSync(MAIL_FILE, "utf8").split("\n").filter((l) => l.includes(`"to":"${email}"`)).length : 0);

async function signIn(browser: Browser, base: string, email: string) {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  const before = mailCount(email);
  await page.goto(`${base}/sign-in`, { timeout: 180_000 });
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email Address").filter({ visible: true }).fill(email);
  await page.getByRole("button", { name: "Email Me a Code" }).filter({ visible: true }).click();
  await page.getByRole("heading", { name: "Check Your Email" }).filter({ visible: true }).waitFor();
  await page.getByLabel("Sign In Code").filter({ visible: true }).fill(await latestCode(email, before));
  await page.waitForURL("**/dashboard", { timeout: 120_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

// Quiet the parts of the page that are not the app: the dev tools badge, the caret, scroll bars.
const CLEAN_CSS = `nextjs-portal, [data-nextjs-toast], [data-next-badge-root] { display: none !important; } * { caret-color: transparent !important; } ::-webkit-scrollbar { display: none; } html { scrollbar-width: none; }`;

async function themedContext(browser: Browser, state: Awaited<ReturnType<typeof signIn>>, theme: "light" | "dark", phone: boolean, motion: boolean): Promise<BrowserContext> {
  const context = await browser.newContext({
    storageState: state,
    viewport: phone ? PHONE : DESKTOP,
    deviceScaleFactor: phone ? 2 : 1,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: theme,
    reducedMotion: motion ? "no-preference" : "reduce",
    locale: "en-AU",
    timezoneId: "Australia/Brisbane",
  });
  await context.addInitScript((t) => {
    try {
      localStorage.setItem("theme", t);
    } catch {}
  }, theme);
  return context;
}

async function visibleAnchor(page: Page, anchor: string) {
  const all = page.locator(`[data-guide="${anchor}"]`);
  const n = await all.count();
  for (let i = 0; i < n; i++) if (await all.nth(i).isVisible()) return all.nth(i);
  return null;
}

async function open(page: Page, url: string, target: string) {
  await page.goto(url, { waitUntil: "load", timeout: 180_000 });
  await page.addStyleTag({ content: CLEAN_CSS });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    if (await visibleAnchor(page, target)) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function act(page: Page, a: CaptureAction) {
  if (a.do === "wait") return page.waitForTimeout(a.ms);
  if (a.do === "press") return page.keyboard.press(a.key);
  if (a.do === "type") return page.keyboard.type(a.text, { delay: 90 });
  const el = await visibleAnchor(page, a.target);
  if (!el) throw new Error(`No visible anchor ${a.target}`);
  if (a.do === "click") return el.click();
  return el.hover();
}

async function place(page: Page, step: LessonStep) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const el = await visibleAnchor(page, step.target);
  // Leave the page at the top when the element already shows there (or when asked to), so the picture keeps the
  // page's own heading. Otherwise bring the element in: its top just under the header when it is tall, else centred.
  await el?.evaluate((node, top) => {
    const r = node.getBoundingClientRect();
    const vh = window.innerHeight;
    const fits = r.top >= 0 && r.top < vh * 0.72 && (r.bottom <= vh - 24 || r.height > vh * 0.6);
    if (fits || (top && r.top < vh * 0.72)) return;
    // Walk up to the element that scrolls, which may be a menu rather than the page.
    if (r.height > vh * 0.6) window.scrollBy(0, r.top - 140);
    else node.scrollIntoView({ block: "center" });
  }, step.capture.scroll === "top");
  await page.waitForTimeout(400);
}

async function boxes(page: Page, step: LessonStep): Promise<MarkerBox[]> {
  const vp = page.viewportSize()!;
  const out: MarkerBox[] = [];
  for (const anchor of [step.target, ...(step.markers ?? [])]) {
    const el = await visibleAnchor(page, anchor);
    const b = el ? await el.boundingBox() : null;
    if (!b) continue;
    const x = Math.max(0, b.x);
    const y = Math.max(0, b.y);
    const w = Math.min(vp.width, b.x + b.width) - x;
    const h = Math.min(vp.height, b.y + b.height) - y;
    if (w <= 4 || h <= 4) continue;
    const r = (n: number) => Math.round(n * 10000) / 10000;
    out.push({ x: r(x / vp.width), y: r(y / vp.height), w: r(w / vp.width), h: r(h / vp.height) });
  }
  return out;
}

function save(buffer: Buffer, name: string, ext: string): string {
  const hash = createHash("sha1").update(buffer).digest("hex").slice(0, 10);
  // Named by content alone, so the same picture used by several steps is stored once.
  const file = `${name.split("-").at(-1)}-${hash}.${ext}`;
  writeFileSync(join(OUT_DIR, file), buffer);
  return `/learn-pictures/${file}`;
}

async function still(png: Buffer, name: string, width: number): Promise<CapturedImage> {
  const img = sharp(png).resize({ width, withoutEnlargement: true });
  const out = await img.webp({ quality: 74, effort: 5 }).toBuffer();
  const meta = await sharp(out).metadata();
  return { src: save(out, name, "webp"), width: meta.width!, height: meta.height! };
}

/** Records a clip as frames while the actions run, then joins them into a looping animated WebP. */
async function clip(page: Page, actions: CaptureAction[], name: string) {
  const frames: { at: number; png: Buffer }[] = [];
  let recording = true;
  const grab = (async () => {
    while (recording) frames.push({ at: Date.now(), png: await page.screenshot({ type: "png" }) });
  })();
  for (const a of actions) await act(page, a);
  recording = false;
  await grab;
  const width = 960;
  const resized = await Promise.all(frames.map((f) => sharp(f.png).resize({ width }).png().toBuffer()));
  // Each frame shows until the next one was taken. The last holds a moment before the loop starts again.
  const delay = frames.map((f, i) => (i + 1 < frames.length ? Math.max(60, frames[i + 1].at - f.at) : 1800));
  const anim = await sharp(resized, { join: { animated: true } }).webp({ quality: 60, effort: 5, loop: 0, delay }).toBuffer();
  const poster = await sharp(resized.at(-1)!).webp({ quality: 74 }).toBuffer();
  return { src: save(anim, `${name}-clip`, "webp"), poster: save(poster, `${name}-poster`, "webp"), type: "webp" as const };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const manifest: LearnManifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { generatedAt: null, steps: {} };

  let ids: Record<string, string> = {};
  let adminEmail = "learn-demo@demo.studioanju.test";
  if (!skipSeed) {
    const { seedLearnDemo } = await import("./learn-demo-seed");
    const seeded = await seedLearnDemo();
    ids = Object.fromEntries(Object.entries(seeded.ids).filter(([, v]) => typeof v === "string")) as Record<string, string>;
    adminEmail = seeded.adminEmail;
  } else {
    const { learnDemoIds } = await import("./learn-demo-seed");
    const found = await learnDemoIds();
    ids = Object.fromEntries(Object.entries(found.ids).filter(([, v]) => typeof v === "string")) as Record<string, string>;
    adminEmail = found.adminEmail;
  }

  const port = givenUrl ? null : await freePort();
  const base = givenUrl ?? `http://localhost:${port}`;
  const app = port ? startApp(port) : null;
  const stop = () => {
    if (!app?.pid) return;
    try {
      process.kill(-app.pid, "SIGTERM");
    } catch {}
  };
  process.on("exit", stop);
  process.on("SIGINT", () => process.exit(130));

  const problems: string[] = [];
  try {
    await waitFor(`${base}/sign-in`);
    const browser = await chromium.launch();
    const state = await signIn(browser, base, adminEmail);
    // Lesson steps, then the help pictures. Anything on the catalogue goes last, since it changes most often.
    const lessonSteps = modules.filter((m) => !m.pendingCapture).flatMap((m) => m.steps);
    const pictureSteps = pictures.map((p) => ({ ...p, slug: p.id, module: "pictures", title: p.id, roles: [], caption: "", help: "", version: 1 }) as LessonStep);
    const catalogueLast = (s: LessonStep) => (s.id.startsWith("catalogue.") || s.id.startsWith("pic.catalogue") ? 1 : 0);
    const steps = [...lessonSteps, ...pictureSteps]
      .filter((s) => !only || s.id === only || s.module === only || s.id.startsWith(only))
      .filter((s) => !skip || !(s.id === skip || s.module === skip || s.id.startsWith(skip)))
      .sort((a, b) => catalogueLast(a) - catalogueLast(b));

    for (const step of steps) {
      const path = fillRoute(step.route, ids);
      const query = step.capture.query ? step.capture.query.replace(/\[([^\]]+)\]/g, (_, k: string) => encodeURIComponent(ids[k] ?? "")) : "";
      const url = path && query ? `${path}?${query}` : path;
      if (!url) {
        problems.push(`${step.id}: the demo studio has nothing to open for ${step.route}`);
        continue;
      }
      const entry: CapturedStep = { version: step.version, markers: {}, capturedAt: new Date().toISOString() };
      const variants: { key: "light" | "dark" | "phoneLight" | "phoneDark"; theme: "light" | "dark"; phone: boolean }[] = [
        ...step.capture.themes.map((t) => ({ key: t, theme: t, phone: false })),
        ...(step.capture.phone ? step.capture.themes.map((t) => ({ key: (t === "light" ? "phoneLight" : "phoneDark") as "phoneLight" | "phoneDark", theme: t, phone: true })) : []),
      ];
      for (const v of variants) {
        const context = await themedContext(browser, state, v.theme, v.phone, false);
        const page = await context.newPage();
        const found = await open(page, `${base}${url}`, step.target);
        if (!found) problems.push(`${step.id} (${v.key}): anchor ${step.target} not visible on ${url}`);
        if (step.capture.kind === "still" && step.capture.actions) for (const a of step.capture.actions) await act(page, a).catch((e) => problems.push(`${step.id}: ${e.message}`));
        await place(page, step);
        const name = `${step.id.replace(/\./g, "-")}-${v.key}`;
        entry.markers[v.key] = await boxes(page, step);
        entry[v.key] = await still(await page.screenshot({ type: "png" }), name, v.phone ? PHONE.width * 2 : DESKTOP.width);
        await context.close();

        if (step.capture.kind === "clip" && step.capture.actions && !v.phone) {
          const moving = await themedContext(browser, state, v.theme, false, true);
          const p2 = await moving.newPage();
          await open(p2, `${base}${url}`, step.target);
          await place(p2, step);
          try {
            entry.clip = { ...(entry.clip ?? {}), [v.theme]: await clip(p2, step.capture.actions, name) };
          } catch (e) {
            problems.push(`${step.id} clip: ${(e as Error).message}`);
          }
          await moving.close();
        }
      }
      manifest.steps[step.id] = entry;
      console.log(`captured ${step.id}`);
    }
    await browser.close();
  } finally {
    stop();
  }

  manifest.generatedAt = new Date().toISOString();
  // Drop steps that no longer exist, then any picture no step uses.
  const known = new Set([...modules.flatMap((m) => m.steps.map((s) => s.id)), ...pictures.map((p) => p.id)]);
  for (const id of Object.keys(manifest.steps)) if (!known.has(id)) delete manifest.steps[id];
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  const used = new Set(JSON.stringify(manifest).match(/\/learn-pictures\/[^"]+/g)?.map((s) => s.slice("/learn-pictures/".length)) ?? []);
  for (const f of readdirSync(OUT_DIR)) {
    const full = join(OUT_DIR, f);
    if (f.endsWith(".webp") && !used.has(f)) unlinkSync(full);
  }
  rmSync(MAIL_FILE, { force: true });

  if (problems.length) {
    console.error(`\n${problems.length} problem${problems.length === 1 ? "" : "s"}:`);
    for (const p of problems) console.error(`  ${p}`);
    process.exitCode = 1;
  }
  console.log(`\nManifest written with ${Object.keys(manifest.steps).length} steps.`);
  process.exit();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
