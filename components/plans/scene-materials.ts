import { CanvasTexture, Color, DoubleSide, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Material } from "three";
import type { SurfaceKind, SurfaceSpec } from "@/lib/plans/materials";

// Materials for the 3D scene. Every texture is drawn here in the browser, so nothing is loaded from another site
// and the view can always be captured for a render. Textures are drawn in light greys and tinted by the surface's
// colour, so one drawn timber serves every timber in the project.

type Drawn = { map: HTMLCanvasElement; bump: HTMLCanvasElement | null; metres: number };

const SIZE = 512;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blank(fill: number) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = `rgb(${fill},${fill},${fill})`;
  ctx.fillRect(0, 0, SIZE, SIZE);
  return { canvas, ctx };
}

// Soft value noise that tiles without a seam: a small grid of random greys, wrapped, drawn large and smoothed.
function noise(ctx: CanvasRenderingContext2D, cells: number, amount: number, seed: number) {
  const random = seeded(seed);
  const small = document.createElement("canvas");
  small.width = cells + 1;
  small.height = cells + 1;
  const sctx = small.getContext("2d")!;
  const data = sctx.createImageData(cells + 1, cells + 1);
  const values: number[] = [];
  for (let i = 0; i < cells * cells; i++) values.push(random());
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      const v = values[(y % cells) * cells + (x % cells)];
      const k = (y * (cells + 1) + x) * 4;
      const g = v > 0.5 ? 255 : 0;
      data.data[k] = g;
      data.data[k + 1] = g;
      data.data[k + 2] = g;
      data.data[k + 3] = Math.round(Math.abs(v - 0.5) * 2 * amount * 255);
    }
  }
  sctx.putImageData(data, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0.5, 0.5, cells, cells, 0, 0, SIZE, SIZE);
}

// Grain at the level of single pixels, for carpet and fabric.
function speckle(ctx: CanvasRenderingContext2D, amount: number, seed: number) {
  const random = seeded(seed);
  const image = ctx.getImageData(0, 0, SIZE, SIZE);
  for (let i = 0; i < image.data.length; i += 4) {
    const d = (random() - 0.5) * amount;
    image.data[i] += d;
    image.data[i + 1] += d;
    image.data[i + 2] += d;
  }
  ctx.putImageData(image, 0, 0);
}

function copy(canvas: HTMLCanvasElement) {
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  out.getContext("2d")!.drawImage(canvas, 0, 0);
  return out;
}

function plaster(): Drawn {
  const { canvas, ctx } = blank(240);
  noise(ctx, 6, 0.018, 1);
  noise(ctx, 24, 0.014, 2);
  speckle(ctx, 4, 3);
  return { map: canvas, bump: copy(canvas), metres: 2.4 };
}

// Boards 200 mm wide, staggered, with grain running along them and a fine gap at each joint.
function timber(): Drawn {
  const random = seeded(11);
  const { canvas, ctx } = blank(222);
  const { canvas: bump, ctx: bctx } = blank(200);
  const boards = 6;
  const bw = SIZE / boards;
  for (let i = 0; i < boards; i++) {
    let y = -random() * SIZE;
    while (y < SIZE) {
      const length = SIZE * (0.45 + random() * 0.55);
      const tone = 196 + Math.round(random() * 48);
      for (const wrap of [0, SIZE, -SIZE]) {
        ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
        ctx.fillRect(i * bw, y + wrap, bw, length);
        // Grain: long wavy lines along the board.
        const lines = 26;
        for (let k = 0; k < lines; k++) {
          const gx = i * bw + random() * bw;
          const shade = random() < 0.5 ? 0 : 255;
          ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.03 + random() * 0.07})`;
          ctx.lineWidth = 0.6 + random() * 1.6;
          ctx.beginPath();
          ctx.moveTo(gx, y + wrap);
          const wave = 1 + random() * 3;
          const phase = random() * Math.PI * 2;
          for (let t = 0; t <= length; t += 16) ctx.lineTo(Math.min(i * bw + bw - 1, Math.max(i * bw + 1, gx + Math.sin(t / 60 + phase) * wave)), y + wrap + t);
          ctx.stroke();
        }
        // A knot now and then.
        if (random() < 0.25) {
          ctx.fillStyle = "rgba(60,40,20,0.12)";
          ctx.beginPath();
          ctx.ellipse(i * bw + bw * (0.25 + random() * 0.5), y + wrap + length * random(), 2 + random() * 3, 5 + random() * 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(40,30,20,0.55)";
        ctx.fillRect(i * bw, y + wrap, bw, 1.5);
        bctx.fillStyle = "rgb(60,60,60)";
        bctx.fillRect(i * bw, y + wrap, bw, 2);
      }
      y += length;
    }
    ctx.fillStyle = "rgba(40,30,20,0.55)";
    ctx.fillRect(i * bw, 0, 1.5, SIZE);
    bctx.fillStyle = "rgb(60,60,60)";
    bctx.fillRect(i * bw, 0, 2, SIZE);
  }
  return { map: canvas, bump, metres: 1.2 };
}

// Grain for a piece of furniture: one board's figure, with no joints, stretched over the whole part.
function grain(): Drawn {
  const random = seeded(17);
  const { canvas, ctx } = blank(226);
  noise(ctx, 6, 0.05, 18);
  for (let k = 0; k < 140; k++) {
    const gy = random() * SIZE;
    const shade = random() < 0.55 ? 0 : 255;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.025 + random() * 0.06})`;
    ctx.lineWidth = 0.5 + random() * 1.4;
    ctx.beginPath();
    const wave = 1 + random() * 4;
    const phase = random() * Math.PI * 2;
    for (let x = -8; x <= SIZE + 8; x += 12) ctx.lineTo(x, gy + Math.sin(x / 90 + phase) * wave);
    ctx.stroke();
  }
  return { map: canvas, bump: null, metres: 1 };
}

// Natural stone: soft clouding with fine veins.
function stone(): Drawn {
  const random = seeded(21);
  const { canvas, ctx } = blank(236);
  noise(ctx, 4, 0.08, 22);
  noise(ctx, 16, 0.05, 23);
  for (let v = 0; v < 7; v++) {
    ctx.strokeStyle = `rgba(90,85,80,${0.06 + random() * 0.12})`;
    ctx.lineWidth = 0.5 + random() * 1.8;
    ctx.beginPath();
    let x = random() * SIZE;
    let y = random() * SIZE;
    ctx.moveTo(x, y);
    for (let s = 0; s < 40; s++) {
      x += (random() - 0.3) * 30;
      y += (random() - 0.5) * 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  speckle(ctx, 4, 24);
  return { map: canvas, bump: null, metres: 1.6 };
}

// Tiles 600 mm square with a fine grout line.
function tile(): Drawn {
  const random = seeded(31);
  const { canvas, ctx } = blank(236);
  const { canvas: bump, ctx: bctx } = blank(220);
  const n = 2;
  const t = SIZE / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const tone = 228 + Math.round(random() * 14);
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
      ctx.fillRect(i * t, j * t, t, t);
    }
  }
  noise(ctx, 12, 0.04, 32);
  ctx.fillStyle = "rgb(165,160,152)";
  bctx.fillStyle = "rgb(40,40,40)";
  for (let i = 0; i < n; i++) {
    ctx.fillRect(i * t - 1.5, 0, 3, SIZE);
    ctx.fillRect(0, i * t - 1.5, SIZE, 3);
    bctx.fillRect(i * t - 2, 0, 4, SIZE);
    bctx.fillRect(0, i * t - 2, SIZE, 4);
  }
  ctx.fillRect(SIZE - 1.5, 0, 1.5, SIZE);
  ctx.fillRect(0, SIZE - 1.5, SIZE, 1.5);
  return { map: canvas, bump, metres: 1.2 };
}

function carpet(): Drawn {
  const { canvas, ctx } = blank(226);
  noise(ctx, 40, 0.08, 41);
  speckle(ctx, 34, 42);
  return { map: canvas, bump: copy(canvas), metres: 0.6 };
}

function concrete(): Drawn {
  const { canvas, ctx } = blank(228);
  noise(ctx, 5, 0.1, 51);
  noise(ctx, 20, 0.06, 52);
  speckle(ctx, 12, 53);
  return { map: canvas, bump: copy(canvas), metres: 2 };
}

// A close weave for upholstery.
function fabric(): Drawn {
  const { canvas, ctx } = blank(232);
  for (let y = 0; y < SIZE; y += 4) {
    ctx.fillStyle = "rgba(0,0,0,0.05)";
    ctx.fillRect(0, y, SIZE, 2);
  }
  for (let x = 0; x < SIZE; x += 4) {
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(x, 0, 2, SIZE);
  }
  noise(ctx, 16, 0.06, 61);
  speckle(ctx, 16, 62);
  return { map: canvas, bump: copy(canvas), metres: 0.4 };
}

function rattan(): Drawn {
  const { canvas, ctx } = blank(222);
  const cell = 16;
  for (let y = 0; y < SIZE; y += cell) {
    for (let x = 0; x < SIZE; x += cell) {
      const across = ((x + y) / cell) % 2 === 0;
      ctx.fillStyle = across ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.1)";
      ctx.fillRect(x + 1, y + 1, across ? cell - 2 : cell / 2 - 1, across ? cell / 2 - 1 : cell - 2);
    }
  }
  speckle(ctx, 14, 71);
  return { map: canvas, bump: copy(canvas), metres: 0.3 };
}

function brushed(): Drawn {
  const random = seeded(81);
  const { canvas, ctx } = blank(230);
  for (let i = 0; i < 400; i++) {
    const shade = random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.02 + random() * 0.05})`;
    ctx.fillRect(0, random() * SIZE, SIZE, 0.5 + random());
  }
  return { map: canvas, bump: null, metres: 0.5 };
}

function soft(seed: number, amount: number): Drawn {
  const { canvas, ctx } = blank(236);
  noise(ctx, 10, amount, seed);
  speckle(ctx, 6, seed + 1);
  return { map: canvas, bump: null, metres: 1 };
}

function leaves(): Drawn {
  const random = seeded(91);
  const { canvas, ctx } = blank(200);
  for (let i = 0; i < 900; i++) {
    const tone = 140 + Math.round(random() * 115);
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
    ctx.beginPath();
    ctx.ellipse(random() * SIZE, random() * SIZE, 4 + random() * 8, 2 + random() * 4, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return { map: canvas, bump: copy(canvas), metres: 0.5 };
}

const drawers: Partial<Record<SurfaceKind, () => Drawn>> = {
  plaster,
  timber,
  stone,
  tile,
  carpet,
  concrete,
  fabric,
  leather: () => soft(101, 0.12),
  rattan,
  metal: brushed,
  ceramic: () => soft(111, 0.05),
  paper: () => soft(121, 0.04),
  plant: leaves,
};

const drawn = new Map<SurfaceKind, Drawn | null>();
let drawnGrain: Drawn | null = null;
function drawnFor(kind: SurfaceKind, use: "surface" | "furniture") {
  if (kind === "timber" && use === "furniture") return (drawnGrain ??= grain());
  if (!drawn.has(kind)) drawn.set(kind, drawers[kind]?.() ?? null);
  return drawn.get(kind)!;
}

const finish: Record<SurfaceKind, { roughness: number; metalness: number; bump: number }> = {
  plaster: { roughness: 0.94, metalness: 0, bump: 0.25 },
  timber: { roughness: 0.58, metalness: 0, bump: 0.6 },
  stone: { roughness: 0.32, metalness: 0, bump: 0 },
  tile: { roughness: 0.42, metalness: 0, bump: 0.8 },
  carpet: { roughness: 1, metalness: 0, bump: 1.2 },
  concrete: { roughness: 0.82, metalness: 0, bump: 0.4 },
  fabric: { roughness: 0.96, metalness: 0, bump: 0.6 },
  leather: { roughness: 0.55, metalness: 0, bump: 0 },
  rattan: { roughness: 0.85, metalness: 0, bump: 1 },
  metal: { roughness: 0.38, metalness: 1, bump: 0 },
  glass: { roughness: 0.04, metalness: 0, bump: 0 },
  ceramic: { roughness: 0.3, metalness: 0, bump: 0 },
  mirror: { roughness: 0.03, metalness: 1, bump: 0 },
  paper: { roughness: 0.9, metalness: 0, bump: 0 },
  plant: { roughness: 0.8, metalness: 0, bump: 1 },
  shade: { roughness: 0.9, metalness: 0, bump: 0 },
};

// Surfaces such as walls and floors have coordinates in metres, so a texture repeats at its true size.
// Furniture parts are stretched boxes with coordinates from 0 to 1, so they repeat a fixed number of times instead.
function texture(source: HTMLCanvasElement, repeat: number, colour: boolean) {
  const made = new CanvasTexture(source);
  made.wrapS = RepeatWrapping;
  made.wrapT = RepeatWrapping;
  made.repeat.set(repeat, repeat);
  made.anisotropy = 4;
  made.minFilter = LinearMipmapLinearFilter;
  made.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  return made;
}

const materials = new Map<string, Material>();

// The material for a surface or part. For furniture the colour comes from each instance, so the material stays white.
export function materialFor(spec: SurfaceSpec, use: "surface" | "furniture", options: { ghost?: boolean } = {}): Material {
  const key = `${use}:${use === "surface" ? spec.colour : ""}:${spec.kind}:${options.ghost ? "ghost" : ""}`;
  const found = materials.get(key);
  if (found) return found;
  const look = finish[spec.kind];
  const art = drawnFor(spec.kind, use);
  const repeat = art ? (use === "surface" ? 1 / art.metres : spec.kind === "fabric" || spec.kind === "carpet" ? 3 : 1) : 1;
  const material = new MeshStandardMaterial({
    color: new Color(use === "surface" ? spec.colour : "#ffffff"),
    roughness: look.roughness,
    metalness: look.metalness,
    map: art ? texture(art.map, repeat, true) : null,
    bumpMap: art?.bump && look.bump ? texture(art.bump, repeat, false) : null,
    bumpScale: look.bump,
  });
  if (spec.kind === "glass") {
    material.transparent = true;
    material.opacity = 0.16;
    material.depthWrite = false;
    material.envMapIntensity = 2;
  }
  if (spec.kind === "mirror") material.envMapIntensity = 1.4;
  if (spec.kind === "shade") {
    material.side = DoubleSide;
    material.emissive = new Color("#ffcf96");
    material.emissiveIntensity = 0;
    material.userData.glow = 0.8;
  }
  if (options.ghost) {
    material.transparent = true;
    material.opacity = 0.55;
  }
  materials.set(key, material);
  return material;
}

// Every shade and bulb glows by the same amount, set by the time of day.
export function setGlow(level: number) {
  for (const material of materials.values()) {
    if (material instanceof MeshStandardMaterial && material.userData.glow) material.emissiveIntensity = material.userData.glow * level;
  }
}

// The average colour of a picture from our own site, used for a finish with a picture but no recorded colour.
const averages = new Map<string, Promise<string | null>>();
export function averageColour(url: string): Promise<string | null> {
  if (!url.startsWith("/")) return Promise.resolve(null);
  let found = averages.get(url);
  if (!found) {
    found = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0, 8, 8);
        const data = ctx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const n = data.length / 4;
        resolve(`#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("")}`);
      };
      image.onerror = () => resolve(null);
      image.src = url;
    });
    averages.set(url, found);
  }
  return found;
}
