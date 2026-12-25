import * as THREE from 'three';

/**
 * S.A.R.A.T.H.I 3D Realism Engine (`3d-model-skill`):
 * Shared GLSL injectors, Gerstner ocean + buoyancy + Jacobian foam + Beer-Lambert depth absorption,
 * Parallax Occlusion Mapping (POM), Clearcoat Flake shader, Leaf Translucency SSS, Volumetric Smoke,
 * Heat Haze distortion, God Rays, Cloth flutter, GPU particles, Fractal Lightning, Voronoi Fracture,
 * Per-Object Motion Blur trails, and Analytical Two-Bone Inverse Kinematics.
 */

export type ShaderHook = (shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) => void;

export function chainOnBeforeCompile(mat: THREE.Material, keyTag: string, hook: ShaderHook): void {
  const prevCompile = mat.onBeforeCompile;
  const prevKeyFn = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKeyFn ? prevKeyFn.call(mat) : ''}_${keyTag}`;
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer);
    hook(shader, renderer);
  };
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// 1. CLEARCOAT METALLIC-FLAKE SHADER (Vehicles, Helicopters & Glossy Towers)
// ---------------------------------------------------------------------------
export function applyClearcoatFlakeMaterial(
  srcMat: THREE.Material | undefined,
  envMapRef?: { value: THREE.Texture | null },
  timeUniform?: { value: number },
  isGlass = false,
): THREE.MeshPhysicalMaterial {
  const std = srcMat as THREE.MeshStandardMaterial | undefined;
  const pMat = new THREE.MeshPhysicalMaterial({
    color: std?.color ? std.color.clone() : new THREE.Color(0xcbd5e1),
    map: std?.map || null,
    roughness: isGlass ? 0.08 : 0.22,
    metalness: isGlass ? 0.15 : 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: isGlass ? 0.03 : 0.07,
    reflectivity: 1.0,
    ior: 1.52,
    envMap: envMapRef?.value || null,
    envMapIntensity: isGlass ? 1.85 : 1.55,
    transparent: isGlass,
    opacity: isGlass ? 0.78 : 1.0,
  });

  if (!isGlass) {
    chainOnBeforeCompile(pMat, 'sarathi_clearcoat_flake', (shader) => {
      shader.uniforms.uFlakeTime = timeUniform || { value: 0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFlakeWorldPos;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvFlakeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vFlakeWorldPos;
          float flakeHash(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float fCell = flakeHash(floor(vFlakeWorldPos * 26.0));
          float glint = smoothstep(0.86, 0.99, fCell);
          roughnessFactor = mix(roughnessFactor, 0.08, glint * 0.72);`,
        )
        .replace(
          '#include <dithering_fragment>',
          `float fSpark = flakeHash(floor(vFlakeWorldPos * 28.0));
          float fresSp = pow(1.0 - max(0.0, abs(normal.z)), 2.2);
          gl_FragColor.rgb += vec3(0.88, 0.94, 1.0) * smoothstep(0.91, 0.995, fSpark) * (0.14 + 0.32 * fresSp);
          #include <dithering_fragment>`,
        );
    });
  }
  return pMat;
}

// ---------------------------------------------------------------------------
// 3 & 14. PARALLAX OCCLUSION MAPPING (POM) + RAIN POROSITY WETNESS
// ---------------------------------------------------------------------------
export function injectParallaxOcclusionAndWetness(
  mat: THREE.MeshStandardMaterial,
  heightMap: THREE.Texture,
  wetnessUniform: { value: number },
  pomScale = 0.045,
): void {
  chainOnBeforeCompile(mat, `sarathi_pom_wet_${pomScale.toFixed(3)}`, (shader) => {
    shader.uniforms.uPomHeightMap = { value: heightMap };
    shader.uniforms.uPomScale = { value: pomScale };
    shader.uniforms.uWetPorosity = wetnessUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vPomWorldPos;\nvarying vec2 vPomUv;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPomWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPomUv = uv;',
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uPomHeightMap;
        uniform float uPomScale;
        uniform float uWetPorosity;
        varying vec3 vPomWorldPos;
        varying vec2 vPomUv;

        vec2 computePomUv(vec2 uvIn, vec3 worldPos, vec3 geomN) {
          vec3 V = normalize(cameraPosition - worldPos);
          vec3 dp1 = dFdx(worldPos);
          vec3 dp2 = dFdy(worldPos);
          vec2 duv1 = dFdx(uvIn);
          vec2 duv2 = dFdy(uvIn);
          float det = duv1.x * duv2.y - duv1.y * duv2.x;
          if (abs(det) < 1e-6) return uvIn;
          vec3 dp2perp = cross(dp2, geomN);
          vec3 dp1perp = cross(geomN, dp1);
          vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
          vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
          float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-6);
          T *= invmax;
          B *= invmax;
          vec3 viewTS = vec3(dot(V, T), dot(V, B), max(0.25, abs(dot(V, geomN))));
          vec2 maxOff = (viewTS.xy / viewTS.z) * uPomScale;
          const int STEPS = 7;
          float layerStep = 1.0 / float(STEPS);
          float curLayer = 0.0;
          vec2 dUv = maxOff / float(STEPS);
          vec2 curUv = uvIn;
          float curH = texture2D(uPomHeightMap, curUv).r;
          for (int i = 0; i < 7; i++) {
            if (curLayer >= curH) break;
            curUv -= dUv;
            curH = texture2D(uPomHeightMap, curUv).r;
            curLayer += layerStep;
          }
          vec2 prevUv = curUv + dUv;
          float afterD = curH - curLayer;
          float beforeD = texture2D(uPomHeightMap, prevUv).r - (curLayer - layerStep);
          float w = clamp(afterD / (afterD - beforeD + 1e-4), 0.0, 1.0);
          return mix(curUv, prevUv, w);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 pomUvShifted = computePomUv(vPomUv, vPomWorldPos, normalize(vNormal));
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, pomUvShifted );
          diffuseColor *= sampledDiffuseColor;
        #endif
        float pomRelief = texture2D(uPomHeightMap, pomUvShifted).r;
        float puddleMask = (1.0 - smoothstep(0.28, 0.58, pomRelief)) * clamp(uWetPorosity, 0.0, 1.0);
        diffuseColor.rgb *= mix(0.84 + 0.24 * pomRelief, 0.56, puddleMask * 0.78);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float wetH = texture2D(uPomHeightMap, vPomUv).r;
        float porePuddle = (1.0 - smoothstep(0.24, 0.56, wetH)) * clamp(uWetPorosity, 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.09, clamp(porePuddle * 0.92 + uWetPorosity * 0.22, 0.0, 0.92));`,
      );
  });
}

// ---------------------------------------------------------------------------
// 4. LEAF TRANSLUCENCY (BACKLIT FOLIAGE SUBSURFACE SCATTERING + WIND SWAY)
// ---------------------------------------------------------------------------
export function injectLeafTranslucencySSS(
  mat: THREE.MeshStandardMaterial,
  sunDirUniform: { value: THREE.Vector3 },
  timeUniform: { value: number },
  windUniform: { value: number },
): void {
  chainOnBeforeCompile(mat, 'sarathi_leaf_sss', (shader) => {
    shader.uniforms.uSunDirSSS = sunDirUniform;
    shader.uniforms.uLeafTime = timeUniform;
    shader.uniforms.uLeafWind = windUniform;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLeafTime;\nuniform float uLeafWind;\nvarying vec3 vLeafWorldPos;\nvarying float vLeafHeightFrac;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLeafHeightFrac = clamp((position.y) * 0.18, 0.0, 1.0);
        float swayAmp = (0.08 + uLeafWind * 0.42) * vLeafHeightFrac;
        transformed.x += sin(uLeafTime * (1.8 + uLeafWind * 2.5) + position.y * 0.6) * swayAmp;
        transformed.z += cos(uLeafTime * (1.5 + uLeafWind * 2.1) + position.x * 0.8) * swayAmp * 0.8;
        vec4 lfWp = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lfWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        vLeafWorldPos = lfWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDirSSS;\nvarying vec3 vLeafWorldPos;\nvarying float vLeafHeightFrac;')
      .replace(
        '#include <dithering_fragment>',
        `vec3 leafSun = normalize(uSunDirSSS);
        vec3 leafView = normalize(cameraPosition - vLeafWorldPos);
        float backlit = pow(clamp(dot(-leafView, leafSun), 0.0, 1.0), 2.6);
        float wrapLight = clamp(dot(normal, leafSun) * 0.5 + 0.5, 0.0, 1.0);
        vec3 sssTint = diffuseColor.rgb * vec3(1.18, 1.38, 0.42);
        gl_FragColor.rgb += sssTint * (backlit * 0.48 + wrapLight * 0.12) * (0.5 + 0.5 * vLeafHeightFrac);
        #include <dithering_fragment>`,
      );
  });
}

// ---------------------------------------------------------------------------
// 11, 12, 13, 17, 6. GERSTNER WAVES, BUOYANCY, JACOBIAN FOAM, DEPTH ABSORPTION & RIPPLES
// ---------------------------------------------------------------------------
export const GERSTNER_WAVES = [
  { dx: -0.92, dz: 0.38, amp: 1.05, wl: 46.0, steep: 0.42, speed: 1.45 },
  { dx: -0.68, dz: -0.73, amp: 0.62, wl: 26.0, steep: 0.36, speed: 1.85 },
  { dx: -0.35, dz: 0.94, amp: 0.34, wl: 14.5, steep: 0.28, speed: 2.35 },
  { dx: -0.98, dz: -0.18, amp: 0.22, wl: 8.8, steep: 0.24, speed: 2.85 },
];

export function evalGerstnerSurface(
  x: number,
  z: number,
  t: number,
  ampScale = 1.0,
): { height: number; normal: THREE.Vector3 } {
  let y = 0;
  let dYdx = 0;
  let dYdz = 0;
  for (const w of GERSTNER_WAVES) {
    const k = (Math.PI * 2) / w.wl;
    const a = w.amp * ampScale;
    const phase = k * (w.dx * x + w.dz * z) - t * w.speed;
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    y += a * s;
    dYdx += a * k * w.dx * c;
    dYdz += a * k * w.dz * c;
  }
  const normal = new THREE.Vector3(-dYdx, 1.0, -dYdz).normalize();
  return { height: y, normal };
}

export function sampleVesselBuoyancy(
  x: number,
  z: number,
  headingYaw: number,
  t: number,
  ampScale: number,
  halfLen = 4.2,
  halfWidth = 1.6,
): { heaveY: number; pitch: number; roll: number } {
  const fwdX = Math.cos(headingYaw);
  const fwdZ = -Math.sin(headingYaw);
  const rightX = -fwdZ;
  const rightZ = fwdX;
  const pBow = evalGerstnerSurface(x + fwdX * halfLen, z + fwdZ * halfLen, t, ampScale);
  const pStern = evalGerstnerSurface(x - fwdX * halfLen, z - fwdZ * halfLen, t, ampScale);
  const pPort = evalGerstnerSurface(x - rightX * halfWidth, z - rightZ * halfWidth, t, ampScale);
  const pStbd = evalGerstnerSurface(x + rightX * halfWidth, z + rightZ * halfWidth, t, ampScale);
  const heaveY = (pBow.height + pStern.height + pPort.height + pStbd.height) * 0.25;
  const pitch = Math.atan2(pBow.height - pStern.height, halfLen * 2);
  const roll = Math.atan2(pPort.height - pStbd.height, halfWidth * 2);
  return { heaveY, pitch, roll };
}

export function createGerstnerOceanMaterial(opts: {
  timeUniform: { value: number };
  sunDirUniform: { value: THREE.Vector3 };
  skyColorUniform: { value: THREE.Color };
  stormUniform: { value: number };
  ampScaleUniform: { value: number };
  rippleCentersUniform: { value: THREE.Vector4[] };
  shoreXStart: number;
  shoreDepthSlope: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: opts.timeUniform,
      uSunDir: opts.sunDirUniform,
      uSkyHorizon: opts.skyColorUniform,
      uStorm: opts.stormUniform,
      uAmpScale: opts.ampScaleUniform,
      uRipples: opts.rippleCentersUniform,
      uShoreX: { value: opts.shoreXStart },
      uDepthSlope: { value: opts.shoreDepthSlope },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uAmpScale;
      uniform float uShoreX;
      uniform float uDepthSlope;
      varying vec3 vWorldPos;
      varying vec3 vGerstnerNormal;
      varying float vJacobian;
      varying float vWaterDepth;

      vec3 addGerstner(vec2 xz, vec2 dir, float amp, float wl, float steep, float spd, inout vec3 tang, inout vec3 binorm, inout float jXX, inout float jZZ, inout float jXZ) {
        float k = 6.2831853 / wl;
        float q = steep / (k * max(0.05, amp) * 4.0);
        float a = amp * uAmpScale;
        float ph = k * dot(dir, xz) - uTime * spd;
        float s = sin(ph);
        float c = cos(ph);
        tang += vec3(-q * dir.x * dir.x * (k * a) * s, dir.x * (k * a) * c, -q * dir.x * dir.y * (k * a) * s);
        binorm += vec3(-q * dir.x * dir.y * (k * a) * s, dir.y * (k * a) * c, -q * dir.y * dir.y * (k * a) * s);
        float kaS = k * q * a * s;
        jXX -= dir.x * dir.x * kaS;
        jZZ -= dir.y * dir.y * kaS;
        jXZ -= dir.x * dir.y * kaS;
        return vec3(q * a * dir.x * c, a * s, q * a * dir.y * c);
      }

      void main() {
        vec4 baseW = modelMatrix * vec4(position, 1.0);
        vec2 xz = baseW.xz;
        float shoreDepth = max(0.15, (xz.x - uShoreX) * uDepthSlope);
        float shallowAtten = smoothstep(0.0, 2.2, shoreDepth);
        vec3 tang = vec3(1.0, 0.0, 0.0);
        vec3 binorm = vec3(0.0, 0.0, 1.0);
        float jXX = 1.0, jZZ = 1.0, jXZ = 0.0;

        vec3 disp = vec3(0.0);
        disp += addGerstner(xz, normalize(vec2(-0.92, 0.38)), 1.05 * shallowAtten, 46.0, 0.42, 1.45, tang, binorm, jXX, jZZ, jXZ);
        disp += addGerstner(xz, normalize(vec2(-0.68, -0.73)), 0.62 * shallowAtten, 26.0, 0.36, 1.85, tang, binorm, jXX, jZZ, jXZ);
        disp += addGerstner(xz, normalize(vec2(-0.35, 0.94)), 0.34, 14.5, 0.28, 2.35, tang, binorm, jXX, jZZ, jXZ);
        disp += addGerstner(xz, normalize(vec2(-0.98, -0.18)), 0.22, 8.8, 0.24, 2.85, tang, binorm, jXX, jZZ, jXZ);

        vec3 finalWorld = baseW.xyz + disp;
        vWorldPos = finalWorld;
        vGerstnerNormal = normalize(cross(binorm, tang));
        vJacobian = jXX * jZZ - jXZ * jXZ;
        vWaterDepth = max(0.05, shoreDepth + disp.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(finalWorld, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyHorizon;
      uniform float uStorm;
      uniform vec4 uRipples[6];
      varying vec3 vWorldPos;
      varying vec3 vGerstnerNormal;
      varying float vJacobian;
      varying float vWaterDepth;

      void main() {
        vec3 n = normalize(vGerstnerNormal);
        // Interactive expanding concentric ripple normal perturbations around boats & impacts
        for (int i = 0; i < 6; i++) {
          vec4 rp = uRipples[i];
          if (rp.w > 0.01) {
            vec2 dVec = vWorldPos.xz - rp.xy;
            float dist = length(dVec) + 0.001;
            float ringWave = cos(dist * 0.95 - (uTime - rp.z) * 6.5) * exp(-dist * 0.065) * rp.w;
            vec2 dir2 = dVec / dist;
            n = normalize(n + vec3(dir2.x * ringWave * 0.28, 0.0, dir2.y * ringWave * 0.28));
          }
        }
        vec3 v = normalize(cameraPosition - vWorldPos);
        vec3 sDir = normalize(uSunDir);
        float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.6);
        vec3 refl = reflect(-v, n);
        float sunSpec = pow(max(0.0, dot(refl, sDir)), mix(110.0, 42.0, uStorm));

        // Beer-Lambert depth absorption revealing sandy shallow seabed while deep ocean shifts pelagic emerald-navy
        vec3 sigma = vec3(0.36, 0.11, 0.075);
        vec3 transmittance = exp(-vWaterDepth * sigma);
        vec3 sandFloorCol = vec3(0.86, 0.76, 0.52);
        vec3 deepOceanCol = mix(vec3(0.012, 0.16, 0.34), vec3(0.03, 0.11, 0.19), uStorm * 0.65);
        vec3 bodyCol = mix(deepOceanCol, sandFloorCol * transmittance + vec3(0.03, 0.36, 0.45), clamp(transmittance.g * 0.82, 0.0, 0.86));

        // Subsurface crest glow when waves catch sun + Jacobian determinant breaking whitecap foam
        float crestSSS = pow(max(0.0, dot(v, -sDir)), 3.0) * smoothstep(0.3, 1.4, vWorldPos.y);
        bodyCol += vec3(0.08, 0.55, 0.58) * crestSSS * 0.42;

        float jCrest = 1.0 - smoothstep(0.24, 0.72, vJacobian);
        float shoreBreak = (1.0 - smoothstep(0.15, 1.65, vWaterDepth)) * (0.5 + 0.5 * sin(vWorldPos.x * 0.7 - uTime * 3.4));
        float cellularPattern = 0.55 + 0.45 * sin(vWorldPos.x * 1.9 + uTime * 2.1) * cos(vWorldPos.z * 1.7 - uTime * 1.6);
        float foam = clamp((jCrest * 0.92 + shoreBreak * 0.65) * cellularPattern, 0.0, 1.0);

        vec3 col = mix(bodyCol, uSkyHorizon, fresnel * 0.72);
        col += vec3(1.0, 0.93, 0.78) * sunSpec * (1.0 - uStorm * 0.65);
        col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.88);
        float alpha = clamp(mix(0.45, 0.96, 1.0 - transmittance.r * 0.58) + foam * 0.25 + fresnel * 0.15, 0.28, 0.98);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 7 & 8. VOLUMETRIC FBM SMOKE + CONVECTIVE HEAT HAZE DISTORTION
// ---------------------------------------------------------------------------
export function createVolumetricSmokeMaterial(timeUniform: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
      uDarkColor: { value: new THREE.Color(0x1f242c) },
      uLightColor: { value: new THREE.Color(0x9ca3af) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Billboard cylindrical puff slightly facing camera while preserving vertical rise
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 worldCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float sx = length(vec3(modelMatrix[0][0], modelMatrix[0][1], modelMatrix[0][2]));
        float sy = length(vec3(modelMatrix[1][0], modelMatrix[1][1], modelMatrix[1][2]));
        vec3 wp = worldCenter + right * position.x * sx + up * position.y * sy;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDarkColor;
      uniform vec3 uLightColor;
      varying vec2 vUv;

      float h21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float n2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y);
      }
      float fbmS(vec2 p) {
        float v = 0.0; float a = 0.52;
        for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.1; a *= 0.48; }
        return v;
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float radial = length(vec2(p.x * (1.15 - vUv.y * 0.35), p.y * 0.88));
        float env = (1.0 - smoothstep(0.18, 0.95, radial)) * smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
        vec2 driftUv = vec2(vUv.x * 2.6 + sin(vUv.y * 3.0 - uTime * 1.4) * 0.18, vUv.y * 3.4 - uTime * 0.65);
        float dens = fbmS(driftUv) * 0.75 + fbmS(driftUv * 2.2 + 4.1) * 0.35;
        float plume = smoothstep(0.28, 0.78, dens * env + env * 0.25);
        vec3 col = mix(uDarkColor, uLightColor, clamp(vUv.y * 0.55 + dens * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col, plume * 0.74);
      }
    `,
  });
}

export function createHeatHazeMaterial(timeUniform: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: timeUniform,
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.x += sin(uv.y * 9.0 - uTime * 9.5) * 0.42 * uv.y;
        pos.z += cos(uv.y * 7.5 - uTime * 8.2) * 0.32 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float w1 = sin(vUv.y * 28.0 - uTime * 14.0 + sin(vUv.x * 16.0) * 1.8);
        float w2 = cos(vUv.y * 42.0 - uTime * 19.0 - cos(vUv.x * 22.0) * 1.5);
        float shimmer = smoothstep(0.2, 0.95, 0.5 + 0.35 * w1 + 0.25 * w2);
        float edge = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x)) * smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        vec3 warmCol = mix(vec3(1.0, 0.62, 0.22), vec3(0.95, 0.88, 0.72), vUv.y);
        gl_FragColor = vec4(warmCol, shimmer * edge * 0.26);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 9. GOD RAYS (VOLUMETRIC SUNBEAMS STREAMING THROUGH TREES & TOWERS)
// ---------------------------------------------------------------------------
export function createGodRayShaftMaterial(
  stormUniform: { value: number },
  timeUniform: { value: number },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uStorm: stormUniform,
      uTime: timeUniform,
      uBeamColor: { value: new THREE.Color(0xffe09e) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uStorm;
      uniform float uTime;
      uniform vec3 uBeamColor;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float facing = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.4);
        float verticalFade = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
        float streaks = 0.62 + 0.38 * sin(vUv.x * 25.13 + uTime * 0.35);
        float alpha = facing * verticalFade * streaks * 0.085 * (1.0 - clamp(uStorm, 0.0, 0.94));
        gl_FragColor = vec4(uBeamColor, alpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 10. PER-OBJECT MOTION BLUR STREAK RIBBON
// ---------------------------------------------------------------------------
export function createVehicleMotionTrailMaterial(colorHex = 0xe2e8f0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uSpeed: { value: 1.0 },
    },
    vertexShader: `
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.x *= mix(0.25, 1.45, clamp(uSpeed, 0.0, 1.3));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uSpeed;
      varying vec2 vUv;
      void main() {
        float along = smoothstep(0.0, 0.92, vUv.x);
        float across = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float a = (1.0 - along) * across * 0.34 * clamp(uSpeed, 0.0, 1.0);
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 14 & 16. PHOTOSCAN-STYLE ORGANIC DISPLACED ROCK BOULDER GEOMETRY
// ---------------------------------------------------------------------------
export function createPhotoscannedRockGeometry(seed = 17): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(1.0, 2);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f1 = Math.sin(x * 2.8 + seed) * Math.cos(z * 2.6 - seed * 0.5) * 0.24;
    const f2 = Math.sin(y * 4.7 + x * 3.1 + seed) * 0.14;
    const crag = 1.0 + f1 + f2;
    pos.setXYZ(i, x * crag * 1.18, y * crag * 0.72, z * crag);
  }
  geom.computeVertexNormals();
  return geom;
}

// ---------------------------------------------------------------------------
// 15. CLOTH SIMULATION SHADER (RELIEF TENTS, COASTAL FLAGS & WINDSOCKS)
// ---------------------------------------------------------------------------
export function createSimulatedClothMaterial(
  colorHex: number,
  timeUniform: { value: number },
  windSpeedUniform: { value: number },
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.68,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  chainOnBeforeCompile(mat, `sarathi_cloth_${colorHex}`, (shader) => {
    shader.uniforms.uClothTime = timeUniform;
    shader.uniforms.uClothWind = windSpeedUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uClothTime;\nuniform float uClothWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float pinWeight = clamp(uv.x, 0.0, 1.0);
        float wSpd = 3.2 + uClothWind * 14.0;
        float flutter = sin(uv.x * 7.5 - uClothTime * wSpd + uv.y * 2.4) * (0.14 + uClothWind * 0.85) * pinWeight;
        float snap = cos(uv.x * 13.0 - uClothTime * (wSpd * 1.55)) * (0.04 + uClothWind * 0.28) * pinWeight;
        transformed.z += flutter + snap;
        transformed.y -= (1.0 - uv.x * 0.35) * (0.15 * (1.0 - clamp(uClothWind, 0.0, 1.0))) * pinWeight;`,
      );
  });
  return mat;
}

// ---------------------------------------------------------------------------
// 19. GPU PARTICLES (ZERO-CPU-LOOP RAIN CURTAIN & CYCLONE WIND VORTEX)
// ---------------------------------------------------------------------------
export function createGpuRainParticleSystem(
  count: number,
  spanX: number,
  spanZ: number,
  timeUniform: { value: number },
  windUniform: { value: number },
): THREE.LineSegments {
  const pos = new Float32Array(count * 6);
  const seed = new Float32Array(count * 2 * 3); // (isTail, randPhase, randSpeed)
  for (let i = 0; i < count; i++) {
    const rx = (Math.random() - 0.5) * spanX * 1.25;
    const ry = Math.random() * 210;
    const rz = (Math.random() - 0.5) * spanZ * 1.25;
    const ph = Math.random() * 100.0;
    const spd = 0.85 + Math.random() * 0.38;
    const b = i * 6;
    pos[b] = rx;
    pos[b + 1] = ry;
    pos[b + 2] = rz;
    pos[b + 3] = rx;
    pos[b + 4] = ry;
    pos[b + 5] = rz;
    seed[b] = 0.0;
    seed[b + 1] = ph;
    seed[b + 2] = spd;
    seed[b + 3] = 1.0;
    seed[b + 4] = ph;
    seed[b + 5] = spd;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aParticleSeed', new THREE.BufferAttribute(seed, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: timeUniform,
      uWind: windUniform,
      uSpan: { value: new THREE.Vector2(spanX * 1.25, 210.0) },
      uColor: { value: new THREE.Color(0xd2ecff) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWind;
      uniform vec2 uSpan;
      attribute vec3 aParticleSeed;
      varying float vTail;
      void main() {
        float isTail = aParticleSeed.x;
        float ph = aParticleSeed.y;
        float spd = aParticleSeed.z;
        float tMove = (uTime + ph) * spd;
        float y = mod(position.y - tMove * mix(185.0, 245.0, uWind), uSpan.y) + 2.0;
        float x = mod(position.x - tMove * mix(38.0, 145.0, uWind) + uSpan.x * 0.5, uSpan.x) - uSpan.x * 0.5;
        vec3 p = vec3(x, y, position.z);
        if (isTail > 0.5) {
          p.x -= mix(2.2, 6.2, uWind);
          p.y -= mix(8.2, 11.8, uWind);
          p.z -= 0.9;
        }
        vTail = isTail;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vTail;
      void main() {
        gl_FragColor = vec4(uColor, mix(0.88, 0.32, vTail));
      }
    `,
  });
  return new THREE.LineSegments(geom, mat);
}

export function createGpuWindParticleSystem(
  count: number,
  spanX: number,
  spanZ: number,
  timeUniform: { value: number },
  windUniform: { value: number },
): THREE.LineSegments {
  const pos = new Float32Array(count * 6);
  const seed = new Float32Array(count * 2 * 3);
  for (let i = 0; i < count; i++) {
    const rx = (Math.random() - 0.5) * spanX * 1.2;
    const ry = 8.0 + Math.random() * 118.0;
    const rz = (Math.random() - 0.5) * spanZ * 1.2;
    const ph = Math.random() * 50.0;
    const spd = 0.8 + Math.random() * 0.5;
    const b = i * 6;
    pos[b] = rx;
    pos[b + 1] = ry;
    pos[b + 2] = rz;
    pos[b + 3] = rx;
    pos[b + 4] = ry;
    pos[b + 5] = rz;
    seed[b] = 0.0;
    seed[b + 1] = ph;
    seed[b + 2] = spd;
    seed[b + 3] = 1.0;
    seed[b + 4] = ph;
    seed[b + 5] = spd;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aParticleSeed', new THREE.BufferAttribute(seed, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: timeUniform,
      uWind: windUniform,
      uBounds: { value: new THREE.Vector2(spanX * 1.2, spanZ * 1.2) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWind;
      uniform vec2 uBounds;
      attribute vec3 aParticleSeed;
      varying float vTail;
      void main() {
        float isTail = aParticleSeed.x;
        float ph = aParticleSeed.y;
        float spd = aParticleSeed.z;
        float tM = (uTime + ph) * spd;
        float x = mod(position.x - tM * (220.0 + uWind * 140.0) + uBounds.x * 0.5, uBounds.x) - uBounds.x * 0.5;
        float z = mod(position.z + sin(tM * 2.4 + ph) * 32.0 + uBounds.y * 0.5, uBounds.y) - uBounds.y * 0.5;
        vec3 p = vec3(x, position.y + sin(tM * 4.0) * 1.6, z);
        if (isTail > 0.5) {
          p.x += 22.0;
          p.y += 1.2;
          p.z += cos(tM * 2.4 + ph) * 4.5;
        }
        vTail = isTail;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying float vTail;
      void main() {
        gl_FragColor = vec4(0.95, 0.98, 1.0, mix(0.84, 0.14, vTail));
      }
    `,
  });
  return new THREE.LineSegments(geom, mat);
}

// ---------------------------------------------------------------------------
// 20. BRANCHED FRACTAL LIGHTNING (MIDPOINT DISPLACEMENT + FORKS)
// ---------------------------------------------------------------------------
export function buildFractalLightningBolt(seedX: number, seedZ: number): THREE.Group {
  const bg = new THREE.Group();
  const mainPts: THREE.Vector3[] = [];
  const forkPaths: THREE.Vector3[][] = [];

  const subdivide = (a: THREE.Vector3, b: THREE.Vector3, disp: number, depth: number, out: THREE.Vector3[]) => {
    if (depth <= 0) {
      out.push(b);
      return;
    }
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.x += (Math.random() - 0.5) * disp;
    mid.z += (Math.random() - 0.5) * disp;
    mid.y += (Math.random() - 0.5) * disp * 0.25;
    if (depth >= 2 && Math.random() < 0.72) {
      const fEnd = mid.clone().add(new THREE.Vector3((Math.random() - 0.5) * disp * 2.2, -32 - Math.random() * 44, (Math.random() - 0.5) * disp * 2.0));
      const fPts = [mid.clone()];
      subdivide(mid, fEnd, disp * 0.52, depth - 1, fPts);
      forkPaths.push(fPts);
    }
    subdivide(a, mid, disp * 0.54, depth - 1, out);
    subdivide(mid, b, disp * 0.54, depth - 1, out);
  };

  const topP = new THREE.Vector3(seedX, 232, seedZ);
  const botP = new THREE.Vector3(seedX + (Math.random() - 0.5) * 44, 6, seedZ + (Math.random() - 0.5) * 38);
  mainPts.push(topP);
  subdivide(topP, botP, 48.0, 4, mainPts);

  const mainCurve = new THREE.CatmullRomCurve3(mainPts);
  bg.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(mainCurve, 34, 3.2, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 }),
    ),
  );
  bg.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(mainCurve, 40, 0.92, 5, false),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.99 }),
    ),
  );
  const forkMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.88 });
  for (const fp of forkPaths) {
    if (fp.length >= 2) {
      bg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(fp), forkMat));
    }
  }
  bg.visible = false;
  return bg;
}

// ---------------------------------------------------------------------------
// 21. VORONOI STRUCTURAL FRACTURE (JAGGED SEISMIC SLABS & WALL PLANKS)
// ---------------------------------------------------------------------------
export interface VoronoiFragmentAnim {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  velDir: THREE.Vector3;
  spinAxis: THREE.Vector3;
}

export function createVoronoiFracturedBuilding(
  cx: number,
  groundY: number,
  cz: number,
  w: number,
  h: number,
  seed: number,
  mat: THREE.Material,
): { group: THREE.Group; fragments: VoronoiFragmentAnim[] } {
  const group = new THREE.Group();
  const fragments: VoronoiFragmentAnim[] = [];
  const halfW = w * 0.5;
  const cellsX = 2;
  const cellsY = 3;
  const cellsZ = 2;

  for (let ix = 0; ix < cellsX; ix++) {
    for (let iy = 0; iy < cellsY; iy++) {
      for (let iz = 0; iz < cellsZ; iz++) {
        const sVal = Math.sin(seed * 17.3 + ix * 31.1 + iy * 19.7 + iz * 11.3);
        const cw = (halfW * (0.85 + Math.abs(sVal) * 0.35));
        const ch = (h / cellsY) * (0.85 + Math.abs(Math.cos(seed + iy * 7.1)) * 0.3);
        const cd = (halfW * (0.85 + Math.abs(Math.sin(seed + iz * 13.7)) * 0.35));
        const geom = new THREE.BoxGeometry(cw, ch, cd);
        // Warp Voronoi vertex planes slightly for organic fractured jagged concrete slabs
        const vp = geom.attributes.position as THREE.BufferAttribute;
        for (let vi = 0; vi < vp.count; vi++) {
          const jitter = Math.sin(vi * 4.3 + seed + iy * 2.1) * 0.18;
          vp.setX(vi, vp.getX(vi) * (1 + jitter));
          vp.setZ(vi, vp.getZ(vi) * (1 - jitter * 0.8));
        }
        geom.computeVertexNormals();
        const mesh = new THREE.Mesh(geom, mat);
        const lx = (ix - 0.5) * halfW;
        const ly = groundY + (iy + 0.5) * (h / cellsY);
        const lz = (iz - 0.5) * halfW;
        const basePos = new THREE.Vector3(cx + lx, ly, cz + lz);
        mesh.position.copy(basePos);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        const velDir = new THREE.Vector3(
          lx + (Math.sin(seed + ix * 5 + iz) * 0.6),
          0.18 + iy * 0.22,
          lz + (Math.cos(seed + iz * 7 + ix) * 0.6),
        ).normalize();
        const spinAxis = new THREE.Vector3(
          Math.sin(seed + iy * 3.1),
          Math.cos(seed + ix * 4.7) * 0.4,
          Math.cos(seed + iz * 2.9),
        ).normalize();
        fragments.push({ mesh, basePos, velDir, spinAxis });
      }
    }
  }
  return { group, fragments };
}

// ---------------------------------------------------------------------------
// 22. INVERSE KINEMATICS (2-BONE ANALYTICAL IK SOLVER FOR RESCUE CRANES)
// ---------------------------------------------------------------------------
export function solveTwoBoneIK(
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  len1: number,
  len2: number,
  poleOffset = new THREE.Vector3(0, 1, 0),
): { elbow: THREE.Vector3; wrist: THREE.Vector3 } {
  const toTarget = target.clone().sub(shoulder);
  const maxReach = Math.max(0.05, len1 + len2 - 0.08);
  const minReach = Math.abs(len1 - len2) + 0.08;
  const dist = Math.max(minReach, Math.min(maxReach, toTarget.length()));
  const dir = toTarget.lengthSq() > 1e-6 ? toTarget.normalize() : new THREE.Vector3(1, 0, 0);

  const cosA = THREE.MathUtils.clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1,
  );
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  // Orthonormal plane aligned with poleOffset (upward elbow hinge)
  const bendAxis = new THREE.Vector3().crossVectors(dir, poleOffset);
  if (bendAxis.lengthSq() < 1e-6) bendAxis.set(0, 0, 1);
  bendAxis.normalize();
  const upPerp = new THREE.Vector3().crossVectors(bendAxis, dir).normalize();

  const elbow = shoulder
    .clone()
    .addScaledVector(dir, len1 * cosA)
    .addScaledVector(upPerp, len1 * sinA);
  const wrist = shoulder.clone().addScaledVector(dir, dist);
  return { elbow, wrist };
}
