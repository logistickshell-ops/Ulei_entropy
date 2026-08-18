"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { TickPacket } from "@/hooks/useHiveStream";

function isMobileUA() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function isLowEnd() {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as unknown as { deviceMemory?: number };
  const mem = nav.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  return (mem !== undefined && mem <= 2) || (cores !== undefined && cores <= 2);
}

// ===== Кристалл: полупрозрачные грани + видимые рёбра =====

const CRYSTAL_VERT = `
precision mediump float;
uniform float uTime;
uniform float uPulse;
uniform float uState;

varying vec3 vWorldPos;
varying vec3 vNormalW;
varying float vFresnel;

void main(){
  vec3 pos = position;

  float pulse = 1.0 + uPulse * sin(uTime * 1.8);
  pos *= pulse;

  float isFever = step(1.5, uState) * step(uState, 2.5);
  float gl = step(0.96, sin(pos.y * 18.0 + floor(uTime * 8.0) * 0.5)) * isFever * 0.12;
  pos += normal * gl;

  float isNecro = step(2.5, uState) * step(uState, 3.5);
  pos *= 1.0 - isNecro * 0.15;

  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);

  vec3 V = normalize(cameraPosition - wp.xyz);
  vFresnel = pow(1.0 - abs(dot(vNormalW, V)), 2.0);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CRYSTAL_FRAG = `
precision mediump float;
uniform float uTime;
uniform float uState;
uniform float uEntropy;
uniform vec3 uColor;

varying vec3 vWorldPos;
varying vec3 vNormalW;
varying float vFresnel;

void main(){
  vec3 base = uColor;
  float fresnel = vFresnel;

  vec3 col = base * (0.55 + fresnel * 0.9);

  vec3 L = normalize(vec3(sin(uTime*0.5), 0.7, cos(uTime*0.6)));
  float spec = pow(max(dot(vNormalW, L), 0.0), 18.0);
  col += base * spec * 0.8;

  vec3 L2 = normalize(vec3(-0.3, -0.6, 0.4));
  float spec2 = pow(max(dot(vNormalW, L2), 0.0), 12.0);
  col += base * spec2 * 0.35;

  float isFever = step(1.5, uState) * step(uState, 2.5);
  float isNecro = step(2.5, uState) * step(uState, 3.5);
  float isSing  = step(3.5, uState) * step(uState, 4.5);

  float fBand = step(0.5, fract(vWorldPos.y*12.0 + floor(uTime*9.0)*0.3));
  col = mix(col, vec3(1.0, 0.1, 0.2)*0.9, fBand*0.55*isFever);

  col = mix(col, vec3(0.08), 0.8*isNecro);
  col = mix(col, vec3(1.0), (0.65 + 0.35*sin(uTime*5.0))*isSing);

  float alpha = 0.45 + fresnel * 0.45;
  alpha *= (1.0 - isNecro*0.4);

  gl_FragColor = vec4(col, alpha);
}
`;

const GLOW_VERT = `
precision mediump float;
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GLOW_FRAG = `
precision mediump float;
uniform float uTime;
uniform float uEntropy;
uniform vec3 uColor;

varying vec3 vNormalW;
varying vec3 vWorldPos;

void main(){
  vec3 V = normalize(cameraPosition - vWorldPos);
  float rim = pow(1.0 - abs(dot(vNormalW, V)), 2.8);
  float pulse = 0.8 + 0.2 * sin(uTime * 0.8);
  float alpha = rim * (0.18 + uEntropy * 0.25) * pulse;
  vec3 col = uColor * (0.5 + rim * 1.2);
  gl_FragColor = vec4(col, alpha);
}
`;

export function HiveCrystal({
  packet,
  reducedMotion = false,
}: {
  packet: TickPacket | null;
  reducedMotion?: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const auraGroupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const packetRef = useRef(packet);
  packetRef.current = packet;

  const mobile = isMobileUA();
  const lowEnd = isLowEnd();

  // Detail adaptive: mobile/low-end uses detail 0 (20 -> 80? actually 20)
  const crystalGeo = useMemo(() => {
    const detail = mobile ? 0 : 1;
    return new THREE.IcosahedronGeometry(1.0, detail);
  }, [mobile]);

  const crystalMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CRYSTAL_VERT,
        fragmentShader: CRYSTAL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uState: { value: 0 },
          uEntropy: { value: 0.3 },
          uPulse: { value: 0.02 },
          uColor: { value: new THREE.Color(0.12, 0.6, 1.0) },
        },
      }),
    [],
  );

  const wireGeo = useMemo(() => {
    if (lowEnd) return null;
    const detail = mobile ? 0 : 1;
    const g = new THREE.IcosahedronGeometry(1.01, detail);
    return new THREE.EdgesGeometry(g);
  }, [mobile, lowEnd]);

  // Aura: fewer segments on mobile/low-end
  const auraGeo = useMemo(() => {
    if (mobile) return new THREE.SphereGeometry(1, 20, 14);
    if (lowEnd) return new THREE.SphereGeometry(1, 16, 12);
    return new THREE.SphereGeometry(1, 32, 24);
  }, [mobile, lowEnd]);

  const auraMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLOW_VERT,
        fragmentShader: GLOW_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.BackSide,
        uniforms: {
          uTime: { value: 0 },
          uEntropy: { value: 0.3 },
          uColor: { value: new THREE.Color(0.12, 0.6, 1.0) },
        },
      }),
    [],
  );

  const wireColor = useRef(new THREE.Color(0.12, 0.6, 1.0));

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const p = packetRef.current;
    const state = p?.state ?? 0;
    const entropy = p?.entropy ?? 0.3;
    const col = p?.color ?? [0.12, 0.6, 1.0];
    const pulseAmp = p?.pulseAmplitude ?? 0.02;

    const time = reducedMotion ? 0 : t;

    crystalMat.uniforms.uTime.value = time;
    crystalMat.uniforms.uState.value = state;
    crystalMat.uniforms.uEntropy.value = entropy;
    crystalMat.uniforms.uPulse.value = pulseAmp * 3;
    crystalMat.uniforms.uColor.value.setRGB(col[0], col[1], col[2]);

    wireColor.current.setRGB(
      Math.min(1, col[0] * 1.4 + 0.15),
      Math.min(1, col[1] * 1.4 + 0.15),
      Math.min(1, col[2] * 1.4 + 0.15),
    );

    auraMat.uniforms.uTime.value = time;
    auraMat.uniforms.uEntropy.value = entropy;
    auraMat.uniforms.uColor.value.setRGB(col[0], col[1], col[2]);

    if (!reducedMotion && groupRef.current) {
      groupRef.current.rotation.y = t * 0.08;
      groupRef.current.rotation.x = Math.sin(t * 0.06) * 0.1;
      const sc = 1 + Math.sin(t * 1.8) * pulseAmp * 0.4;
      groupRef.current.scale.setScalar(sc);
    }

    if (!reducedMotion && auraGroupRef.current) {
      const s = 1.55 + entropy * 0.2 + Math.sin(t * 0.9) * 0.04;
      auraGroupRef.current.scale.setScalar(s);
    }

    if (!reducedMotion && ringRef.current) {
      ringRef.current.rotation.z = t * 0.12;
      const m = ringRef.current.material as THREE.MeshBasicMaterial;
      m.color.setRGB(
        Math.min(1, col[0] + 0.3),
        Math.min(1, col[1] + 0.3),
        Math.min(1, col[2] + 0.3),
      );
      m.opacity = 0.15 + entropy * 0.25;
    }
  });

  return (
    <group>
      <group ref={auraGroupRef}>
        <mesh geometry={auraGeo} material={auraMat} />
      </group>

      <mesh ref={ringRef} rotation={[Math.PI / 2.2, 0.15, 0]}>
        <torusGeometry args={[1.75, 0.006, 6, mobile ? 48 : 100]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.25}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <group ref={groupRef}>
        <mesh geometry={crystalGeo} material={crystalMat} />
        {wireGeo && (
          <lineSegments geometry={wireGeo}>
            <lineBasicMaterial
              color={wireColor.current}
              transparent
              opacity={mobile ? 0.25 : 0.35}
              blending={THREE.AdditiveBlending}
            />
          </lineSegments>
        )}
      </group>
    </group>
  );
}
