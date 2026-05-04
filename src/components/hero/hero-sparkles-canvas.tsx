"use client";

import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr, Sparkles } from "@react-three/drei";
import { useReducedMotion } from "framer-motion";

// Lightweight WebGL canvas — particles only, no GLB models, no controls.
// Sits behind the hero content on every breakpoint and gives the section
// motion even on mobile (where the 3D bee scene is hidden). Pointer-events
// disabled so it never interferes with text / buttons above.
export function HeroSparklesCanvas() {
  const reduced = useReducedMotion() ?? false;
  if (reduced) return null;

  return (
    <div className="pointer-events-none absolute inset-0">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 50 }}
        dpr={[1, 1.5]}
        gl={{
          antialias: false,
          alpha: true,
          powerPreference: "default",
          preserveDrawingBuffer: false,
          stencil: false,
        }}
        style={{ touchAction: "none" }}
      >
        <Sparkles
          count={45}
          scale={[10, 6, 4]}
          size={2}
          speed={0.35}
          color="#C8902C"
          opacity={0.75}
        />
        <AdaptiveDpr pixelated />
      </Canvas>
    </div>
  );
}
