"use client";

import { useThree } from "@react-three/fiber";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Vector2 } from "three";

// Lets a 3D view hand a high resolution capture of itself to whatever wraps it, such as the render capture panel.
// The view is drawn once more at the larger size and read back straight away, so the page does not need to keep
// every frame in memory to be able to capture one.

export type Capture = (width?: number) => Promise<Blob | null>;
type Holder = { get: () => Capture | null; set: (capture: Capture | null) => void };

const CaptureContext = createContext<Holder | null>(null);

export function CaptureProvider({ children }: { children: ReactNode }) {
  const [holder] = useState<Holder>(() => {
    let current: Capture | null = null;
    return { get: () => current, set: (next) => (current = next) };
  });
  return <CaptureContext.Provider value={holder}>{children}</CaptureContext.Provider>;
}

export const useCapture = () => useContext(CaptureContext);

// Placed inside a canvas. Draws the current view at the width asked for, 2560 pixels by default.
export function CaptureHandle({ before, after }: { before?: () => void; after?: () => void }) {
  const holder = useContext(CaptureContext);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!holder) return;
    const capture: Capture = async (width = 2560) => {
      const size = gl.getSize(new Vector2());
      const ratio = gl.getPixelRatio();
      const limit = gl.capabilities.maxTextureSize || 4096;
      const scale = Math.max(1, Math.min(width / Math.max(1, size.x), limit / Math.max(1, size.x), limit / Math.max(1, size.y)));
      before?.();
      gl.setPixelRatio(scale);
      gl.render(scene, camera);
      // The picture is copied as soon as toBlob is called, before anything else can draw.
      const blob = new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, "image/png"));
      gl.setPixelRatio(ratio);
      after?.();
      gl.render(scene, camera);
      return blob;
    };
    holder.set(capture);
    return () => {
      if (holder.get() === capture) holder.set(null);
    };
  }, [holder, gl, scene, camera, before, after]);
  return null;
}
