"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { PanoramaCapture, type PanoramaCaptureHandle } from "./panorama-capture";
import { TourLighting, TourScene } from "./tour-scene";

// A small off-screen 3D scene of the plan, kept on the page only to capture each room's plain 360 degree view.
// Loaded after the page (see capture-stage-loader) because the 3D engine only runs in the browser.
export default function CaptureStage({ plan, pieces, onReady }: { plan: PlanGeometry; pieces: Piece[]; onReady: (handle: PanoramaCaptureHandle | null) => void }) {
  const handle = useRef<PanoramaCaptureHandle>(null);
  useEffect(() => {
    // The scene is ready once the canvas has drawn at least once.
    const timer = setTimeout(() => onReady(handle.current), 300);
    return () => {
      clearTimeout(timer);
      onReady(null);
    };
  }, [onReady]);
  return (
    <div aria-hidden className="pointer-events-none fixed -left-[9999px] top-0 size-16 overflow-hidden opacity-0">
      <Canvas gl={{ preserveDrawingBuffer: false, antialias: false }} dpr={1} frameloop="demand">
        <TourLighting />
        <TourScene plan={plan} pieces={pieces} />
        <PanoramaCapture ref={handle} />
      </Canvas>
    </div>
  );
}
