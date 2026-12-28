import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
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

// 4. Fireworks Finale Night Environment + Glowing Golden "2027" + Side-Hug Terrace
interface FireworkBurst {
  center: THREE.Vector3;
  age: number;
  maxAge: number;
  velocities: Float32Array;
  color: THREE.Color;
}

const BURST_PARTICLES = 68;
const BURST_COUNT = 5;

export const FireworksFinale: React.FC<{
  active: boolean;
  yearText: string;
  onBurst?: () => void;
}> = ({ active, yearText, onBurst }) => {
  const meshRefs = useRef<(THREE.Points | null)[]>([]);
  const burstsRef = useRef<FireworkBurst[]>([]);
  const initializedRef = useRef(false);

  const geometries = useMemo(() => {
    return Array.from({ length: BURST_COUNT }, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BURST_PARTICLES * 3), 3));
      return g;
    });
  }, []);

  const resetBurst = (burst: FireworkBurst, idx: number, playAudio: boolean) => {
    const palette = ['#f5d98a', '#ffd470', '#f7b2c4', '#fff0c4', '#e6b84c'];
    burst.center.set(
      (Math.random() - 0.5) * 14,
      5.2 + Math.random() * 4.4,
      14 + Math.random() * 8
    );
    burst.age = idx * -0.55;
    burst.maxAge = 2.6 + Math.random() * 0.9;
    burst.color.set(palette[idx % palette.length]);

    for (let i = 0; i < BURST_PARTICLES; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.1 + Math.random() * 2.5;
      burst.velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      burst.velocities[i * 3 + 1] = Math.cos(phi) * speed;
      burst.velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed * 0.45;
    }
    if (playAudio && onBurst) onBurst();
  };

  if (!initializedRef.current) {
    initializedRef.current = true;
    burstsRef.current = Array.from({ length: BURST_COUNT }, (_, i) => {
      const b: FireworkBurst = {
        center: new THREE.Vector3(),
        age: -i * 0.65,
        maxAge: 2.8,
        velocities: new Float32Array(BURST_PARTICLES * 3),
        color: new THREE.Color('#f5d98a'),
      };
      resetBurst(b, i, false);
      b.age = i * 0.52;
      return b;
    });
  }

  useFrame((_, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);

    burstsRef.current.forEach((b, i) => {
      b.age += dt;
      if (b.age > b.maxAge) {
        resetBurst(b, i, true);
      }
      const pts = meshRefs.current[i];
      if (!pts) return;
      const posAttr = geometries[i].attributes.position as THREE.BufferAttribute;
      const mat = pts.material as THREE.PointsMaterial;
      mat.color.copy(b.color);

      if (b.age < 0) {
        mat.opacity = 0;
        return;
      }

      const life = b.age / b.maxAge;
      mat.opacity = Math.max(0, (1 - life) * (1 - life * 0.45));

      for (let p = 0; p < BURST_PARTICLES; p++) {
        const vx = b.velocities[p * 3];
        const vy = b.velocities[p * 3 + 1];
        const vz = b.velocities[p * 3 + 2];
        const drag = Math.pow(0.45, b.age);
        const x = b.center.x + vx * b.age * (0.55 + 0.45 * drag);
        const y = b.center.y + vy * b.age * (0.55 + 0.45 * drag) - 0.9 * b.age * b.age;
        const z = b.center.z + vz * b.age * drag;
        posAttr.setXYZ(p, x, y, z);
      }
      posAttr.needsUpdate = true;
    });
  });

  if (!active) return null;

  return (
    <group>
      {/* Reflective dark burgundy terrace floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2]} receiveShadow>
        <circleGeometry args={[18, 48]} />
        <meshStandardMaterial color="#1f060f" roughness={0.28} metalness={0.35} />
      </mesh>
      {/* Gold inlaid balcony railing ring far behind Mark & Milly */}
      <mesh position={[0, 0.01, 2.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.6, 1.72, 48]} />
        <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.85} />
      </mesh>
      {/* Low ornate terrace balustrade along viewing edge */}
      <mesh position={[0, 0.85, 6.2]}>
        <boxGeometry args={[14, 0.07, 0.14]} />
        <meshStandardMaterial color="#d4af37" roughness={0.3} metalness={0.86} />
      </mesh>
      {[-6, -4, -2, 0, 2, 4, 6].map((x) => (
        <mesh key={x} position={[x, 0.42, 6.2]}>
          <cylinderGeometry args={[0.06, 0.08, 0.84, 10]} />
          <meshStandardMaterial color="#3c0c1b" roughness={0.5} />
        </mesh>
      ))}

      {/* Giant illuminated golden "2027" monument placed cleanly above the couple & below top headline */}
      <group position={[0, 3.35, 15.5]} rotation={[0, Math.PI, 0]}>
        <Text
          fontSize={2.45}
          letterSpacing={0.14}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.04}
          outlineColor="#6e4f0e"
        >
          {yearText || '2027'}
          <meshStandardMaterial
            color="#fff0c0"
            emissive="#e0b241"
            emissiveIntensity={1.65}
            metalness={0.85}
            roughness={0.2}
            toneMapped={false}
          />
        </Text>
        <pointLight color="#ffd782" intensity={3.2} distance={18} decay={1.6} />
      </group>

      {/* Distant soft starfield */}
      <GoldenParticles count={180} spreadX={34} spreadY={18} spreadZ={20} centerZ={18} intensity={0.62} />

      {/* Golden Fireworks Bursts */}
      {geometries.map((geo, i) => (
        <points
          key={i}
          geometry={geo}
          ref={(el) => {
            meshRefs.current[i] = el;
          }}
        >
          <pointsMaterial
            color="#ffd878"
            size={0.22}
            transparent
            opacity={0.9}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      ))}
    </group>
  );
};
