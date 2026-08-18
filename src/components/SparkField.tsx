"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ActionEvent } from "@/hooks/useHiveStream";

function detectMobile() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}
function detectLowEnd() {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as unknown as { deviceMemory?: number };
  const mem = nav.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  return (mem !== undefined && mem <= 2) || (cores !== undefined && cores <= 2);
}

const isMob = detectMobile();
const isLow = detectLowEnd();
const AMBIENT_COUNT = isLow ? 30 : isMob ? 50 : 120;
const MAX_ACTION = isLow ? 40 : isMob ? 60 : 120;
const AMBIENT_RADIUS = 4.2;
const FLIGHT_SEC = 1.5;
const SPAWN_RADIUS = 3.2;

interface ActionParticle {
  id: number;
  color: THREE.Color;
  dir: THREE.Vector3;
  progress: number;
  delay: number;
  active: boolean;
  type: string;
}

const ACTION_COLORS: Record<string, THREE.Color> = {
  feed: new THREE.Color("#ffd166"),
  stabilize: new THREE.Color("#4cc9f0"),
  sabotage: new THREE.Color("#f72585"),
};

function makeGlowTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.2, "rgba(255,255,255,0.8)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.25)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function SparkField({
  actions,
  color,
  entropy,
  reducedMotion = false,
}: {
  actions: ActionEvent[];
  color: number[];
  entropy: number;
  reducedMotion?: boolean;
}) {
  // ===== Ambient sparkles =====
  const ambientGeo = useMemo(() => {
    const pos = new Float32Array(AMBIENT_COUNT * 3);
    const col = new Float32Array(AMBIENT_COUNT * 3);
    const sizes = new Float32Array(AMBIENT_COUNT);
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 1.8 + Math.random() * (AMBIENT_RADIUS - 1.8);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const b = 0.25 + Math.random() * 0.5;
      col[i * 3] = b;
      col[i * 3 + 1] = b;
      col[i * 3 + 2] = b;
      sizes[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aRand", new THREE.BufferAttribute(sizes, 1));
    return g;
  }, []);

  const ambientSeedRef = useRef<Float32Array>(
    (() => {
      const s = new Float32Array(AMBIENT_COUNT);
      for (let i = 0; i < AMBIENT_COUNT; i++) s[i] = Math.random() * 100;
      return s;
    })(),
  );

  // ===== Action particles =====
  const actParticles = useRef<ActionParticle[]>([]);
  const seenRef = useRef<Set<number>>(new Set());

  const actGeo = useMemo(() => {
    const pos = new Float32Array(MAX_ACTION * 3);
    const col = new Float32Array(MAX_ACTION * 3);
    for (let i = 0; i < MAX_ACTION; i++) pos[i * 3] = 1e6;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);

  const glowTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    return makeGlowTexture();
  }, []);

  const coreColor = useRef(new THREE.Color(color[0], color[1], color[2]));
  const targetColor = useRef(new THREE.Color(color[0], color[1], color[2]));

  useEffect(() => {
    targetColor.current.setRGB(color[0], color[1], color[2]);
  }, [color]);

  // Spawn action particles – each action becomes a flying sprite of that action's color
  useEffect(() => {
    if (reducedMotion) return;
    for (const a of actions) {
      if (seenRef.current.has(a.id)) continue;
      seenRef.current.add(a.id);

      if (isMob && actParticles.current.filter((p) => p.active).length > MAX_ACTION * 0.85) {
        continue;
      }

      let idx = actParticles.current.findIndex((p) => !p.active);
      if (idx === -1) {
        if (actParticles.current.length < MAX_ACTION) {
          idx = actParticles.current.length;
          actParticles.current.push({
            id: 0,
            color: new THREE.Color(),
            dir: new THREE.Vector3(),
            progress: 0,
            delay: 0,
            active: false,
            type: a.action,
          });
        } else {
          idx = actParticles.current.findIndex((p) => p.progress >= 1);
          if (idx === -1) idx = 0;
        }
      }

      const p = actParticles.current[idx];
      p.id = a.id;
      p.type = a.action;
      p.color.copy(ACTION_COLORS[a.action] ?? new THREE.Color("#fff"));
      const sp = Math.sin(a.phi);
      p.dir.set(sp * Math.cos(a.theta), Math.cos(a.phi), sp * Math.sin(a.theta));
      p.progress = 0;
      p.delay = Math.random() * 0.08;
      p.active = true;
    }
  }, [actions, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    coreColor.current.lerp(targetColor.current, 0.06);

    if (!reducedMotion) {
      const colArr = ambientGeo.getAttribute("color") as THREE.BufferAttribute;
      const seed = ambientSeedRef.current;
      const cc = coreColor.current;
      for (let i = 0; i < AMBIENT_COUNT; i++) {
        const s = seed[i];
        const brightness =
          (0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.5 + s))) *
          (0.4 + entropy * 0.7);
        colArr.array[i * 3] = cc.r * brightness;
        colArr.array[i * 3 + 1] = cc.g * brightness;
        colArr.array[i * 3 + 2] = cc.b * brightness;
      }
      colArr.needsUpdate = true;
    }

    if (reducedMotion) {
      actGeo.setDrawRange(0, 0);
      return;
    }

    const pos = actGeo.getAttribute("position") as THREE.BufferAttribute;
    const col = actGeo.getAttribute("color") as THREE.BufferAttribute;
    const particles = actParticles.current;
    let alive = 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!p.active) {
        (pos.array as Float32Array)[i * 3] = 1e6;
        continue;
      }

      p.progress += delta / FLIGHT_SEC;
      if (p.progress < p.delay) {
        const r = SPAWN_RADIUS;
        (pos.array as Float32Array)[i * 3] = p.dir.x * r;
        (pos.array as Float32Array)[i * 3 + 1] = p.dir.y * r;
        (pos.array as Float32Array)[i * 3 + 2] = p.dir.z * r;
        (col.array as Float32Array)[i * 3] = p.color.r * 0.6;
        (col.array as Float32Array)[i * 3 + 1] = p.color.g * 0.6;
        (col.array as Float32Array)[i * 3 + 2] = p.color.b * 0.6;
        alive++;
        continue;
      }

      const st = Math.min(1, (p.progress - p.delay) / (1 - p.delay));
      if (st >= 1) {
        p.active = false;
        (pos.array as Float32Array)[i * 3] = 1e6;
        (col.array as Float32Array)[i * 3] = 0;
        (col.array as Float32Array)[i * 3 + 1] = 0;
        (col.array as Float32Array)[i * 3 + 2] = 0;
        continue;
      }

      alive++;
      const r = SPAWN_RADIUS * (1 - st);
      (pos.array as Float32Array)[i * 3] = p.dir.x * r;
      (pos.array as Float32Array)[i * 3 + 1] = p.dir.y * r;
      (pos.array as Float32Array)[i * 3 + 2] = p.dir.z * r;

      // blend to core color as it flies into hive, with glowy flash
      const blend = Math.min(1, st * 1.25);
      const bright = 0.8 + 0.9 * Math.sin(st * Math.PI); // peak in middle
      (col.array as Float32Array)[i * 3] = (p.color.r * (1 - blend) + coreColor.current.r * blend) * bright;
      (col.array as Float32Array)[i * 3 + 1] = (p.color.g * (1 - blend) + coreColor.current.g * blend) * bright;
      (col.array as Float32Array)[i * 3 + 2] = (p.color.b * (1 - blend) + coreColor.current.b * blend) * bright;
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    actGeo.setDrawRange(0, alive > 0 ? particles.length : 0);
  });

  if (reducedMotion) return null;

  return (
    <group>
      {/* Ambient dust – tiny stars matching hive color */}
      <points geometry={ambientGeo} frustumCulled={false}>
        <pointsMaterial
          vertexColors
          transparent
          opacity={0.75}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
          size={isMob ? 0.032 : 0.028}
          map={glowTex || undefined}
        />
      </points>

      {/* Action sprites – colored by operator action, flying into hive */}
      <points geometry={actGeo} frustumCulled={false}>
        <pointsMaterial
          vertexColors
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          sizeAttenuation
          size={isMob ? 0.18 : 0.14}
          map={glowTex || undefined}
        />
      </points>
    </group>
  );
}
