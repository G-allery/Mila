import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ConversationRoomSceneProps {
  active: boolean;
  onOpenArchive: () => void;
}

// Style C: Vintage Archive + Floating Translucent Message Panels
// Warm antique wood cabinets, burgundy walls, gold trim, central ornate archive table.
export const ConversationRoomScene: React.FC<ConversationRoomSceneProps> = ({
  active,
  onOpenArchive,
}) => {
  const panelsRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const particlesGeo = useMemo(() => {
    const count = 80;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 1] = 0.8 + Math.random() * 4.5;
      pos[i * 3 + 2] = -3 + Math.random() * 10;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = clock.elapsedTime;
    if (panelsRef.current) {
      panelsRef.current.children.forEach((child, i) => {
        child.position.y = 2.15 + Math.sin(t * 0.9 + i * 1.4) * 0.12;
      });
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.03;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Marble floor & warm wooden parquet inlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.5]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#f0e3cc" roughness={0.28} metalness={0.1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 2.5]}>
        <circleGeometry args={[3.4, 48]} />
        <meshStandardMaterial color="#421220" roughness={0.82} />
      </mesh>

      {/* Burgundy room shell */}
      <mesh position={[0, 3.2, 7.6]}>
        <boxGeometry args={[14, 6.4, 0.35]} />
        <meshStandardMaterial color="#2b0813" roughness={0.82} />
      </mesh>
      <mesh position={[-6.8, 3.2, 1.5]}>
        <boxGeometry args={[0.35, 6.4, 14]} />
        <meshStandardMaterial color="#260710" roughness={0.82} />
      </mesh>
      <mesh position={[6.8, 3.2, 1.5]}>
        <boxGeometry args={[0.35, 6.4, 14]} />
        <meshStandardMaterial color="#260710" roughness={0.82} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 6.4, 1.5]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#1b050c" roughness={0.92} />
      </mesh>

      {/* Antique wooden display cabinets along walls */}
      {[-6.25, 6.25].map((x) =>
        [-0.2, 2.8, 5.6].map((z) => (
          <group key={`cab-${x}-${z}`} position={[x, 1.85, z]}>
            <mesh>
              <boxGeometry args={[0.68, 3.7, 2.1]} />
              <meshStandardMaterial color="#3c2214" roughness={0.62} />
            </mesh>
            <mesh position={[x < 0 ? 0.36 : -0.36, 0.2, 0]}>
              <boxGeometry args={[0.04, 2.6, 1.7]} />
              <meshStandardMaterial
                color="#4d2b18"
                emissive="#c9963a"
                emissiveIntensity={0.08}
                roughness={0.35}
                metalness={0.35}
              />
            </mesh>
          </group>
        ))
      )}

      {/* Central Interactive Archive Table */}
      <group
        position={[0, 0, 3.2]}
        onClick={(e) => {
          e.stopPropagation();
          onOpenArchive();
        }}
      >
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.45, 0.65, 0.9, 18]} />
          <meshStandardMaterial color="#3a1e11" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[1.65, 1.65, 0.14, 32]} />
          <meshStandardMaterial color="#4b2716" roughness={0.42} />
        </mesh>
        <mesh position={[0, 1.03, 0]}>
          <torusGeometry args={[1.62, 0.045, 8, 48]} />
          <meshStandardMaterial color="#d4af37" roughness={0.24} metalness={0.9} />
        </mesh>
        {/* Glowing archive folio book in center */}
        <mesh position={[0, 1.12, 0]} rotation={[-0.12, 0, 0]}>
          <boxGeometry args={[0.92, 0.08, 0.66]} />
          <meshStandardMaterial
            color="#f5e6c8"
            emissive="#ffcf78"
            emissiveIntensity={0.45}
            roughness={0.5}
          />
        </mesh>
      </group>

      {/* Floating translucent vintage-gold message panels around table */}
      <group ref={panelsRef}>
        {[
          { x: -2.2, z: 4.5, ry: 0.48 },
          { x: 0.0, z: 5.5, ry: 0 },
          { x: 2.2, z: 4.5, ry: -0.48 },
        ].map((p, idx) => (
          <mesh
            key={`panel-${idx}`}
            position={[p.x, 2.2, p.z]}
            rotation={[0, p.ry, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onOpenArchive();
            }}
          >
            <planeGeometry args={[1.55, 0.92]} />
            <meshStandardMaterial
              color="#fff4db"
              emissive="#d4af37"
              emissiveIntensity={0.28}
              transparent
              opacity={0.32}
              side={THREE.DoubleSide}
              roughness={0.3}
            />
          </mesh>
        ))}
      </group>

      <points ref={particlesRef} geometry={particlesGeo}>
        <pointsMaterial
          color="#f7df9d"
          size={0.07}
          transparent
          opacity={0.62}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <pointLight position={[0, 4.4, 3.2]} color="#ffe0a6" intensity={3.2} distance={18} decay={1.5} />
    </group>
  );
};
