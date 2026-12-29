import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface TrainStationSceneProps {
  active: boolean;
  journeyProgressRef: React.MutableRefObject<number>; // 0 = stationary at platform, 0..1 = rolling away down the tracks!
  doorsOpen: boolean;
  passengersBoarded: boolean;
  memoryPhotoUrls?: string[];
}

// Reusable wheel pair + connecting rod visuals (60 FPS meshBasic/Standard hybrid!)
const WHEEL_POSITIONS = [
  // Rear carriage #2
  -17.2, -15.4, -10.4, -8.6,
  // Main carriage #1 (Mark & Milly)
  -5.6, -3.8, 1.2, 3.0,
  // Coal tender
  5.6, 7.6,
  // Steam locomotive
  10.2, 12.2, 14.0,
];

const CarriageUnit: React.FC<{
  offsetX: number;
  isMain?: boolean;
  hasTailLantern?: boolean;
  doorLeftRef?: React.RefObject<THREE.Mesh>;
  doorRightRef?: React.RefObject<THREE.Mesh>;
  passengersBoarded?: boolean;
}> = ({
  offsetX,
  isMain = false,
  hasTailLantern = false,
  doorLeftRef,
  doorRightRef,
  passengersBoarded = false,
}) => {
  return (
    <group position={[offsetX, 0, 0]}>
      {/* Dark iron underframe / chassis */}
      <mesh position={[0, 0.68, 0]}>
        <boxGeometry args={[10.2, 0.72, 2.55]} />
        <meshStandardMaterial color="#191318" roughness={0.48} metalness={0.72} />
      </mesh>
      {/* Coupling buffers between cars */}
      <mesh position={[5.25, 0.72, 0]}>
        <boxGeometry args={[0.45, 0.24, 0.5]} />
        <meshBasicMaterial color="#1b1619" />
      </mesh>
      <mesh position={[-5.25, 0.72, 0]}>
        <boxGeometry args={[0.45, 0.24, 0.5]} />
        <meshBasicMaterial color="#1b1619" />
      </mesh>

      {/* Main glossy deep-burgundy carriage body */}
      <mesh position={[0, 2.02, 0]}>
        <boxGeometry args={[10.1, 2.0, 2.48]} />
        <meshStandardMaterial color="#510e24" roughness={0.34} metalness={0.35} />
      </mesh>

      {/* Antique-gold horizontal beltline stripe (both sides!) */}
      <mesh position={[0, 1.38, -1.26]}>
        <boxGeometry args={[10.15, 0.11, 0.04]} />
        <meshBasicMaterial color="#e5c258" />
      </mesh>
      <mesh position={[0, 1.38, 1.26]}>
        <boxGeometry args={[10.15, 0.11, 0.04]} />
        <meshBasicMaterial color="#e5c258" />
      </mesh>
      {/* Upper gold cornice trim */}
      <mesh position={[0, 2.94, -1.26]}>
        <boxGeometry args={[10.15, 0.08, 0.04]} />
        <meshBasicMaterial color="#d4af37" />
      </mesh>

      {/* Iconic rounded clerestory vintage roof */}
      <mesh position={[0, 3.12, 0]}>
        <boxGeometry args={[10.45, 0.28, 2.74]} />
        <meshBasicMaterial color="#1d1419" />
      </mesh>
      <mesh position={[0, 3.34, 0]}>
        <boxGeometry args={[8.8, 0.22, 1.45]} />
        <meshBasicMaterial color="#241920" />
      </mesh>

      {/* Warm glowing passenger windows facing the platform (-Z) */}
      {(isMain ? [-3.8, -2.15, 2.15, 3.8] : [-3.5, -1.75, 0, 1.75, 3.5]).map((wx, i) => (
        <group key={`win-${i}`} position={[wx, 2.16, -1.25]}>
          {/* Cream/gold window frame (facing -Z toward platform & camera!) */}
          <mesh rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.3, 1.05]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
          {/* Warm amber interior glow */}
          <mesh position={[0, 0, -0.01]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.14, 0.89]} />
            <meshBasicMaterial color="#ffd98a" toneMapped={false} />
          </mesh>
          {/* Cozy silhouettes of Mark & Milly sitting together in the center window once boarded! */}
          {isMain && passengersBoarded && i === 1 && (
            <group position={[0.02, -0.1, -0.02]} rotation={[0, Math.PI, 0]}>
              {/* Mark silhouette */}
              <mesh position={[-0.18, 0.16, 0]}>
                <circleGeometry args={[0.13, 12]} />
                <meshBasicMaterial color="#2b1218" />
              </mesh>
              <mesh position={[-0.18, -0.18, 0]}>
                <planeGeometry args={[0.32, 0.44]} />
                <meshBasicMaterial color="#2b1218" />
              </mesh>
              {/* Milly silhouette leaning lovingly toward Mark */}
              <mesh position={[0.12, 0.11, 0]}>
                <circleGeometry args={[0.115, 12]} />
                <meshBasicMaterial color="#2b1218" />
              </mesh>
              <mesh position={[0.16, -0.2, 0]} rotation={[0, 0, 0.14]}>
                <planeGeometry args={[0.28, 0.4]} />
                <meshBasicMaterial color="#2b1218" />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Back-side windows (+Z) visible from rear wide shot */}
      {[-3.4, -1.2, 1.2, 3.4].map((wx, i) => (
        <mesh key={`bwin-${i}`} position={[wx, 2.16, 1.25]}>
          <planeGeometry args={[1.12, 0.86]} />
          <meshBasicMaterial color="#ffd98a" toneMapped={false} />
        </mesh>
      ))}

      {/* Main Carriage double sliding boarding doors + brass handrails + steps */}
      {isMain && (
        <>
          {/* Warm glowing open doorway interior cavity */}
          <mesh position={[0, 1.88, -1.24]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.85, 2.25]} />
            <meshBasicMaterial color="#ffdf9b" toneMapped={false} />
          </mesh>
          <mesh ref={doorLeftRef} position={[-0.46, 1.88, -1.27]}>
            <boxGeometry args={[0.92, 2.25, 0.08]} />
            <meshBasicMaterial color="#66142e" />
          </mesh>
          <mesh ref={doorRightRef} position={[0.46, 1.88, -1.27]}>
            <boxGeometry args={[0.92, 2.25, 0.08]} />
            <meshBasicMaterial color="#66142e" />
          </mesh>
          {/* Brass handrails */}
          <mesh position={[-1.02, 1.65, -1.32]}>
            <cylinderGeometry args={[0.028, 0.028, 1.38, 6]} />
            <meshBasicMaterial color="#e5c258" />
          </mesh>
          <mesh position={[1.02, 1.65, -1.32]}>
            <cylinderGeometry args={[0.028, 0.028, 1.38, 6]} />
            <meshBasicMaterial color="#e5c258" />
          </mesh>
          {/* Boarding iron step */}
          <mesh position={[0, 0.25, -1.42]}>
            <boxGeometry args={[1.95, 0.1, 0.34]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
        </>
      )}

      {/* Iconic glowing ruby-red rear tail lantern (looks unforgettable as train leaves far away!) */}
      {hasTailLantern && (
        <group position={[-5.18, 1.9, 0]}>
          <mesh>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshBasicMaterial color="#ff3b4e" toneMapped={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.48, 10, 8]} />
            <meshBasicMaterial
              color="#ff3b4e"
              transparent
              opacity={0.32}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

// Cinematic Vintage Railway Station & Departing Steam Train of 2026!
// - Full 4-unit passenger train: Steam Locomotive + Coal Tender + Main Carriage + Rear Carriage
// - Mark & Milly board together, doors slide shut, cozy silhouettes appear in the glowing window
// - Train physically rolls away down the gleaming steel tracks into the starry night horizon!
export const TrainStationScene: React.FC<TrainStationSceneProps> = React.memo(({
  active,
  journeyProgressRef,
  doorsOpen,
  passengersBoarded,
}) => {
  const trainGroupRef = useRef<THREE.Group>(null);
  const wheelsRef = useRef<THREE.Group>(null);
  const doorLeftRef = useRef<THREE.Mesh>(null);
  const doorRightRef = useRef<THREE.Mesh>(null);
  const steamRef = useRef<THREE.Points>(null);

  const sleeperPositions = useMemo(() => {
    const arr: number[] = [];
    for (let x = -40; x <= 140; x += 1.9) arr.push(x);
    return arr;
  }, []);

  const starsGeo = useMemo(() => {
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -60 + Math.random() * 240;
      pos[i * 3 + 1] = 10 + Math.random() * 38;
      pos[i * 3 + 2] = 28 + Math.random() * 45;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const steamGeo = useMemo(() => {
    const count = 52;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = 13.8 - Math.random() * 14;
      pos[i * 3 + 1] = 3.8 + Math.random() * 3.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useEffect(() => {
    return () => {
      starsGeo.dispose();
      steamGeo.dispose();
    };
  }, [starsGeo, steamGeo]);

  useFrame(({ clock }, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    const p = THREE.MathUtils.clamp(journeyProgressRef.current, 0, 1);

    // Smoothly accelerate the entire train down the tracks (+X) into the night distance!
    const eased = Math.pow(p, 1.85);
    const dist = eased * 115;

    if (trainGroupRef.current) {
      trainGroupRef.current.position.x = dist;
      const rumble = p > 0.01 ? 0.012 * Math.min(1, p * 4) : 0;
      trainGroupRef.current.position.y = 0.08 + Math.sin(t * 14) * rumble;
    }

    // Slide boarding doors cleanly
    const openTarget = doorsOpen ? 1 : 0;
    if (doorLeftRef.current) {
      doorLeftRef.current.position.x = THREE.MathUtils.lerp(
        doorLeftRef.current.position.x,
        -0.46 - openTarget * 0.78,
        dt * 3.4
      );
    }
    if (doorRightRef.current) {
      doorRightRef.current.position.x = THREE.MathUtils.lerp(
        doorRightRef.current.position.x,
        0.46 + openTarget * 0.78,
        dt * 3.4
      );
    }

    // Rotate every iron wheel proportionally to train travel!
    if (wheelsRef.current) {
      const ang = -dist / 0.48;
      for (let i = 0; i < wheelsRef.current.children.length; i++) {
        wheelsRef.current.children[i].rotation.z = ang;
      }
    }

    // Billowing steam drifting out of the smokestack
    if (steamRef.current) {
      const attr = steamRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < attr.count; i++) {
        arr[i * 3] -= (1.1 + p * 7.5) * dt;
        arr[i * 3 + 1] += 0.9 * dt;
        if (arr[i * 3] < -4 || arr[i * 3 + 1] > 7.8) {
          arr[i * 3] = 13.7 + (Math.random() - 0.5) * 0.4;
          arr[i * 3 + 1] = 3.85;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
        }
      }
      attr.needsUpdate = true;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Twinkling starry night sky */}
      <points geometry={starsGeo}>
        <pointsMaterial
          color="#fff4d8"
          size={0.34}
          transparent
          opacity={0.9}
          depthWrite={false}
          fog={false}
        />
      </points>

      {/* Distant gentle mountain silhouette + soft pre-dawn horizon glow (facing -Z toward camera) */}
      <mesh position={[55, -2, 36]}>
        <boxGeometry args={[280, 14, 1]} />
        <meshBasicMaterial color="#121024" fog={false} />
      </mesh>
      <mesh position={[92, 3.5, 42]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[18, 28]} />
        <meshBasicMaterial color="#6e3b4a" transparent opacity={0.32} fog={false} />
      </mesh>

      {/* Grand Vintage Station Platform */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[10, 0, -1.6]}>
        <planeGeometry args={[140, 9.2]} />
        <meshStandardMaterial color="#e5d7be" roughness={0.42} metalness={0.04} />
      </mesh>
      {/* Gold tactile platform safety line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[10, 0.015, 2.55]}>
        <planeGeometry args={[140, 0.16]} />
        <meshBasicMaterial color="#d4af37" />
      </mesh>

      {/* Long gravel railway bed & gleaming parallel steel rails stretching to the horizon */}
      <mesh position={[50, -0.34, 4.2]}>
        <boxGeometry args={[220, 0.24, 3.5]} />
        <meshBasicMaterial color="#171315" />
      </mesh>
      <mesh position={[50, -0.16, 3.35]}>
        <boxGeometry args={[220, 0.1, 0.1]} />
        <meshBasicMaterial color="#b9c0cc" />
      </mesh>
      <mesh position={[50, -0.16, 5.05]}>
        <boxGeometry args={[220, 0.1, 0.1]} />
        <meshBasicMaterial color="#b9c0cc" />
      </mesh>

      {/* Wooden sleepers */}
      {sleeperPositions.map((sx) => (
        <mesh key={sx} position={[sx, -0.22, 4.2]}>
          <boxGeometry args={[0.28, 0.08, 2.2]} />
          <meshBasicMaterial color="#362215" />
        </mesh>
      ))}

      {/* Grand Vintage Station Canopy Pillars, Arches & Warm Lamps */}
      {[-14, -7, 0, 7, 14].map((px) => (
        <group key={`st-${px}`} position={[px, 0, -4.4]}>
          <mesh position={[0, 3.4, 0]}>
            <cylinderGeometry args={[0.26, 0.34, 6.8, 10]} />
            <meshBasicMaterial color="#3a0d1c" />
          </mesh>
          <mesh position={[0, 6.1, 2.9]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[3.2, 0.12, 6, 18, Math.PI]} />
            <meshBasicMaterial color="#cfa83c" />
          </mesh>
          <mesh position={[0, 4.85, 2.4]}>
            <sphereGeometry args={[0.2, 8, 6]} />
            <meshBasicMaterial color="#ffe5a3" toneMapped={false} />
          </mesh>
          <mesh position={[0, 4.85, 2.4]}>
            <sphereGeometry args={[0.62, 8, 6]} />
            <meshBasicMaterial
              color="#ffcf75"
              transparent
              opacity={0.14}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        </group>
      ))}
      {/* Overhead station canopy roof */}
      <mesh position={[0, 6.75, -1.6]}>
        <boxGeometry args={[36, 0.25, 6.6]} />
        <meshBasicMaterial color="#210812" />
      </mesh>
      {/* Classic hanging station clock */}
      <group position={[0, 5.15, -3.5]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.62, 0.62, 0.16, 20]} />
          <meshBasicMaterial color="#d4af37" />
        </mesh>
        <mesh position={[0, 0, 0.09]}>
          <circleGeometry args={[0.52, 20]} />
          <meshBasicMaterial color="#fbf2dc" side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Vintage platform benches */}
      {[-5.5, 5.5].map((bx) => (
        <group key={`bn-${bx}`} position={[bx, 0, -2.5]}>
          <mesh position={[0, 0.42, 0]}>
            <boxGeometry args={[2.1, 0.12, 0.55]} />
            <meshBasicMaterial color="#4b2716" />
          </mesh>
          <mesh position={[0, 0.78, -0.24]}>
            <boxGeometry args={[2.1, 0.46, 0.1]} />
            <meshBasicMaterial color="#4b2716" />
          </mesh>
        </group>
      ))}

      {/* ================= THE COMPLETE 4-UNIT VINTAGE STEAM TRAIN ================= */}
      <group ref={trainGroupRef} position={[0, 0.08, 4.2]}>
        {/* Rear Carriage #2 (with glowing red tail lantern!) */}
        <CarriageUnit offsetX={-12.6} hasTailLantern />

        {/* Main Carriage #1 (Mark & Milly board here!) */}
        <CarriageUnit
          offsetX={-2.0}
          isMain
          doorLeftRef={doorLeftRef}
          doorRightRef={doorRightRef}
          passengersBoarded={passengersBoarded}
        />

        {/* Coal Tender */}
        <group position={[6.5, 0, 0]}>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[4.4, 0.68, 2.38]} />
            <meshBasicMaterial color="#181216" />
          </mesh>
          <mesh position={[0, 1.55, 0]}>
            <boxGeometry args={[4.2, 1.25, 2.34]} />
            <meshStandardMaterial color="#3c0b1b" roughness={0.42} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.38, -1.2]}>
            <boxGeometry args={[4.22, 0.1, 0.04]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
          {/* Heaped coal */}
          <mesh position={[0, 2.24, 0]}>
            <boxGeometry args={[3.6, 0.34, 1.85]} />
            <meshBasicMaterial color="#111013" />
          </mesh>
        </group>

        {/* Detailed Vintage Steam Locomotive */}
        <group position={[12.0, 0, 0]}>
          {/* Iron underframe */}
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[6.4, 0.72, 2.45]} />
            <meshBasicMaterial color="#151013" />
          </mesh>
          {/* Burgundy & Gold Engineer Cab */}
          <mesh position={[-2.15, 2.15, 0]}>
            <boxGeometry args={[2.0, 2.45, 2.48]} />
            <meshStandardMaterial color="#4a0e22" roughness={0.36} metalness={0.38} />
          </mesh>
          <mesh position={[-2.15, 3.45, 0]}>
            <boxGeometry args={[2.3, 0.18, 2.66]} />
            <meshBasicMaterial color="#1b1418" />
          </mesh>
          <mesh position={[-2.15, 2.45, -1.26]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.05, 0.8]} />
            <meshBasicMaterial color="#ffda8e" toneMapped={false} />
          </mesh>
          {/* Iconic cylindrical dark-iron boiler */}
          <mesh position={[0.9, 1.88, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[1.02, 1.02, 4.3, 20]} />
            <meshStandardMaterial color="#1e171c" roughness={0.34} metalness={0.78} />
          </mesh>
          {/* Gleaming gold boiler bands */}
          {[-0.6, 0.5, 1.5, 2.6].map((bx) => (
            <mesh key={bx} position={[bx, 1.88, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[1.045, 1.045, 0.12, 20]} />
              <meshBasicMaterial color="#e5c258" />
            </mesh>
          ))}
          {/* Brass steam dome */}
          <mesh position={[0.25, 2.95, 0]}>
            <cylinderGeometry args={[0.38, 0.44, 0.62, 14]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
          {/* Flared smokestack */}
          <mesh position={[2.2, 3.12, 0]}>
            <cylinderGeometry args={[0.38, 0.24, 1.15, 14]} />
            <meshBasicMaterial color="#1b1418" />
          </mesh>
          {/* Angled iron cowcatcher / pilot */}
          <mesh position={[3.55, 0.52, 0]} rotation={[0, 0, 0.55]}>
            <boxGeometry args={[1.25, 0.85, 2.15]} />
            <meshBasicMaterial color="#21191d" />
          </mesh>
          {/* Blazing golden headlamp + volumetric beam cone */}
          <mesh position={[3.16, 2.02, 0]}>
            <sphereGeometry args={[0.28, 12, 10]} />
            <meshBasicMaterial color="#fff8e1" toneMapped={false} />
          </mesh>
          <mesh position={[10.5, 1.85, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[2.8, 14.5, 18, 1, true]} />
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
          {WHEEL_POSITIONS.map((wx, idx) => (
            <group key={idx} position={[wx, 0.22, -1.3]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[idx >= 10 ? 0.56 : 0.44, idx >= 10 ? 0.56 : 0.44, 0.18, 14]} />
                <meshBasicMaterial color="#2a2428" />
              </mesh>
              <mesh position={[0, 0, -0.1]}>
                <boxGeometry args={[idx >= 10 ? 0.84 : 0.62, 0.08, 0.04]} />
                <meshBasicMaterial color="#d4af37" />
              </mesh>
            </group>
          ))}
        </group>

        {/* Billowing locomotive steam puffs moving WITH the train */}
        <points ref={steamRef} geometry={steamGeo}>
          <pointsMaterial
            color="#f5ede2"
            size={0.95}
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </points>
      </group>

      {/* Only 2 clean constant station lights (zero lag!) */}
      <pointLight position={[0, 5.2, -0.2]} color="#ffe2a8" intensity={3.2} distance={28} decay={1.4} />
      <pointLight position={[6, 3.2, 1.8]} color="#ffda96" intensity={2.4} distance={24} decay={1.4} />
    </group>
  );
});
