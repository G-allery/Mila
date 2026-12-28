import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const FINALE_TIMELINE = {
  WALK_END: 5.5,
  HUG_START: 7.0,
  SUNSET_END: 18.8,
  SHOOTING_STAR_START: 19.6,
  SHOOTING_STAR_END: 23.2,
  PULLBACK_START: 18.8,
  PULLBACK_END: 28.0,
  FADE_BLACK_START: 26.2,
  FADE_BLACK_END: 29.5,
  QUOTE_IN: 28.6,
  QUOTE_OUT: 35.8,
  END: 38.2,
};

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uNight;
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, 0.0, 1.0);

    // Golden-hour sunset palette
    vec3 sunsetHorizon = vec3(0.95, 0.56, 0.36);
    vec3 sunsetMid     = vec3(0.55, 0.27, 0.39);
    vec3 sunsetZenith  = vec3(0.14, 0.14, 0.30);

    // Blue-hour dusk palette
    vec3 duskHorizon   = vec3(0.32, 0.18, 0.32);
    vec3 duskMid       = vec3(0.10, 0.12, 0.26);
    vec3 duskZenith    = vec3(0.04, 0.06, 0.16);

    // Deep serene starry night palette
    vec3 nightHorizon  = vec3(0.07, 0.10, 0.22);
    vec3 nightMid      = vec3(0.03, 0.04, 0.11);
    vec3 nightZenith   = vec3(0.015, 0.02, 0.06);

    // Smooth 2-stage blend: sunset -> dusk -> night
    float t1 = smoothstep(0.0, 0.55, uNight);
    float t2 = smoothstep(0.45, 1.0, uNight);

    vec3 horizon = mix(mix(sunsetHorizon, duskHorizon, t1), nightHorizon, t2);
    vec3 mid     = mix(mix(sunsetMid, duskMid, t1), nightMid, t2);
    vec3 zenith  = mix(mix(sunsetZenith, duskZenith, t1), nightZenith, t2);

    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));
    col = mix(col, zenith, smoothstep(0.22, 0.85, h));

    // Soft glowing setting sun disc fading gently below the distant hills
    float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
    float sunVisibility = 1.0 - smoothstep(0.25, 0.68, uNight);
    vec3 sunGlow = vec3(1.0, 0.78, 0.48) * pow(sunDot, 16.0) * 0.55 * sunVisibility;
    vec3 sunDisc = vec3(1.0, 0.94, 0.78) * smoothstep(0.997, 0.9992, sunDot) * 1.45 * sunVisibility;

    gl_FragColor = vec4(col + sunGlow + sunDisc, 1.0);
  }
`;

const METEOR_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    // vUv.x: 0 = bright head, 1 = fading tail tip
    float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float core = pow(max(across, 0.0), 3.4);
    float along = pow(max(1.0 - vUv.x, 0.0), 2.1);
    float alpha = core * along * uOpacity;
    vec3 col = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.97, 0.88), pow(max(1.0 - vUv.x, 0.0), 1.4));
    gl_FragColor = vec4(col, alpha);
  }
`;

const METEOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

interface SunsetFinaleSceneProps {
  active: boolean;
  elapsedRef: React.MutableRefObject<number>;
}

export const SunsetFinaleScene: React.FC<SunsetFinaleSceneProps> = ({ active, elapsedRef }) => {
  const starsMatRef = useRef<THREE.PointsMaterial>(null);
  const cityMatRef = useRef<THREE.PointsMaterial>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const meteorGroupRef = useRef<THREE.Group>(null);
  const meteorHeadRef = useRef<THREE.MeshBasicMaterial>(null);
  const meteorHaloRef = useRef<THREE.MeshBasicMaterial>(null);

  const meteorUniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);

  const skyUniforms = useMemo(
    () => ({
      uNight: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 0.14, 1).normalize() },
    }),
    []
  );

  // Crisp realistic starfield kept STRICTLY in the upper sky dome (never near the ground!)
  const starsGeo = useMemo(() => {
    const count = 520;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      // Keep elevation well above the mountain horizon (16° to 86°)
      const elev = 0.28 + Math.random() * 1.22;
      const r = 64 + Math.random() * 14;
      pos[i * 3] = Math.cos(elev) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.sin(elev) * r + 2.0;
      pos[i * 3 + 2] = Math.cos(elev) * Math.sin(theta) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  // Delicate distant valley lights nestled softly along the far horizon behind the mountain base
  const cityGeo = useMemo(() => {
    const count = 130;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 92;
      pos[i * 3 + 1] = -0.35 + Math.random() * 0.65;
      pos[i * 3 + 2] = 36 + Math.random() * 20;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  // Layered rolling mountain silhouettes overlooking the horizon
  const ridges = useMemo(
    () => [
      { z: 32, y: -2.4, sx: 68, sy: 6.2, col: '#231729' },
      { z: 48, y: -1.8, sx: 84, sy: 9.5, col: '#1b1428' },
      { z: 66, y: -1.2, sx: 110, sy: 12.8, col: '#131224' },
    ],
    []
  );

  useFrame(({ scene }) => {
    if (!active) return;
    const t = elapsedRef.current;

    // Seamless transition progress: 0 = warm golden-hour sunset, 1 = deep starry night
    const nightT = THREE.MathUtils.clamp((t - 5.5) / (FINALE_TIMELINE.SUNSET_END - 5.5), 0, 1);
    const easedNight = nightT * nightT * (3 - 2 * nightT);

    skyUniforms.uNight.value = easedNight;
    // Gently dip the setting sun below the distant mountain ridge
    const sunElev = THREE.MathUtils.lerp(0.145, -0.14, easedNight);
    skyUniforms.uSunDir.value.set(0.08, sunElev, 1).normalize();

    // Update scene fog color smoothly in harmony with the horizon
    if (scene.fog instanceof THREE.Fog) {
      const fogCol = new THREE.Color('#7a434a').lerp(new THREE.Color('#0c1226'), easedNight);
      scene.fog.color.copy(fogCol);
    }

    // Smooth lighting shift from golden hour -> twilight -> cool moonlight
    if (sunLightRef.current) {
      const c1 = new THREE.Color('#ffbe82');
      const c2 = new THREE.Color('#8ea8d9');
      sunLightRef.current.color.copy(c1).lerp(c2, easedNight);
      sunLightRef.current.intensity = THREE.MathUtils.lerp(1.45, 0.55, easedNight);
      sunLightRef.current.position.set(4, THREE.MathUtils.lerp(5.5, 9.0, easedNight), 14);
    }
    if (hemiLightRef.current) {
      const hTop = new THREE.Color('#f5b088').lerp(new THREE.Color('#304270'), easedNight);
      const hBot = new THREE.Color('#3b2028').lerp(new THREE.Color('#0e1222'), easedNight);
      hemiLightRef.current.color.copy(hTop);
      hemiLightRef.current.groundColor.copy(hBot);
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(0.72, 0.36, easedNight);
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = THREE.MathUtils.lerp(0.85, 1.35, easedNight);
    }

    // First stars emerge naturally as dusk deepens (crisp & visible across the upper sky)
    if (starsMatRef.current) {
      const starFade = THREE.MathUtils.smoothstep(nightT, 0.25, 0.88);
      starsMatRef.current.opacity = starFade * 0.96;
    }

    // Subtle distant hillside lights awaken softly along the horizon after sunset
    if (cityMatRef.current) {
      const cityFade = THREE.MathUtils.smoothstep(nightT, 0.22, 0.82);
      cityMatRef.current.opacity = cityFade * 0.62;
    }

    // Single cinematic shooting star with smooth luminous tapered tail gliding above the couple
    if (meteorGroupRef.current && meteorHeadRef.current && meteorHaloRef.current) {
      const sStart = FINALE_TIMELINE.SHOOTING_STAR_START;
      const sEnd = FINALE_TIMELINE.SHOOTING_STAR_END;
      if (t >= sStart && t <= sEnd) {
        const p = (t - sStart) / (sEnd - sStart);
        // Smooth ease-in-out glide with quick bright peak and gentle fade-out
        const fade = Math.sin(Math.pow(p, 0.8) * Math.PI);
        meteorGroupRef.current.visible = true;
        meteorGroupRef.current.position.set(
          THREE.MathUtils.lerp(18, -17, p),
          THREE.MathUtils.lerp(14.5, 8.2, p),
          34
        );
        meteorHeadRef.current.opacity = fade * 1.0;
        meteorHaloRef.current.opacity = fade * 0.48;
        meteorUniforms.uOpacity.value = fade * 0.92;
      } else {
        meteorGroupRef.current.visible = false;
        meteorUniforms.uOpacity.value = 0;
      }
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Dynamic GLSL Sunset-to-Starry-Night Sky Dome */}
      <mesh scale={[96, 96, 96]}>
        <sphereGeometry args={[1, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          uniforms={skyUniforms}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
        />
      </mesh>

      {/* Natural gradual starry sky strictly overhead */}
      <points geometry={starsGeo}>
        <pointsMaterial
          ref={starsMatRef}
          color="#f4f7ff"
          size={0.34}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>

      {/* Single cinematic shooting star with luminous core, soft halo & GLSL fading streak */}
      <group ref={meteorGroupRef} visible={false} rotation={[0, 0, 0.18]}>
        <mesh>
          <sphereGeometry args={[0.11, 12, 10]} />
          <meshBasicMaterial ref={meteorHeadRef} color="#fffcf2" transparent opacity={0} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.32, 12, 10]} />
          <meshBasicMaterial
            ref={meteorHaloRef}
            color="#ffe8b8"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh position={[3.8, 0, 0]}>
          <planeGeometry args={[7.6, 0.44]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            uniforms={meteorUniforms}
            vertexShader={METEOR_VERT}
            fragmentShader={METEOR_FRAG}
          />
        </mesh>
      </group>

      {/* Natural sunset -> moonlight directional & hemisphere illumination */}
      <hemisphereLight ref={hemiLightRef} args={['#f5b088', '#3b2028', 0.72]} />
      <directionalLight
        ref={sunLightRef}
        position={[4, 5.5, 14]}
        intensity={1.45}
        color="#ffbe82"
      />
      {/* Gentle soft key/rim light keeping Mark & Milly's faces & side hug softly lit */}
      <pointLight
        ref={rimLightRef}
        position={[0, 2.6, -1.2]}
        color="#ffd9b3"
        intensity={0.85}
        distance={10}
        decay={2}
      />

      {/* Scenic stone cliffside overlook promenade */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2.5]} receiveShadow>
        <planeGeometry args={[26, 15]} />
        <meshStandardMaterial color="#342830" roughness={0.78} metalness={0.08} />
      </mesh>
      {/* Subtle carved warm sandstone border strip at cliff edge */}
      <mesh position={[0, 0.02, 4.85]}>
        <boxGeometry args={[26, 0.05, 0.45]} />
        <meshStandardMaterial color="#58464c" roughness={0.72} />
      </mesh>
      {/* Low solid stone cliff parapet wall so no distant lights ever peek beneath the rail */}
      <mesh position={[0, 0.42, 4.9]} receiveShadow>
        <boxGeometry args={[26, 0.84, 0.22]} />
        <meshStandardMaterial color="#2a2026" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.88, 4.9]}>
        <boxGeometry args={[26, 0.08, 0.28]} />
        <meshStandardMaterial color="#9e8249" roughness={0.42} metalness={0.65} />
      </mesh>

      {/* Subtle warm cliffside lantern sconces far to the sides */}
      {[-4.2, 4.2].map((x) => (
        <group key={x} position={[x, 1.02, 4.9]}>
          <mesh>
            <cylinderGeometry args={[0.07, 0.09, 0.22, 8]} />
            <meshStandardMaterial color="#8f723b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <meshStandardMaterial
              color="#ffe5b4"
              emissive="#ffba66"
              emissiveIntensity={1.2}
            />
          </mesh>
          <pointLight color="#ffc680" intensity={0.7} distance={5} decay={2} />
        </group>
      ))}

      {/* Vast calm shadowed valley floor far beneath the overlook */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.6, 38]}>
        <planeGeometry args={[160, 90]} />
        <meshStandardMaterial color="#100f1c" roughness={0.95} />
      </mesh>

      {/* Distant warm valley/hillside lights nestled cleanly behind the parapet along the horizon */}
      <points geometry={cityGeo}>
        <pointsMaterial
          ref={cityMatRef}
          color="#ffd79c"
          size={0.22}
          transparent
          opacity={0}
          depthWrite={false}
        />
      </points>

      {/* Layered atmospheric mountain ridges framing the horizon */}
      {ridges.map((r, i) => (
        <mesh key={i} position={[0, r.y, r.z]} scale={[r.sx, r.sy, 8]}>
          <coneGeometry args={[1, 1, 5]} />
          <meshBasicMaterial color={r.col} />
        </mesh>
      ))}
    </group>
  );
};
