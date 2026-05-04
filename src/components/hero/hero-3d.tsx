"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  AdaptiveDpr,
  AdaptiveEvents,
  Center,
  Float,
  PerformanceMonitor,
  Preload,
  PresentationControls,
  useGLTF,
} from "@react-three/drei";
import { useReducedMotion } from "framer-motion";
import { Suspense, useEffect, useRef, useState } from "react";
import type { Group } from "three";

// Bee model: CC-BY by jeremy on Poly Pizza, https://poly.pizza/m/6ktZgxSVVn1.
useGLTF.preload("/3d/bee.glb");

function Bee({ animated }: { animated: boolean }) {
  const ref = useRef<Group>(null);
  const { scene } = useGLTF("/3d/bee.glb") as unknown as { scene: Group };

  useFrame((state) => {
    if (!animated || !ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.z = Math.sin(t * 0.4) * 0.18;
    ref.current.position.y = Math.sin(t * 14) * 0.006;
  });

  const content = (
    <group ref={ref} position={[-0.4, -0.25, 0]}>
      <group rotation={[-Math.PI / 10, Math.PI + Math.PI / 5, 0]}>
        <Center>
          <primitive object={scene} scale={0.42} />
        </Center>
      </group>
    </group>
  );

  // Skip Float when reduced-motion is preferred (WCAG 2.1).
  return animated ? (
    <Float speed={0.45} rotationIntensity={0.02} floatIntensity={0.18}>
      {content}
    </Float>
  ) : (
    content
  );
}

// Dispatches `alex:hero-ready` after the first rendered frame so the splash can hide.
function ReadyDispatcher() {
  const dispatched = useRef(false);
  useFrame(() => {
    if (!dispatched.current && typeof window !== "undefined") {
      dispatched.current = true;
      window.dispatchEvent(new Event("alex:hero-ready"));
    }
  });
  return null;
}

// preventDefault on `webglcontextlost` is required — without it the browser
// will never fire `webglcontextrestored`. Full Canvas remount (onLost) only
// triggers for late losses to avoid React StrictMode mount/unmount artifacts in dev.
const STABLE_MOUNT_DELAY_MS = 3000;

function ContextRecovery({ onLost }: { onLost: () => void }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    const canvas = gl.domElement;
    const mountedAt = performance.now();

    const onVisibility = () => {
      if (!document.hidden) invalidate();
    };
    const onFocus = () => invalidate();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      const age = performance.now() - mountedAt;
      if (age > STABLE_MOUNT_DELAY_MS) onLost();
    };
    const onContextRestored = () => invalidate();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
    };
  }, [gl, invalidate, onLost]);

  return null;
}

export function Hero3D() {
  const reducedMotion = useReducedMotion() ?? false;
  const animated = !reducedMotion;

  // PerformanceMonitor lowers this cap on sustained FPS drops.
  const [dprMax, setDprMax] = useState(1.5);

  // Bump key on context loss to force a full Canvas remount — drei/three do not
  // recreate GPU resources by themselves on `webglcontextrestored`.
  const [glKey, setGlKey] = useState(0);
  const handleLost = () => setGlKey((k) => k + 1);

  return (
    <Canvas
      key={glKey}
      camera={{ position: [0, 0, 5.6], fov: 38 }}
      dpr={[1, dprMax]}
      gl={{
        antialias: true,
        alpha: true,
        // powerPreference "high-performance" triggers GPU switch on hybrid laptops
        // (Intel iGPU + dGPU), causing immediate context loss after first frame.
        powerPreference: "default",
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
        stencil: false,
      }}
      // touch-action: none — required by use-gesture (PresentationControls) for touch drag.
      style={{ touchAction: "none" }}
    >
      <PerformanceMonitor
        onDecline={() => setDprMax(1)}
        onIncline={() => setDprMax(1.5)}
      />

      <ambientLight intensity={1.2} />
      <hemisphereLight args={["#FAF8F4", "#1F3D2B", 0.95]} />
      <directionalLight position={[3, 5, 4]} intensity={1.4} />
      <directionalLight position={[-4, 2, -3]} intensity={0.5} color="#C8902C" />

      <Suspense fallback={null}>
        <PresentationControls
          global
          snap
          rotation={[0, 0, 0]}
          polar={[-Math.PI / 6, Math.PI / 6]}
          azimuth={[-Math.PI / 3, Math.PI / 3]}
        >
          <Bee animated={animated} />
        </PresentationControls>

        {/* Sparkles moved to <HeroSparkles /> (pure SVG/CSS overlay) — works
            on every breakpoint including mobile where this canvas is hidden. */}
        <Preload all />
      </Suspense>

      <AdaptiveDpr pixelated />
      <AdaptiveEvents />
      <ReadyDispatcher />
      <ContextRecovery onLost={handleLost} />
    </Canvas>
  );
}
