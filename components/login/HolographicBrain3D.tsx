"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

export interface PointerCoords {
  x: number;
  y: number;
}

interface HolographicBrain3DProps {
  pointer: React.MutableRefObject<PointerCoords>;
  simplified?: boolean;
  reducedMotion?: boolean;
}

function buildParticleCloud(count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const cCyan = new THREE.Color("#00E5FF");
  const cBlue = new THREE.Color("#087BFF");
  const cPurple = new THREE.Color("#A855F7");

  for (let i = 0; i < count; i++) {
    const r = 2.1 + Math.random() * 4.8;
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 5.6;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r - 1.2;

    const pick = i % 3 === 0 ? cCyan : i % 3 === 1 ? cBlue : cPurple;
    colors[i * 3] = pick.r;
    colors[i * 3 + 1] = pick.g;
    colors[i * 3 + 2] = pick.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

interface OverlayRigProps {
  pointer: React.MutableRefObject<PointerCoords>;
  simplified: boolean;
  reducedMotion: boolean;
  isHiddenRef: React.MutableRefObject<boolean>;
}

function OrbitalOverlayRig({ pointer, simplified, reducedMotion, isHiddenRef }: OverlayRigProps) {
  const groupRef = useRef<THREE.Group>(null);
  const sparksRef = useRef<THREE.InstancedMesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const particleGeo = useMemo(() => buildParticleCloud(simplified ? 70 : 180), [simplified]);

  // Sinapses orbitando o cérebro via InstancedMesh
  const sparkCount = simplified ? 14 : 28;
  const sparkData = useMemo(() => {
    return Array.from({ length: sparkCount }, (_, i) => ({
      radius: 1.55 + (i % 5) * 0.24,
      speed: 0.075,
      offset: (i / sparkCount) * Math.PI * 2,
      yAmp: 0.14 + (i % 4) * 0.12,
      tilt: ((i % 3) - 1) * 0.35,
      color: i % 3 === 0 ? new THREE.Color("#00E5FF") : i % 3 === 1 ? new THREE.Color("#38BDF8") : new THREE.Color("#C084FC"),
    }));
  }, [sparkCount]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const mesh = sparksRef.current;
    if (!mesh) return;
    sparkData.forEach((s, i) => mesh.setColorAt(i, s.color));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [sparkData]);

  useEffect(() => {
    return () => {
      particleGeo.dispose();
    };
  }, [particleGeo]);

  useFrame((state) => {
    if (isHiddenRef.current || reducedMotion) return;
    const t = state.clock.elapsedTime;

    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        pointer.current.x * 0.18,
        0.04
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        pointer.current.y * 0.12,
        0.04
      );
    }

    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.015 + pointer.current.x * 0.15;
      particlesRef.current.rotation.x = pointer.current.y * 0.08;
    }

    if (sparksRef.current) {
      sparkData.forEach((s, i) => {
        const a = t * s.speed + s.offset;
        dummy.position.set(
          Math.cos(a) * s.radius,
          Math.sin(a) * s.yAmp + s.tilt * 0.6,
          Math.sin(a) * s.radius * 0.65
        );
        const pulse = 0.8 + Math.sin(t * 0.9 + i) * 0.2;
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        sparksRef.current?.setMatrixAt(i, dummy.matrix);
      });
      sparksRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0.05, 0]}>
      {/* Sinapses luminosas orbitando */}
      <instancedMesh ref={sparksRef} args={[undefined, undefined, sparkCount]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshBasicMaterial transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
      </instancedMesh>

      {/* Nuvem de partículas reagindo ao mouse */}
      <points ref={particlesRef} geometry={particleGeo}>
        <pointsMaterial
          size={simplified ? 0.042 : 0.052}
          vertexColors
          transparent
          opacity={0.78}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}

export function HolographicBrain3D({
  pointer,
  simplified = false,
  reducedMotion = false,
}: HolographicBrain3DProps) {
  const [webglFailed, setWebglFailed] = useState(false);
  const isHiddenRef = useRef(false);

  useEffect(() => {
    const onVis = () => {
      isHiddenRef.current = document.hidden;
    };
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  if (webglFailed) return null;

  return (
    <div className="pointer-events-none absolute inset-0">
      <Canvas
        camera={{ position: [0, 0.2, 8.2], fov: 44 }}
        dpr={[1, simplified ? 1.2 : 1.6]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", () => setWebglFailed(true));
        }}
      >
        <OrbitalOverlayRig
          pointer={pointer}
          simplified={simplified}
          reducedMotion={reducedMotion}
          isHiddenRef={isHiddenRef}
        />
      </Canvas>
    </div>
  );
}
