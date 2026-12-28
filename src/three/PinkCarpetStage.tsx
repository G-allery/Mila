import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ROOM_DEPTH, ROOM_HEIGHT, ROOM_WIDTH } from './GalleryEnvironment';

interface PinkCarpetStageProps {
  roomStartZ: number;
  carpetStartZ: number;
  carpetLength: number;
  stageScreenZ: number;
  visible: boolean;
}

const CandleItem: React.FC<{ position: [number, number, number]; phase: number }> = ({
  position,
  phase,
}) => {
  const flameRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime + phase;
    const flicker = 0.88 + Math.sin(t * 9.5) * 0.09 + Math.sin(t * 17.3) * 0.05;
    if (flameRef.current) {
      flameRef.current.scale.set(0.92 + flicker * 0.08, flicker, 0.92 + flicker * 0.08);
    }
    if (lightRef.current) {
      lightRef.current.intensity = 0.52 * flicker;
    }
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.085, 0.072, 0.03, 12]} />
        <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.048, 0.052, 0.21, 12]} />
        <meshStandardMaterial
          color="#fbf3e2"
          roughness={0.62}
          emissive="#ffca72"
          emissiveIntensity={0.14}
        />
      </mesh>
      <mesh ref={flameRef} position={[0, 0.275, 0]}>
        <coneGeometry args={[0.022, 0.075, 8]} />
        <meshStandardMaterial
          color="#fff4c4"
          emissive="#ffaa38"
          emissiveIntensity={2.2}
          toneMapped={false}
        />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0.34, 0]} color="#ffb964" intensity={0.52} distance={2.8} decay={2} />
    </group>
  );
};

// Signature Vintage Edison Hanging Light Bulb illuminating the intimate Message Room
const HangingLightBulb: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const pivotRef = useRef<THREE.Group>(null);
  const bulbLightRef = useRef<THREE.PointLight>(null);
  const filamentRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // Gentle warm pendulum sway & subtle breathing incandescent pulse
    if (pivotRef.current) {
      pivotRef.current.rotation.z = Math.sin(t * 0.85) * 0.035;
      pivotRef.current.rotation.x = Math.cos(t * 0.65) * 0.02;
    }
    const warmth = 0.94 + Math.sin(t * 4.2) * 0.04 + Math.sin(t * 11.7) * 0.02;
    if (bulbLightRef.current) {
      bulbLightRef.current.intensity = 6.2 * warmth;
    }
    if (filamentRef.current) {
      filamentRef.current.emissiveIntensity = 2.8 * warmth;
    }
  });

  const cordLen = 1.65;

  return (
    <group position={position}>
      {/* Ceiling brass canopy rose */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.08, 20]} />
        <meshStandardMaterial color="#b89127" roughness={0.3} metalness={0.88} />
      </mesh>

      {/* Swaying cord + vintage Edison bulb assembly */}
      <group ref={pivotRef}>
        {/* Braided dark brass hanging cord */}
        <mesh position={[0, -cordLen / 2 - 0.06, 0]}>
          <cylinderGeometry args={[0.014, 0.014, cordLen, 10]} />
          <meshStandardMaterial color="#2b1e16" roughness={0.75} metalness={0.25} />
        </mesh>

        {/* Vintage antique brass screw socket collar */}
        <mesh position={[0, -cordLen - 0.13, 0]}>
          <cylinderGeometry args={[0.055, 0.072, 0.16, 18]} />
          <meshStandardMaterial color="#cfa83c" roughness={0.24} metalness={0.92} />
        </mesh>
        <mesh position={[0, -cordLen - 0.22, 0]}>
          <cylinderGeometry args={[0.064, 0.064, 0.05, 16]} />
          <meshStandardMaterial color="#9e7a1f" roughness={0.32} metalness={0.88} />
        </mesh>

        {/* Glowing warm glass pear bulb */}
        <mesh position={[0, -cordLen - 0.38, 0]}>
          <sphereGeometry args={[0.155, 22, 18]} />
          <meshStandardMaterial
            color="#fff2cf"
            emissive="#ffbc52"
            emissiveIntensity={1.15}
            transparent
            opacity={0.78}
            roughness={0.12}
            metalness={0.05}
            toneMapped={false}
          />
        </mesh>
        {/* Neck taper */}
        <mesh position={[0, -cordLen - 0.26, 0]}>
          <cylinderGeometry args={[0.065, 0.115, 0.11, 16]} />
          <meshStandardMaterial
            color="#fff0c6"
            emissive="#ffbc52"
            emissiveIntensity={0.85}
            transparent
            opacity={0.72}
            roughness={0.15}
          />
        </mesh>

        {/* Inner incandescent glowing filament coil */}
        <mesh position={[0, -cordLen - 0.38, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.048, 0.011, 8, 18]} />
          <meshStandardMaterial
            ref={filamentRef}
            color="#fff8d6"
            emissive="#ffab2e"
            emissiveIntensity={2.8}
            toneMapped={false}
          />
        </mesh>

        {/* Soft outer golden volumetric-style glow halo */}
        <mesh position={[0, -cordLen - 0.38, 0]}>
          <sphereGeometry args={[0.38, 16, 14]} />
          <meshBasicMaterial
            color="#ffd17a"
            transparent
            opacity={0.14}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>

        {/* Main intimate warm room illumination from the bulb */}
        <pointLight
          ref={bulbLightRef}
          position={[0, -cordLen - 0.42, 0]}
          color="#ffcf82"
          intensity={6.2}
          distance={15}
          decay={1.65}
        />
      </group>
    </group>
  );
};

// Dedicated enclosed Message Room lit by the hanging vintage Edison light bulb
export const PinkCarpetStage: React.FC<PinkCarpetStageProps> = ({
  roomStartZ,
  carpetStartZ,
  carpetLength,
  stageScreenZ,
  visible,
}) => {
  const candles = useMemo(() => {
    const items: { pos: [number, number, number]; phase: number }[] = [];
    const count = 6;
    for (let i = 0; i < count; i++) {
      const z = carpetStartZ + 0.65 + (i / (count - 1)) * (carpetLength - 1.1);
      items.push({ pos: [-1.42, 0, z], phase: i * 1.13 });
      items.push({ pos: [1.42, 0, z], phase: i * 1.79 + 0.5 });
    }
    return items;
  }, [carpetStartZ, carpetLength]);

  if (!visible) return null;

  const roomCenterZ = roomStartZ + ROOM_DEPTH / 2;
  const carpetMidZ = carpetStartZ + carpetLength / 2;

  return (
    <group>
      {/* Enclosed Message Room Architecture */}
      {/* Warm cream-stone room floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, roomCenterZ]} receiveShadow>
        <planeGeometry args={[ROOM_WIDTH + 0.4, ROOM_DEPTH + 0.4]} />
        <meshStandardMaterial color="#e6d6bc" roughness={0.34} metalness={0.08} />
      </mesh>
      {/* Cozy deep burgundy velvet side walls */}
      <mesh position={[-ROOM_WIDTH / 2, ROOM_HEIGHT / 2, roomCenterZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial color="#380b19" roughness={0.82} />
      </mesh>
      <mesh position={[ROOM_WIDTH / 2, ROOM_HEIGHT / 2, roomCenterZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_DEPTH, ROOM_HEIGHT]} />
        <meshStandardMaterial color="#380b19" roughness={0.82} />
      </mesh>
      {/* Far wall behind the gilded message screen */}
      <mesh position={[0, ROOM_HEIGHT / 2, roomStartZ + ROOM_DEPTH]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[ROOM_WIDTH + 0.4, ROOM_HEIGHT]} />
        <meshStandardMaterial color="#2a0712" roughness={0.85} />
      </mesh>
      {/* Room ceiling */}
      <mesh position={[0, ROOM_HEIGHT, roomCenterZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM_WIDTH + 0.4, ROOM_DEPTH + 0.4]} />
        <meshStandardMaterial color="#1f050d" roughness={0.92} />
      </mesh>

      {/* Gold room baseboard trim */}
      <mesh position={[-ROOM_WIDTH / 2 + 0.04, 0.14, roomCenterZ]}>
        <boxGeometry args={[0.08, 0.28, ROOM_DEPTH]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[ROOM_WIDTH / 2 - 0.04, 0.14, roomCenterZ]}>
        <boxGeometry args={[0.08, 0.28, ROOM_DEPTH]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>

      {/* Decorative brass corner sconces inside the Message Room */}
      {[
        [-ROOM_WIDTH / 2 + 0.18, 2.35, roomCenterZ - 1.5],
        [ROOM_WIDTH / 2 - 0.18, 2.35, roomCenterZ - 1.5],
        [-ROOM_WIDTH / 2 + 0.18, 2.35, roomCenterZ + 2.2],
        [ROOM_WIDTH / 2 - 0.18, 2.35, roomCenterZ + 2.2],
      ].map((p, i) => (
        <group key={i} position={p as [number, number, number]}>
          <mesh>
            <cylinderGeometry args={[0.06, 0.04, 0.22, 12]} />
            <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0.16, 0]}>
            <sphereGeometry args={[0.075, 10, 8]} />
            <meshStandardMaterial
              color="#fff4d6"
              emissive="#ffc970"
              emissiveIntensity={1.6}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* SIGNATURE HANGING VINTAGE LIGHT BULB centered in the Message Room */}
      <HangingLightBulb position={[0, ROOM_HEIGHT, roomCenterZ - 0.3]} />

      {/* Velvet soft-pink runner carpet */}
      <mesh position={[0, 0.012, carpetMidZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.35, carpetLength]} />
        <meshStandardMaterial color="#d4728e" roughness={0.92} metalness={0.02} />
      </mesh>
      <mesh position={[-1.12, 0.015, carpetMidZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.09, carpetLength]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[1.12, 0.015, carpetMidZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.09, carpetLength]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>

      {/* Flickering candle lines along both sides */}
      {candles.map((c, idx) => (
        <CandleItem key={idx} position={c.pos} phase={c.phase} />
      ))}

      {/* Grand elegant gilded screen backdrop at the far end of the Message Room */}
      <group position={[0, 2.32, stageScreenZ]}>
        <mesh castShadow>
          <boxGeometry args={[5.9, 3.65, 0.16]} />
          <meshStandardMaterial color="#cfa83c" roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0, -0.09]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[5.5, 3.25]} />
          <meshStandardMaterial
            color="#2b0814"
            emissive="#5a152b"
            emissiveIntensity={0.42}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 1.56, -0.1]}>
          <boxGeometry args={[5.2, 0.04, 0.02]} />
          <meshStandardMaterial color="#f2dea0" roughness={0.25} metalness={0.9} />
        </mesh>
        <mesh position={[0, -1.56, -0.1]}>
          <boxGeometry args={[5.2, 0.04, 0.02]} />
          <meshStandardMaterial color="#f2dea0" roughness={0.25} metalness={0.9} />
        </mesh>
        <mesh position={[-3.35, -1.45, -0.2]}>
          <cylinderGeometry args={[0.24, 0.28, 1.8, 16]} />
          <meshStandardMaterial color="#f3e8d4" roughness={0.5} />
        </mesh>
        <mesh position={[3.35, -1.45, -0.2]}>
          <cylinderGeometry args={[0.24, 0.28, 1.8, 16]} />
          <meshStandardMaterial color="#f3e8d4" roughness={0.5} />
        </mesh>
        <pointLight position={[0, 0.3, -1.5]} color="#ffc8a2" intensity={2.2} distance={9} decay={2} />
      </group>
    </group>
  );
};
