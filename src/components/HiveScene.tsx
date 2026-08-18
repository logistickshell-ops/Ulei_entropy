"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HiveCrystal } from "./HiveCrystal";
import { SparkField } from "./SparkField";
import type { ActionEvent, TickPacket } from "@/hooks/useHiveStream";

const MIN_Z = 2.0;
const MAX_Z = 9.0;
const DEFAULT_DESKTOP = 3.8;
const DEFAULT_MOBILE = 4.6;

function isMobileUA() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  );
}

/* ---- Camera rig with wheel + pinch zoom ---- */
function CameraRig({
  zoomRef,
  setZoomUI,
  min,
  max,
  defaultZ,
}: {
  zoomRef: React.MutableRefObject<number>;
  setZoomUI: (z: number) => void;
  min: number;
  max: number;
  defaultZ: number;
}) {
  const { camera, gl } = useThree();
  const startDist = useRef<number | null>(null);
  const startZoom = useRef<number>(zoomRef.current);
  const wheelCooldown = useRef<number>(0);

  // smooth follow
  useFrame(() => {
    const target = zoomRef.current;
    camera.position.z = THREE.MathUtils.lerp(
      camera.position.z,
      target,
      0.12,
    );
    camera.updateProjectionMatrix();
    // sync UI throttled
    const now = performance.now();
    if (now - wheelCooldown.current > 120) {
      wheelCooldown.current = now;
      setZoomUI(camera.position.z);
    }
  });

  useEffect(() => {
    const el = gl.domElement;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = Math.sign(e.deltaY) * 0.42;
      zoomRef.current = THREE.MathUtils.clamp(
        zoomRef.current + delta,
        min,
        max,
      );
      setZoomUI(zoomRef.current);
    };

    const onDblClick = () => {
      zoomRef.current = defaultZ;
      setZoomUI(defaultZ);
    };

    const getDist = (a: Touch, b: Touch) =>
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        startDist.current = getDist(e.touches[0], e.touches[1]);
        startZoom.current = zoomRef.current;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && startDist.current !== null) {
        e.preventDefault();
        const cur = getDist(e.touches[0], e.touches[1]);
        if (cur > 10) {
          const ratio = startDist.current / cur; // spread => ratio <1 => zoom in
          zoomRef.current = THREE.MathUtils.clamp(
            startZoom.current * ratio,
            min,
            max,
          );
          setZoomUI(zoomRef.current);
        }
      }
    };

    const onTouchEnd = () => {
      startDist.current = null;
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("dblclick", onDblClick);
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);

    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("dblclick", onDblClick);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [gl, min, max, defaultZ, setZoomUI, zoomRef]);

  return null;
}

export function HiveScene({
  packet,
  actions,
  reducedMotion = false,
}: {
  packet: TickPacket | null;
  actions: ActionEvent[];
  reducedMotion?: boolean;
}) {
  const mobile = isMobileUA();
  const defaultZ = mobile ? DEFAULT_MOBILE : DEFAULT_DESKTOP;
  const [zoom, setZoom] = useState(defaultZ);
  const zoomRef = useRef(zoom);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // keep ref in sync with state
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const bumpZoom = useCallback(
    (dir: number) => {
      const next = THREE.MathUtils.clamp(
        zoomRef.current + dir * 0.55,
        MIN_Z,
        MAX_Z,
      );
      zoomRef.current = next;
      setZoom(next);
    },
    [],
  );

  const resetZoom = useCallback(() => {
    zoomRef.current = defaultZ;
    setZoom(defaultZ);
  }, [defaultZ]);

  // dpr adaptive: low memory devices -> 0.85
  const dpr =
    reducedMotion || mobile
      ? 1
      : typeof window !== "undefined"
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : 1;

  // progressive low-end detection
  const veryLowEnd =
    typeof navigator !== "undefined" &&
    // @ts-expect-error deviceMemory experimental
    (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 2);

  return (
    <div className="absolute inset-0 z-0 touch-none select-none">
      <Canvas
        camera={{ position: [0, 0.3, defaultZ], fov: 52, near: 0.1, far: 30 }}
        gl={{
          antialias: !mobile && !veryLowEnd,
          alpha: false,
          powerPreference: "low-power",
          stencil: false,
          depth: true,
        }}
        dpr={veryLowEnd ? 0.85 : dpr}
        frameloop={reducedMotion ? "demand" : "always"}
        className="!absolute inset-0 !touch-none"
        flat
      >
        <color attach="background" args={["#0a0520"]} />
        <CameraRig zoomRef={zoomRef} setZoomUI={setZoom} min={MIN_Z} max={MAX_Z} defaultZ={defaultZ} />
        <HiveCrystal packet={packet} reducedMotion={reducedMotion} />
        <SparkField
          actions={actions}
          color={packet?.color ?? [0.12, 0.6, 1.0]}
          entropy={packet?.entropy ?? 0.3}
          reducedMotion={reducedMotion}
        />
      </Canvas>

      {/* Zoom UI - desktop wheel hint + buttons */}
      <div className="zoom-controls glass pointer-events-auto absolute right-2 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-1 rounded-xl p-1 sm:flex">
        <button
          aria-label="приблизить"
          className="zoom-btn"
          onClick={() => bumpZoom(-1)}
        >
          ＋
        </button>
        <div className="zoom-track">
          <div
            className="zoom-fill"
            style={{
              height: `${((MAX_Z - zoom) / (MAX_Z - MIN_Z)) * 100}%`,
            }}
          />
        </div>
        <button
          aria-label="отдалить"
          className="zoom-btn"
          onClick={() => bumpZoom(1)}
        >
          －
        </button>
        <button
          aria-label="сброс зума"
          className="zoom-reset"
          onClick={resetZoom}
          title="сброс (двойной клик по кристаллу)"
        >
          ◎
        </button>
      </div>

      {/* Mobile zoom buttons - larger touch targets */}
      <div className="zoom-controls-mobile pointer-events-auto absolute bottom-[112px] right-2 z-20 flex flex-col gap-2 sm:hidden">
        <button
          aria-label="приблизить"
          className="zoom-btn-mob glass"
          onClick={() => bumpZoom(-1)}
        >
          ＋
        </button>
        <button
          aria-label="отдалить"
          className="zoom-btn-mob glass"
          onClick={() => bumpZoom(1)}
        >
          －
        </button>
      </div>

      {/* Hint for wheel zoom - shows once */}
      {mounted && !mobile && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 animate-[fadeHint_6s_ease_forwards] rounded-full bg-black/40 px-3 py-1 text-[10px] tracking-widest text-white/40 backdrop-blur sm:block">
          ● колесо / щипок — зум ● двойной клик — сброс
        </div>
      )}
    </div>
  );
}
