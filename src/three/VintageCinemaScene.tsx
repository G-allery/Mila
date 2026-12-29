import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface CinemaSceneProps {
  active: boolean;
  aspectRatio: number;
  onLightsFactorRef: React.MutableRefObject<number>;
  fadeMeshMatRef: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  doorsClosed: boolean;
  moviePlaying: boolean;
}

// Lightweight, Lag-Free Grand Vintage Cinema 3D Room:
// Velvet seating, gold screen frame, curtains, rear projector beam & dust particles.
// Video itself renders on a hardware-accelerated HTML5 <video> overlay so it NEVER lags or freezes!
export const VintageCinemaScene: React.FC<CinemaSceneProps> = ({
  active,
  aspectRatio,
  onLightsFactorRef,
  fadeMeshMatRef,
  doorsClosed,
  moviePlaying,
}) => {
  const dustRef = useRef<THREE.Points>(null);
  const keyLightRef = useRef<THREE.PointLight>(null);

  const dustGeo = useMemo(() => {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const z = -6 + Math.random() * 14;
      const spread = THREE.MathUtils.lerp(0.5, 4.0, (z + 6) / 14);
      pos[i * 3] = (Math.random() - 0.5) * spread * 2;
      pos[i * 3 + 1] = 2.6 + (Math.random() - 0.5) * spread * 0.85;
      pos[i * 3 + 2] = z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    if (!active) return;
    if (dustRef.current && moviePlaying) {
      dustRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.12) * 0.03;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = Math.max(0.18, onLightsFactorRef.current * 4.2);
    }
  });

  if (!active) return null;

  const clampedAspect = THREE.MathUtils.clamp(aspectRatio || 1.778, 1.0, 2.39);
  const screenW = 9.4;
  const screenH = screenW / clampedAspect;

  const seatRows = [-2.2, 0.2, 2.6];
  const seatXs = [-3.2, -1.9, -0.58, 0.58, 1.9, 3.2];

  return (
    <group>
      {/* Hall shell */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2.0]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#1f0710" roughness={0.92} />
      </mesh>
      <mesh position={[0, 4.6, 10.6]}>
        <boxGeometry args={[18, 9.2, 0.4]} />
        <meshStandardMaterial color="#19050c" roughness={0.9} />
      </mesh>
      <mesh position={[-8.8, 4.6, 2.0]}>
        <boxGeometry args={[0.4, 9.2, 22]} />
        <meshStandardMaterial color="#2b0915" roughness={0.86} />
      </mesh>
      <mesh position={[8.8, 4.6, 2.0]}>
        <boxGeometry args={[0.4, 9.2, 22]} />
        <meshStandardMaterial color="#2b0915" roughness={0.86} />
      </mesh>
      <mesh position={[0, 4.6, -8.2]}>
        <boxGeometry args={[18, 9.2, 0.4]} />
        <meshStandardMaterial color="#220711" roughness={0.88} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 9.2, 2.0]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#140409" roughness={0.95} />
      </mesh>

      {/* Entrance doors */}
      <mesh position={[doorsClosed ? -0.9 : -2.1, 2.0, -7.85]}>
        <boxGeometry args={[1.8, 4.0, 0.18]} />
        <meshStandardMaterial color="#3c0c1b" roughness={0.55} />
      </mesh>
      <mesh position={[doorsClosed ? 0.9 : 2.1, 2.0, -7.85]}>
        <boxGeometry args={[1.8, 4.0, 0.18]} />
        <meshStandardMaterial color="#3c0c1b" roughness={0.55} />
      </mesh>

      {/* Grand screen frame & velvet curtains */}
      <mesh position={[0, 0.42, 9.6]}>
        <boxGeometry args={[12.5, 0.84, 2.0]} />
        <meshStandardMaterial color="#340a18" roughness={0.78} />
      </mesh>
      <mesh position={[0, 4.1, 10.22]}>
        <boxGeometry args={[screenW + 0.7, screenH + 0.7, 0.22]} />
        <meshStandardMaterial color="#c9a230" roughness={0.25} metalness={0.88} />
      </mesh>
      <mesh position={[-(screenW / 2 + 1.45), 4.2, 9.85]}>
        <boxGeometry args={[2.2, 7.6, 0.65]} />
        <meshStandardMaterial color="#4a091d" roughness={0.9} />
      </mesh>
      <mesh position={[screenW / 2 + 1.45, 4.2, 9.85]}>
        <boxGeometry args={[2.2, 7.6, 0.65]} />
        <meshStandardMaterial color="#4a091d" roughness={0.9} />
      </mesh>
      {/* Screen backing plane */}
      <mesh position={[0, 4.1, 10.08]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[screenW, screenH]} />
        <meshBasicMaterial color={moviePlaying ? '#18100d' : '#080305'} />
      </mesh>
      {/* Zero-setState fade-to-black overlay plane */}
      <mesh position={[0, 4.1, 10.05]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[screenW + 0.1, screenH + 0.1]} />
        <meshBasicMaterial
          ref={fadeMeshMatRef}
          color="#000000"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </mesh>

      {/* Burgundy velvet cinema seating rows */}
      {seatRows.map((z, rIdx) => (
        <group key={`row-${z}`}>
          {seatXs.map((x, cIdx) => {
            const isReserved = rIdx === 1 && (cIdx === 2 || cIdx === 3);
            return (
              <group key={`seat-${rIdx}-${cIdx}`} position={[x, 0, z]}>
                <mesh position={[0, 0.44, 0]}>
                  <boxGeometry args={[0.72, 0.14, 0.68]} />
                  <meshStandardMaterial color={isReserved ? '#6d122f' : '#4a0c1f'} roughness={0.82} />
                </mesh>
                <mesh position={[0, 0.88, -0.3]}>
                  <boxGeometry args={[0.72, 0.86, 0.14]} />
                  <meshStandardMaterial color={isReserved ? '#751534' : '#4a0c1f'} roughness={0.84} />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}

      {/* Rear projector & beam */}
      <group position={[0, 6.2, -7.2]}>
        <mesh>
          <boxGeometry args={[1.1, 0.72, 1.3]} />
          <meshStandardMaterial color="#2b211a" roughness={0.45} metalness={0.65} />
        </mesh>
      </group>
      {moviePlaying && (
        <>
          <mesh position={[0, 5.15, 1.3]} rotation={[Math.PI * 0.5 + 0.12, 0, 0]}>
            <coneGeometry args={[4.6, 17.2, 18, 1, true]} />
            <meshBasicMaterial
              color="#ffe9be"
              transparent
              opacity={0.07}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <points ref={dustRef} geometry={dustGeo}>
            <pointsMaterial
              color="#fff0c8"
              size={0.08}
              transparent
              opacity={0.5}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
        </>
      )}

      {/* Single lightweight key light (keeps cinema smooth on mobile!) */}
      <pointLight
        ref={keyLightRef}
        position={[0, 6.2, 2.0]}
        color="#ffdfa6"
        intensity={4.2}
        distance={30}
        decay={1.4}
      />
    </group>
  );
};
