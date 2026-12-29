import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface TrainStationSceneProps {
  active: boolean;
  journeyProgressRef: React.MutableRefObject<number>; // 0 -> 1 over entire ride
  doorsOpen: boolean;
  memoryPhotoUrls: string[];
}

// Upgraded Realistic Vintage Railway Station & Moving Train of 2026
// - Detailed steam locomotive (boiler, brass bands, smokestack, cowcatcher, warm headlamp beam)
// - Spinning iron wheels & steel bogies + brass carriage handrails + glowing interior ceiling lights
// - Continuous parallax sleepers, rails, lamp posts, silhouettes, night hills & 2026 memory frames
// - Smooth carriage sway while moving + seamless night-to-sunrise horizon transition!
export const TrainStationScene: React.FC<TrainStationSceneProps> = ({
  active,
  journeyProgressRef,
  doorsOpen,
  memoryPhotoUrls,
}) => {
  const worldScrollRef = useRef<THREE.Group>(null);
  const sleepersRef = useRef<THREE.Group>(null);
  const wheelsRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const doorLeftRef = useRef<THREE.Mesh>(null);
  const doorRightRef = useRef<THREE.Mesh>(null);
  const steamRef = useRef<THREE.Points>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sunGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const [memTextures, setMemTextures] = useState<THREE.Texture[]>([]);

  // Load only the selected 2026 memory textures (max 5)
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
    const count = 110;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -8 + Math.random() * 20;
      pos[i * 3 + 1] = 2.6 + Math.random() * 3.8;
      pos[i * 3 + 2] = 3.2 + (Math.random() - 0.5) * 1.9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const nightCol = useMemo(() => new THREE.Color('#090d1f'), []);
  const dawnCol = useMemo(() => new THREE.Color('#c06e58'), []);
  const workCol = useMemo(() => new THREE.Color(), []);

  const wheelXs = [-5.2, -3.6, 3.6, 5.2, 7.6, 9.2, 11.4];
  const sleeperIndices = useMemo(() => Array.from({ length: 48 }, (_, i) => i), []);
  const lampIndices = useMemo(() => Array.from({ length: 12 }, (_, i) => i), []);

  useFrame(({ clock }, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const p = journeyProgressRef.current;

    // Ease speed curve: smooth acceleration -> steady cruise -> gentle deceleration
    const easedP = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const movingAmt = p > 0.01 && p < 0.99 ? Math.sin(p * Math.PI) : 0;

    // Slide carriage doors smoothly
    const openTarget = doorsOpen ? 1 : 0;
    if (doorLeftRef.current) {
      doorLeftRef.current.position.x = THREE.MathUtils.lerp(
        doorLeftRef.current.position.x,
        -0.46 - openTarget * 0.72,
        dt * 3
      );
    }
    if (doorRightRef.current) {
      doorRightRef.current.position.x = THREE.MathUtils.lerp(
        doorRightRef.current.position.x,
        0.46 + openTarget * 0.72,
        dt * 3
      );
    }

    // Parallax scrolling scenery + sleepers + lamp posts!
    const distTravelled = easedP * 110;
    if (worldScrollRef.current) {
      worldScrollRef.current.position.x = -distTravelled;
    }
    if (sleepersRef.current) {
      sleepersRef.current.position.x = -(distTravelled % 3.2);
    }

    // Physically spin all iron wheels proportional to distance travelled
    if (wheelsRef.current) {
      const angle = -distTravelled / 0.42;
      wheelsRef.current.children.forEach((w) => {
        w.rotation.z = angle;
      });
    }

    // Subtle realistic rhythmic train carriage sway & rail click-clack vibration
    if (carriageRef.current) {
      carriageRef.current.position.y = 0.1 + Math.sin(t * 10.5) * 0.016 * movingAmt;
      carriageRef.current.rotation.z = Math.sin(t * 3.1) * 0.008 * movingAmt;
    }

    // Transition night sky smoothly into warm sunrise gold
    if (skyMatRef.current) {
      const mix = THREE.MathUtils.smoothstep(p, 0.38, 0.94);
      workCol.copy(nightCol).lerp(dawnCol, mix);
      skyMatRef.current.color.copy(workCol);
    }
    if (sunGlowRef.current) {
      sunGlowRef.current.opacity = THREE.MathUtils.smoothstep(p, 0.48, 0.96) * 0.85;
    }

    // Trailing locomotive steam drifting backward as the train moves
    if (steamRef.current) {
      const posArr = steamRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posArr.array as Float32Array;
      for (let i = 0; i < posArr.count; i++) {
        arr[i * 3] -= (0.4 + movingAmt * 6.5) * dt;
        arr[i * 3 + 1] += 0.55 * dt;
        if (arr[i * 3] < -14 || arr[i * 3 + 1] > 7.2) {
          arr[i * 3] = 10.8 + Math.random() * 1.6;
          arr[i * 3 + 1] = 3.6 + Math.random() * 0.5;
        }
      }
      posArr.needsUpdate = true;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Dynamic night-to-sunrise horizon backdrop */}
      <mesh position={[0, 12, 32]}>
        <planeGeometry args={[220, 56]} />
        <meshBasicMaterial ref={skyMatRef} color="#090d1f" fog={false} />
      </mesh>
      {/* Warm emerging sunrise glow disk on the far horizon */}
      <mesh position={[12, 5.5, 31]}>
        <circleGeometry args={[14, 32]} />
        <meshBasicMaterial ref={sunGlowRef} color="#ffd08f" transparent opacity={0} fog={false} />
      </mesh>

      {/* Station Platform Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1.2]}>
        <planeGeometry args={[64, 8.5]} />
        <meshStandardMaterial color="#e8dac2" roughness={0.34} metalness={0.08} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 2.2]}>
        <planeGeometry args={[64, 0.16]} />
        <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.86} />
      </mesh>

      {/* Gravel track bed + parallel steel rails */}
      <mesh position={[0, -0.34, 4.1]}>
        <boxGeometry args={[180, 0.2, 3.2]} />
        <meshStandardMaterial color="#1d181a" roughness={0.94} />
      </mesh>
      <mesh position={[0, -0.18, 3.35]}>
        <boxGeometry args={[180, 0.09, 0.09]} />
        <meshStandardMaterial color="#a8b0bc" roughness={0.25} metalness={0.92} />
      </mesh>
      <mesh position={[0, -0.18, 4.85]}>
        <boxGeometry args={[180, 0.09, 0.09]} />
        <meshStandardMaterial color="#a8b0bc" roughness={0.25} metalness={0.92} />
      </mesh>

      {/* Scrolling wooden railway sleepers */}
      <group ref={sleepersRef}>
        {sleeperIndices.map((i) => (
          <mesh key={`sl-${i}`} position={[-36 + i * 1.6, -0.22, 4.1]}>
            <boxGeometry args={[0.26, 0.08, 2.1]} />
            <meshStandardMaterial color="#3c2618" roughness={0.88} />
          </mesh>
        ))}
      </group>

      {/* Grand Arched Vintage Station Pillars & Vault */}
      {[-9, -3, 3, 9].map((x) => (
        <group key={`arch-${x}`} position={[x, 0, -3.8]}>
          <mesh position={[0, 3.6, 0]}>
            <cylinderGeometry args={[0.32, 0.38, 7.2, 12]} />
            <meshStandardMaterial color="#3c0c1b" roughness={0.62} />
          </mesh>
          <mesh position={[0, 6.2, 2.8]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[3.2, 0.14, 8, 20, Math.PI]} />
            <meshStandardMaterial color="#c9a230" roughness={0.26} metalness={0.9} />
          </mesh>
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

      {/* Luxury Vintage Passenger Carriage + Connected Steam Locomotive */}
      <group ref={carriageRef} position={[0, 0.1, 4.1]}>
        {/* Lower iron chassis + brass waist stripe */}
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[12.8, 0.92, 2.5]} />
          <meshStandardMaterial color="#250610" roughness={0.38} metalness={0.65} />
        </mesh>
        <mesh position={[0, 1.12, -1.27]}>
          <boxGeometry args={[12.8, 0.12, 0.06]} />
          <meshStandardMaterial color="#e6c45c" roughness={0.2} metalness={0.92} />
        </mesh>
        {/* Main glossy burgundy carriage wall */}
        <mesh position={[0, 2.08, 0.92]}>
          <boxGeometry args={[12.8, 1.9, 0.2]} />
          <meshStandardMaterial color="#4a0d20" roughness={0.32} metalness={0.42} />
        </mesh>
        {/* Warm glowing interior ceiling light strip */}
        <mesh position={[0, 2.94, 0]}>
          <boxGeometry args={[11.8, 0.06, 0.35]} />
          <meshStandardMaterial color="#fff3d2" emissive="#ffd98a" emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
        {/* Carriage curved roof */}
        <mesh position={[0, 3.16, 0]}>
          <boxGeometry args={[13.2, 0.32, 2.78]} />
          <meshStandardMaterial color="#1f151a" roughness={0.42} metalness={0.72} />
        </mesh>
        {/* Brass handrails flanking sliding doors */}
        {[-1.08, 1.08].map((hx) => (
          <mesh key={`hr-${hx}`} position={[hx, 1.65, -1.32]}>
            <cylinderGeometry args={[0.025, 0.025, 1.45, 8]} />
            <meshStandardMaterial color="#e6c45c" roughness={0.2} metalness={0.92} />
          </mesh>
        ))}
        {/* Warm side windows */}
        {[-4.2, -2.4, 2.4, 4.2].map((wx) => (
          <mesh key={`win-${wx}`} position={[wx, 2.15, -1.25]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.32, 1.02]} />
            <meshBasicMaterial color="#ffe4aa" />
          </mesh>
        ))}
        {/* Sliding boarding doors */}
        <mesh ref={doorLeftRef} position={[-0.46, 1.85, -1.26]}>
          <boxGeometry args={[0.92, 2.4, 0.12]} />
          <meshStandardMaterial color="#591229" roughness={0.36} metalness={0.45} />
        </mesh>
        <mesh ref={doorRightRef} position={[0.46, 1.85, -1.26]}>
          <boxGeometry args={[0.92, 2.4, 0.12]} />
          <meshStandardMaterial color="#591229" roughness={0.36} metalness={0.45} />
        </mesh>
        {/* Interior velvet bench */}
        <mesh position={[0, 0.68, 0.28]}>
          <boxGeometry args={[3.4, 0.36, 0.85]} />
          <meshStandardMaterial color="#65122d" roughness={0.82} />
        </mesh>

        {/* Detailed Vintage Steam Locomotive coupled to the right (+X) */}
        <group position={[9.2, 0, 0]}>
          {/* Locomotive underframe */}
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[5.8, 0.8, 2.4]} />
            <meshStandardMaterial color="#181216" roughness={0.45} metalness={0.78} />
          </mesh>
          {/* Cylindrical dark boiler + brass bands */}
          <mesh position={[0.8, 1.85, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.98, 0.98, 3.8, 20]} />
            <meshStandardMaterial color="#1f171c" roughness={0.34} metalness={0.82} />
          </mesh>
          {[-0.2, 1.2, 2.3].map((bx) => (
            <mesh key={`band-${bx}`} position={[bx, 1.85, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[1.01, 1.01, 0.12, 20]} />
              <meshStandardMaterial color="#d4af37" roughness={0.22} metalness={0.92} />
            </mesh>
          ))}
          {/* Smokestack */}
          <mesh position={[2.0, 3.05, 0]}>
            <cylinderGeometry args={[0.32, 0.22, 0.95, 14]} />
            <meshStandardMaterial color="#1a1418" roughness={0.4} metalness={0.8} />
          </mesh>
          {/* Engineer Cab */}
          <mesh position={[-1.95, 2.15, 0]}>
            <boxGeometry args={[1.85, 2.4, 2.45]} />
            <meshStandardMaterial color="#420c1d" roughness={0.38} metalness={0.45} />
          </mesh>
          {/* Warm Headlamp + Beam Cone */}
          <mesh position={[2.76, 2.15, 0]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshStandardMaterial color="#fff8e1" emissive="#ffe194" emissiveIntensity={3.2} toneMapped={false} />
          </mesh>
          <mesh position={[7.4, 1.9, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[2.1, 9.2, 18, 1, true]} />
            <meshBasicMaterial
              color="#ffe9b8"
              transparent
              opacity={0.14}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>

        {/* Spinning iron wheels */}
        <group ref={wheelsRef}>
          {wheelXs.map((wx, idx) => (
            <group key={`wh-${idx}`} position={[wx, 0.18, -1.28]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.42, 0.42, 0.18, 16]} />
                <meshStandardMaterial color="#2a2428" roughness={0.35} metalness={0.88} />
              </mesh>
              <mesh position={[0, 0.2, -0.1]}>
                <boxGeometry args={[0.6, 0.08, 0.04]} />
                <meshStandardMaterial color="#c9a230" roughness={0.28} metalness={0.86} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* Scrolling exterior scenery: lamp posts, rolling hills & curated 2026 memory billboards */}
      <group ref={worldScrollRef} position={[0, 0, 12]}>
        {lampIndices.map((i) => (
          <group key={`lp-${i}`} position={[-12 + i * 11, 0, -1.8]}>
            <mesh position={[0, 2.2, 0]}>
              <cylinderGeometry args={[0.08, 0.11, 4.4, 8]} />
              <meshStandardMaterial color="#23181a" roughness={0.5} metalness={0.7} />
            </mesh>
            <mesh position={[0, 4.5, 0]}>
              <sphereGeometry args={[0.24, 10, 8]} />
              <meshStandardMaterial color="#fff3d1" emissive="#ffd180" emissiveIntensity={2.0} toneMapped={false} />
            </mesh>
          </group>
        ))}

        {/* Soft rolling hills silhouette in the background */}
        {[12, 40, 68, 96].map((hx, i) => (
          <mesh key={`hl-${i}`} position={[hx, -0.8, 10]}>
            <sphereGeometry args={[18, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#181224" roughness={0.95} />
          </mesh>
        ))}

        {/* Curated 2026 memory frames outside windows */}
        {memTextures.map((tex, idx) => (
          <group key={`tmem-${idx}`} position={[18 + idx * 17, 3.1, 0]}>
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

      {/* Atmospheric drifting steam plume */}
      <points ref={steamRef} geometry={steamGeo}>
        <pointsMaterial
          color="#f7efe4"
          size={0.68}
          transparent
          opacity={0.2}
          depthWrite={false}
        />
      </points>

      <pointLight position={[0, 4.8, 0.2]} color="#ffe2a8" intensity={3.4} distance={22} decay={1.4} />
      <pointLight position={[0, 2.4, 4.1]} color="#ffda96" intensity={2.4} distance={15} decay={1.5} />
    </group>
  );
};
