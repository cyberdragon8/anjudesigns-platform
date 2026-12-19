"use client";

import { useThree } from "@react-three/fiber";
import { useImperativeHandle, type Ref } from "react";
import { ACESFilmicToneMapping, CubeCamera, HalfFloatType, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, WebGLCubeRenderTarget, WebGLRenderTarget } from "three";
import { EYE_HEIGHT_MM, type Point } from "@/lib/tour/geometry";

// Captures a 360 panorama from inside the 3D scene it is placed in. A cube camera takes the six square views around
// the standing point, then one pass unwraps them into an equirectangular picture twice as wide as it is high,
// using the same direction formula as the tour viewer (lib/tour/geometry.ts), so the two always agree.

export type PanoramaCaptureHandle = { capture: (at: Point, options?: { width?: number }) => Promise<Blob> };

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// u across from 0 to 1 is the turning angle from -PI to PI, with 0 looking up the page (negative z).
// v down from 0 to 1 is the tilt from straight up to straight down. Output is encoded for sRGB screens.
const fragment = /* glsl */ `
  uniform samplerCube cube;
  uniform float uExposure;
  uniform bool uFilmic;
  varying vec2 vUv;
  const float PI = 3.141592653589793;
  vec3 toSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }
  // The same filmic curve the 3D view applies on screen (three.js ACES), so the capture looks like the view.
  vec3 rrtOdt(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }
  vec3 aces(vec3 c) {
    const mat3 inputMat = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
    const mat3 outputMat = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
    c *= uExposure / 0.6;
    return clamp(outputMat * rrtOdt(inputMat * c), 0.0, 1.0);
  }
  void main() {
    float yaw = (vUv.x - 0.5) * 2.0 * PI;
    // Texture rows run bottom to top, so the top of the picture is v = 1 here.
    float pitch = (vUv.y - 0.5) * PI;
    vec3 dir = vec3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
    vec3 colour = textureCube(cube, dir).rgb;
    colour = uFilmic ? aces(colour) : colour * uExposure;
    gl_FragColor = vec4(toSrgb(clamp(colour, 0.0, 1.0)), 1.0);
  }
`;

export function PanoramaCapture({ ref }: { ref: Ref<PanoramaCaptureHandle> }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useImperativeHandle(
    ref,
    () => ({
      async capture(at, options) {
        const width = Math.max(512, Math.min(8192, Math.round(options?.width ?? 4096)));
        const height = width / 2;
        // Each cube face covers a quarter of the panorama's width.
        const face = Math.min(gl.capabilities.maxCubemapSize, Math.ceil(width / 4 / 256) * 256);
        const cubeTarget = new WebGLCubeRenderTarget(face, { type: HalfFloatType, generateMipmaps: false });
        const cubeCamera = new CubeCamera(0.05, 1000, cubeTarget);
        cubeCamera.position.set(at.x / 1000, EYE_HEIGHT_MM / 1000, at.y / 1000);
        const flatTarget = new WebGLRenderTarget(width, height, { type: UnsignedByteType, format: RGBAFormat, depthBuffer: false });
        const material = new ShaderMaterial({ uniforms: { cube: { value: cubeTarget.texture }, uExposure: { value: gl.toneMappingExposure }, uFilmic: { value: gl.toneMapping === ACESFilmicToneMapping } }, vertexShader: vertex, fragmentShader: fragment, blending: NoBlending, depthTest: false, depthWrite: false });
        const quad = new Mesh(new PlaneGeometry(2, 2), material);
        const flatScene = new Scene();
        flatScene.add(quad);
        const flatCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const previous = gl.getRenderTarget();
        try {
          cubeCamera.update(gl, scene);
          gl.setRenderTarget(flatTarget);
          gl.render(flatScene, flatCamera);
          const pixels = new Uint8Array(width * height * 4);
          gl.readRenderTargetPixels(flatTarget, 0, 0, width, height, pixels);
          return await toJpeg(pixels, width, height);
        } finally {
          gl.setRenderTarget(previous);
          cubeTarget.dispose();
          flatTarget.dispose();
          material.dispose();
          quad.geometry.dispose();
        }
      },
    }),
    [gl, scene],
  );
  return null;
}

// GPU rows come bottom first. Turns them the right way up and encodes the picture.
async function toJpeg(pixels: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  context.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("The panorama could not be encoded");
  return blob;
}
