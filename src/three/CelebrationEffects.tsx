import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// 1. Subtle golden floating dust motes (used throughout the gallery & finale)
export const GoldenParticles: React.FC<{
  count?: number;
  spreadX?: number;
  spreadY?: number;
  spreadZ?: number;
  centerZ?: number;
  intensity?: number;
}> = ({
  count = 140,
  spreadX = 8,
  spreadY = 5.2,
  spreadZ = 22,
  centerZ = 10,
  intensity = 0.72,
}) => {
  const pointsRef = useRef<THREE.Points>(null);

  const [positions, speeds] = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * spreadX;
      pos[i * 3 + 1] = Math.random() * spreadY;
      pos[i * 3 + 2] = centerZ + (Math.random() - 0.5) * spreadZ;
      spd[i] = 0.14 + Math.random() * 0.28;
    }
    return [pos, spd];
  }, [count, spreadX, spreadY, spreadZ, centerZ]);

  useFrame((_, delta) => {
    const geo = pointsRef.current?.geometry;
    if (!geo) return;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < count; i++) {
      let y = attr.getY(i) + speeds[i] * dt;
      if (y > spreadY) y = 0.1;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#f5d98a"
        size={0.075}
        transparent
        opacity={intensity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};

// 2. Soft falling rose petals during the Bouquet scene
export const FallingPetals: React.FC<{ active: boolean; centerZ?: number }> = ({
  active,
  centerZ = 1.9,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const petals = useMemo(() => {
    return Array.from({ length: 42 }, (_, i) => ({
      x: (Math.random() - 0.5) * 4.5,
      y: 0.8 + Math.random() * 4.8,
      z: centerZ + (Math.random() - 0.5) * 3.8,
      speed: 0.32 + Math.random() * 0.35,
      sway: 0.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      color: i % 3 === 0 ? '#a8294f' : i % 3 === 1 ? '#e8a2b4' : '#f7e4d0',
    }));
  }, [centerZ]);

  useFrame((state, delta) => {
    if (!active || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    groupRef.current.children.forEach((child, idx) => {
      const p = petals[idx];
      child.position.y -= p.speed * dt;
      child.position.x = p.x + Math.sin(t * p.sway + p.phase) * 0.38;
      child.rotation.x += dt * 1.2;
      child.rotation.y += dt * 0.8;
      if (child.position.y < 0.02) {
        child.position.y = 5.2;
      }
    });
  });

  if (!active) return null;

  return (
    <group ref={groupRef}>
      {petals.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y, p.z]}>
          <planeGeometry args={[0.09, 0.065]} />
          <meshStandardMaterial
            color={p.color}
            roughness={0.75}
            side={THREE.DoubleSide}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}
    </group>
  );
};

// 3. Floating 3D Hearts released when Milly taps YES!
export const FloatingHearts3D: React.FC<{ active: boolean; centerZ: number }> = ({
  active,
  centerZ,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const heartGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.14);
    s.bezierCurveTo(0.18, -0.02, 0.24, 0.14, 0.11, 0.2);
    s.bezierCurveTo(0.03, 0.24, 0, 0.15, 0, 0.12);
    s.bezierCurveTo(0, 0.15, -0.03, 0.24, -0.11, 0.2);
    s.bezierCurveTo(-0.24, 0.14, -0.18, -0.02, 0, -0.14);
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    });
  }, []);

  const hearts = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        x: (Math.random() - 0.5) * 5.2,
        y: 0.4 + Math.random() * 1.4,
        z: centerZ + (Math.random() - 0.5) * 3.2,
        speed: 0.8 + Math.random() * 1.2,
        scale: 0.45 + Math.random() * 0.72,
        phase: Math.random() * Math.PI * 2,
        color: i % 3 === 0 ? '#d9849b' : i % 3 === 1 ? '#d4af37' : '#bf2c54',
      })),
    [centerZ]
  );

  useFrame((state, delta) => {
    if (!active || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    groupRef.current.children.forEach((child, idx) => {
      const h = hearts[idx];
      child.position.y += h.speed * dt;
      child.position.x = h.x + Math.sin(t * 1.8 + h.phase) * 0.26;
      child.rotation.y = Math.sin(t * 1.4 + h.phase) * 0.8;
      if (child.position.y > 5.4) {
        child.position.y = 0.2;
      }
    });
  });

  if (!active) return null;

  return (
    <group ref={groupRef}>
      {hearts.map((h, i) => (
        <mesh key={i} geometry={heartGeo} position={[h.x, h.y, h.z]} scale={h.scale}>
          <meshStandardMaterial
            color={h.color}
            emissive={h.color}
            emissiveIntensity={0.48}
            roughness={0.28}
            metalness={0.45}
          />
        </mesh>
      ))}
    </group>
  );
};
