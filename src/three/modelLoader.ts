import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedCharacterModel {
  root: THREE.Group;
  height: number;
  floorOffset: number;
  morphMeshes: THREE.Mesh[];
}

const modelCache = new Map<string, Promise<THREE.Object3D>>();

function fetchRawModel(url: string, onProgress?: (pct: number) => void): Promise<THREE.Object3D> {
  const existing = modelCache.get(url);
  if (existing) return existing;

  const isGlb = /\.gl(b|tf)(\?|$)/i.test(url);
  const promise = new Promise<THREE.Object3D>((resolve, reject) => {
    if (isGlb) {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        (ev) => {
          if (ev.total > 0 && onProgress) onProgress(Math.min(1, ev.loaded / ev.total));
        },
        (err) => reject(err)
      );
    } else {
      const loader = new FBXLoader();
      loader.load(
        url,
        (fbx) => resolve(fbx),
        (ev) => {
          if (ev.total > 0 && onProgress) onProgress(Math.min(1, ev.loaded / ev.total));
        },
        (err) => reject(err)
      );
    }
  });

  promise.catch(() => {
    modelCache.delete(url);
  });

  modelCache.set(url, promise);
  return promise;
}

export async function loadNormalizedCharacter(
  url: string,
  targetHeightMeters: number,
  onProgress?: (pct: number) => void
): Promise<LoadedCharacterModel> {
  const raw = await fetchRawModel(url, onProgress);

  // Clone cleanly for independent animation while preserving exact textures & identity
  const root = new THREE.Group();
  root.name = `character_root_${targetHeightMeters}`;
  const model = raw;

  const morphMeshes: THREE.Mesh[] = [];
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      // Polish PBR materials gently for warm gallery lighting without altering identity
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        if ('color' in m && (m as THREE.MeshStandardMaterial).map) {
          const mat = m as THREE.MeshStandardMaterial;
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.anisotropy = 4;
          }
          // Slightly soften overly glossy FBX Phong exports converted to MeshPhong/Standard
          if ('shininess' in m) {
            (m as THREE.MeshPhongMaterial).shininess = Math.min(
              (m as THREE.MeshPhongMaterial).shininess || 25,
              32
            );
          }
          if ('roughness' in m && typeof mat.roughness === 'number') {
            mat.roughness = Math.max(0.42, mat.roughness);
          }
          mat.envMapIntensity = 0.85;
          mat.needsUpdate = true;
        }
        if (m.name?.toLowerCase().includes('eyelash') || m.name?.toLowerCase().includes('hair')) {
          m.side = THREE.DoubleSide;
        }
      }

      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        morphMeshes.push(mesh);
      }
    }
  });

  // Compute unscaled bounds
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const currentHeight = size.y > 0.001 ? size.y : 1.7;
  const scaleFactor = targetHeightMeters / currentHeight;

  model.scale.setScalar(scaleFactor);
  model.updateMatrixWorld(true);

  // Re-measure scaled bounding box to place feet flush at y = 0 and center X/Z
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  const floorOffset = -scaledBox.min.y;
  model.position.set(-scaledCenter.x, floorOffset, -scaledCenter.z);
  root.add(model);
  root.updateMatrixWorld(true);

  return {
    root,
    height: targetHeightMeters,
    floorOffset,
    morphMeshes,
  };
}
