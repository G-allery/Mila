import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface Bouquet3DProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  visible?: boolean;
  bouquetRef?: React.MutableRefObject<THREE.Group | null>;
}

let cachedBouquetPromise: Promise<THREE.Group> | null = null;

function loadSuppliedBouquet(): Promise<THREE.Group> {
  if (cachedBouquetPromise) return cachedBouquetPromise;
  const loader = new GLTFLoader();
  cachedBouquetPromise = new Promise((resolve, reject) => {
    loader.load(
      '/models/bouquet.glb',
      (gltf) => {
        const raw = gltf.scene;
        raw.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(raw);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Normalize to a lush, realistic romantic bouquet height (~0.58m)
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const s = 0.58 / maxDim;
        raw.scale.setScalar(s);
        raw.position.set(-center.x * s, -center.y * s, -center.z * s);

        raw.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              if ('map' in m && (m as THREE.MeshStandardMaterial).map) {
                (m as THREE.MeshStandardMaterial).map!.colorSpace = THREE.SRGBColorSpace;
                (m as THREE.MeshStandardMaterial).map!.anisotropy = 4;
              }
              if ('roughness' in m && typeof (m as THREE.MeshStandardMaterial).roughness === 'number') {
                (m as THREE.MeshStandardMaterial).roughness = Math.min(
                  0.72,
                  (m as THREE.MeshStandardMaterial).roughness
                );
              }
              m.side = THREE.DoubleSide;
            }
          }
        });

        const wrapper = new THREE.Group();
        wrapper.add(raw);
        resolve(wrapper);
      },
      undefined,
      (err) => {
        cachedBouquetPromise = null;
        reject(err);
      }
    );
  });
  return cachedBouquetPromise;
}

export function preloadSuppliedBouquet(): Promise<THREE.Group> {
  return loadSuppliedBouquet();
}

// Loads the exact supplied 3D bouquet from /models/bouquet.glb (Avatars/Flower)
// with subtle warm golden sparkle aura and graceful fallback.
export const Bouquet3D: React.FC<Bouquet3DProps> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  visible = true,
  bouquetRef,
}) => {
  const internalRef = useRef<THREE.Group>(null);
  const shimmerRef = useRef<THREE.PointLight>(null);
  const auraRef = useRef<THREE.Points>(null);
  const [model, setModel] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let active = true;
    loadSuppliedBouquet()
      .then((group) => {
        if (active) setModel(group);
      })
      .catch((err) => {
        console.warn('[Bouquet3D] Failed to load /models/bouquet.glb:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  // Delicate floating golden sparkle halo orbiting the bouquet
  const sparkles = useMemo(() => {
    const count = 22;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 0.24 + Math.random() * 0.16;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = -0.1 + Math.random() * 0.42;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (shimmerRef.current) {
      shimmerRef.current.intensity = 1.15 + Math.sin(t * 2.8) * 0.28;
    }
    if (auraRef.current) {
      auraRef.current.rotation.y += Math.min(delta, 0.05) * 0.7;
    }
    if (bouquetRef) bouquetRef.current = internalRef.current;
  });

  if (!visible) return null;

  return (
    <group ref={internalRef} position={position} rotation={rotation} scale={scale}>
      {model ? (
        <primitive object={model} />
      ) : (
        /* Graceful lightweight fallback only while bouquet.glb streams in */
        <mesh castShadow>
          <dodecahedronGeometry args={[0.18, 1]} />
          <meshStandardMaterial color="#a8294f" roughness={0.6} />
        </mesh>
      )}

      {/* Subtle golden floating sparkle aura around the bouquet */}
      <points ref={auraRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkles, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#ffe394"
          size={0.032}
          transparent
          opacity={0.85}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <pointLight
        ref={shimmerRef}
        position={[0, 0.22, 0.12]}
        color="#ffdc9c"
        intensity={1.15}
        distance={3.2}
        decay={2}
      />
    </group>
  );
};
