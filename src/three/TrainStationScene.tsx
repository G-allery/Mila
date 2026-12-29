import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface TrainStationSceneProps {
  active: boolean;
  journeyProgressRef: React.MutableRefObject<number>; // 0 -> 1 over entire ride
  doorsOpen: boolean;
  memoryPhotoUrls: string[];
}

// Grand Vintage Railway Station — The Last Train of 2026
// Vaulted burgundy & gold arches, glowing station lamps, vintage clock, rising steam,
// detailed locomotive + passenger carriage with warm windows & exterior 2026 memory billboards.
export const TrainStationScene: React.FC<TrainStationSceneProps> = ({
  active,
  journeyProgressRef,
  doorsOpen,
  memoryPhotoUrls,
}) => {
  const worldScrollRef = useRef<THREE.Group>(null);
  const doorLeftRef = useRef<THREE.Mesh>(null);
  const doorRightRef = useRef<THREE.Mesh>(null);
  const steamRef = useRef<THREE.Points>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const [memTextures, setMemTextures] = useState<THREE.Texture[]>([]);

  // Load only the selected 2026 memory textures (never all gallery images!)
  useEffect(() => {
    if (!active || memoryPhotoUrls.length === 0) {
      setMemTextures([]);
      return;
    }
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    const loaded: THREE.Texture[] = [];
    let cancelled = false;
    memoryPhotoUrls.slice(0, 5).forEach((url) => {
      loader.load(
        url,
        (tex) => {
          if (cancelled) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          loaded.push(tex);
          setMemTextures([...loaded]);
        },
        undefined,
        () => undefined
      );
    });
    return () => {
      cancelled = true;
      loaded.forEach((t) => t.dispose());
    };
  }, [active, memoryPhotoUrls]);

  const steamGeo = useMemo(() => {
    const count = 85;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -4 + Math.random() * 14;
      pos[i * 3 + 1] = Math.random() * 3.8;
      pos[i * 3 + 2] = 1.6 + Math.random() * 2.8;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const nightCol = useMemo(() => new THREE.Color('#0c1022'), []);
  const sunsetCol = useMemo(() => new THREE.Color('#8c4749'), []);
  const workCol = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const p = journeyProgressRef.current;

    // Slide carriage doors smoothly
    const openTarget = doorsOpen ? 1 : 0;
    if (doorLeftRef.current) {
      doorLeftRef.current.position.x = THREE.MathUtils.lerp(
        doorLeftRef.current.position.x,
        -0.45 - openTarget * 0.72,
        dt * 3
      );
    }
    if (doorRightRef.current) {
      doorRightRef.current.position.x = THREE.MathUtils.lerp(
        doorRightRef.current.position.x,
        0.45 + openTarget * 0.72,
        dt * 3
      );
    }

    // Parallax scrolling scenery outside the train windows from night -> golden sunset!
    if (worldScrollRef.current) {
      worldScrollRef.current.position.x = -p * 74;
    }
    if (skyMatRef.current) {
      const sunsetMix = THREE.MathUtils.smoothstep(p, 0.45, 0.95);
      workCol.copy(nightCol).lerp(sunsetCol, sunsetMix);
      skyMatRef.current.color.copy(workCol);
    }
    if (steamRef.current) {
      steamRef.current.position.y = Math.sin(clock.elapsedTime * 0.5) * 0.12;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Dynamic night-to-sunset horizon backdrop */}
      <mesh position={[0, 12, 28]}>
        <planeGeometry args={[180, 48]} />
        <meshBasicMaterial ref={skyMatRef} color="#0c1022" fog={false} />
      </mesh>

      {/* Station Platform Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1.2]}>
        <planeGeometry args={[48, 8.5]} />
        <meshStandardMaterial color="#e8dac2" roughness={0.34} metalness={0.08} />
      </mesh>
      {/* Gold tactile platform safety line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 2.2]}>
        <planeGeometry args={[48, 0.16]} />
        <meshStandardMaterial color="#d4af37" roughness={0.3} metalness={0.85} />
      </mesh>

      {/* Railway tracks */}
      <mesh position={[0, -0.3, 4.1]}>
        <boxGeometry args={[120, 0.18, 2.6]} />
        <meshStandardMaterial color="#1f181a" roughness={0.9} />
      </mesh>

      {/* Grand Arched Vintage Station Pillars & Vault (static boarding area) */}
      {[-9, -3, 3, 9].map((x) => (
        <group key={`arch-${x}`} position={[x, 0, -3.8]}>
          <mesh position={[0, 3.6, 0]}>
            <cylinderGeometry args={[0.32, 0.38, 7.2, 12]} />
            <meshStandardMaterial color="#3c0c1b" roughness={0.62} />
          </mesh>
          <mesh position={[0, 6.2, 2.8]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[3.2, 0.14, 8, 20, Math.PI]} />
            <meshStandardMaterial color="#c9a230" roughness={0.28} metalness={0.88} />
          </mesh>
          {/* Warm hanging station lantern */}
          <mesh position={[0, 4.8, 2.2]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color="#fff0cf" emissive="#ffc975" emissiveIntensity={1.8} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Vintage station clock */}
      <group position={[0, 5.2, -3.2]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.68, 0.68, 0.18, 24]} />
          <meshStandardMaterial color="#d4af37" roughness={0.25} metalness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.1]}>
          <circleGeometry args={[0.56, 24]} />
          <meshBasicMaterial color="#fbf2dc" />
        </mesh>
      </group>

      {/* Luxury Vintage Passenger Train Carriage */}
      <group position={[0, 0.1, 4.1]}>
        {/* Lower dark-burgundy chassis */}
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[12.8, 1.0, 2.5]} />
          <meshStandardMaterial color="#2a0712" roughness={0.42} metalness={0.55} />
        </mesh>
        {/* Main glossy carriage body */}
        <mesh position={[0, 2.05, 0.92]}>
          <boxGeometry args={[12.8, 1.9, 0.22]} />
          <meshStandardMaterial color="#420c1d" roughness={0.35} metalness={0.4} />
        </mesh>
        {/* Gold carriage waist trim */}
        <mesh position={[0, 1.15, -1.26]}>
          <boxGeometry args={[12.8, 0.14, 0.08]} />
          <meshStandardMaterial color="#e0be5a" roughness={0.22} metalness={0.9} />
        </mesh>
        {/* Carriage roof */}
        <mesh position={[0, 3.12, 0]}>
          <boxGeometry args={[13.2, 0.28, 2.75]} />
          <meshStandardMaterial color="#22171b" roughness={0.45} metalness={0.7} />
        </mesh>
        {/* Warm glowing side windows */}
        {[-4.2, -2.4, 2.4, 4.2].map((wx) => (
          <mesh key={`win-${wx}`} position={[wx, 2.15, -1.25]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.3, 1.0]} />
            <meshBasicMaterial color="#ffe4aa" />
          </mesh>
        ))}
        {/* Sliding boarding doors */}
        <mesh ref={doorLeftRef} position={[-0.45, 1.85, -1.26]}>
          <boxGeometry args={[0.9, 2.4, 0.12]} />
          <meshStandardMaterial color="#591229" roughness={0.36} metalness={0.45} />
        </mesh>
        <mesh ref={doorRightRef} position={[0.45, 1.85, -1.26]}>
          <boxGeometry args={[0.9, 2.4, 0.12]} />
          <meshStandardMaterial color="#591229" roughness={0.36} metalness={0.45} />
        </mesh>
        {/* Interior carriage bench where Mark & Milly sit side-by-side */}
        <mesh position={[0, 0.65, 0.28]}>
          <boxGeometry args={[3.4, 0.35, 0.85]} />
          <meshStandardMaterial color="#5d1129" roughness={0.82} />
        </mesh>
      </group>

      {/* Scrolling exterior scenery + curated 2026 memory frames outside the windows */}
      <group ref={worldScrollRef} position={[0, 0, 12]}>
        {memTextures.map((tex, idx) => (
          <group key={`tmem-${idx}`} position={[14 + idx * 13, 3.0, 0]}>
            <mesh>
              <boxGeometry args={[5.4, 3.6, 0.18]} />
              <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.85} />
            </mesh>
            <mesh position={[0, 0, -0.11]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[4.9, 3.15]} />
              <meshBasicMaterial map={tex} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Atmospheric rising steam particles */}
      <points ref={steamRef} geometry={steamGeo}>
        <pointsMaterial
          color="#f5ece0"
          size={0.55}
          transparent
          opacity={0.18}
          depthWrite={false}
        />
      </points>

      <pointLight position={[0, 4.8, 0.2]} color="#ffe2a8" intensity={3.4} distance={22} decay={1.4} />
      <pointLight position={[0, 2.4, 4.1]} color="#ffda96" intensity={2.2} distance={14} decay={1.5} />
    </group>
  );
};
