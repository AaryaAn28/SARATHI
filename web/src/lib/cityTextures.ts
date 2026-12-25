import * as THREE from 'three';

/**
 * Procedural Canvas PBR textures for CASCADETWIN's WebGL 3D City Studio:
 *   - Twilight gradient atmospheric sky dome
 *   - Tileable rain-slick asphalt map + puddle roughness map with dashed yellow road centerline
 *   - Scrolling seamless water ripple normal map for rivers & flood inundation
 *   - Concrete & soil micro-grain terrain detail map
 */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

const _texCache = new Map<string, THREE.Texture>();

export function loadScannedPbrTexture(
  url: string,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  onReady?: (tex: THREE.Texture) => void,
): THREE.Texture {
  const cacheKey = `${url}::${repeatX}x${repeatY}::${isColor}`;
  const existing = _texCache.get(cacheKey);
  if (existing) {
    if (onReady && existing.image) onReady(existing);
    return existing;
  }
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, (loaded) => {
    loaded.needsUpdate = true;
    onReady?.(loaded);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 16;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  _texCache.set(cacheKey, tex);
  return tex;
}

export function loadRealSkyTexture(
  isLight: boolean,
  onReady: (tex: THREE.Texture) => void,
): THREE.Texture {
  const url = isLight
    ? '/assets/textures/kloofendal_48d_partly_cloudy_puresky_env.jpg'
    : '/assets/textures/kloppenheim_06_puresky_env.jpg';
  const loader = new THREE.TextureLoader();
  const tex = loader.load(url, (loaded) => {
    loaded.mapping = THREE.EquirectangularReflectionMapping;
    loaded.colorSpace = THREE.SRGBColorSpace;
    loaded.needsUpdate = true;
    onReady(loaded);
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function loadRealTerrainTextures(): { map: THREE.Texture; normalMap: THREE.Texture } {
  return {
    map: loadScannedPbrTexture('/assets/textures/terrain_grass_diffuse.jpg', 20, 20, true),
    normalMap: loadScannedPbrTexture('/assets/textures/terrain_grass_normal.png', 20, 20, false),
  };
}

export function loadRealAsphaltTextures(): {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
} {
  return {
    map: loadScannedPbrTexture('/assets/textures/road_marked_diffuse.jpg', 1, 1, true),
    normalMap: loadScannedPbrTexture('/assets/textures/asphalt_normal.png', 1, 1, false),
    roughnessMap: loadScannedPbrTexture('/assets/textures/asphalt_rough.jpg', 1, 1, false),
  };
}

export function createRoadHeightMapTexture(): THREE.CanvasTexture {
  const key = '__proc_road_height_v1';
  const existing = _texCache.get(key) as THREE.CanvasTexture | undefined;
  if (existing) return existing;
  const [c, ctx] = makeCanvas(256, 256);
  const img = ctx.createImageData(256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const grain = Math.sin(u * 19 + v * 7) * 0.25 + Math.cos(u * 29 - v * 23) * 0.22 + Math.sin(u * 41 + v * 37) * 0.14;
      const rut = Math.cos(u * 2.0) * 0.18;
      const h = Math.max(0, Math.min(255, Math.round((0.55 + grain * 0.35 + rut * 0.2) * 255)));
      const idx = (y * 256 + x) * 4;
      d[idx] = h;
      d[idx + 1] = h;
      d[idx + 2] = h;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  _texCache.set(key, tex);
  return tex;
}

export function createPorosityWoodPbrTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const key = '__proc_wood_pbr_v1';
  const existingMap = _texCache.get(`${key}:map`) as THREE.CanvasTexture | undefined;
  if (existingMap) {
    return {
      map: existingMap,
      normalMap: _texCache.get(`${key}:norm`) as THREE.CanvasTexture,
      roughnessMap: _texCache.get(`${key}:rough`) as THREE.CanvasTexture,
    };
  }
  const [c, ctx] = makeCanvas(256, 256);
  const [nc, nctx] = makeCanvas(256, 256);
  const [rc, rctx] = makeCanvas(256, 256);
  const imgD = ctx.createImageData(256, 256);
  const imgN = nctx.createImageData(256, 256);
  const imgR = rctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const plankRow = Math.floor(y / 32);
      const plankLocal = y % 32;
      const seamY = plankLocal < 2 ? 0.25 : 1.0;
      const grain = Math.sin(x * 0.12 + plankRow * 4.7 + Math.sin(y * 0.45) * 1.4) * 0.5 + 0.5;
      const fine = Math.sin(x * 0.75 + y * 0.22 + plankRow * 2.1) * 0.5 + 0.5;
      const shade = (0.72 + grain * 0.22 + fine * 0.12) * seamY;
      const i = (y * 256 + x) * 4;
      imgD.data[i] = Math.min(255, Math.round(142 * shade));
      imgD.data[i + 1] = Math.min(255, Math.round(98 * shade));
      imgD.data[i + 2] = Math.min(255, Math.round(62 * shade));
      imgD.data[i + 3] = 255;

      const gx = Math.cos(x * 0.12 + plankRow * 4.7) * 28;
      const gy = plankLocal < 2 ? -95 : (fine - 0.5) * 24;
      imgN.data[i] = Math.max(0, Math.min(255, Math.round(128 + gx)));
      imgN.data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + gy)));
      imgN.data[i + 2] = 235;
      imgN.data[i + 3] = 255;

      const rVal = Math.max(45, Math.min(240, Math.round((0.52 + (1 - grain) * 0.28 + (1 - seamY) * 0.35) * 255)));
      imgR.data[i] = rVal;
      imgR.data[i + 1] = rVal;
      imgR.data[i + 2] = rVal;
      imgR.data[i + 3] = 255;
    }
  }
  ctx.putImageData(imgD, 0, 0);
  nctx.putImageData(imgN, 0, 0);
  rctx.putImageData(imgR, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 14);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 14);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 14);
  _texCache.set(`${key}:map`, map);
  _texCache.set(`${key}:norm`, normalMap);
  _texCache.set(`${key}:rough`, roughnessMap);
  return { map, normalMap, roughnessMap };
}

export function createPhotoscannedRockPbrTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const key = '__proc_rock_pbr_v1';
  const existingMap = _texCache.get(`${key}:map`) as THREE.CanvasTexture | undefined;
  if (existingMap) {
    return {
      map: existingMap,
      normalMap: _texCache.get(`${key}:norm`) as THREE.CanvasTexture,
      roughnessMap: _texCache.get(`${key}:rough`) as THREE.CanvasTexture,
    };
  }
  const [c, ctx] = makeCanvas(256, 256);
  const [nc, nctx] = makeCanvas(256, 256);
  const [rc, rctx] = makeCanvas(256, 256);
  const imgD = ctx.createImageData(256, 256);
  const imgN = nctx.createImageData(256, 256);
  const imgR = rctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const n1 = Math.sin(u * 5 + v * 3) * Math.cos(u * 4 - v * 6);
      const n2 = Math.sin(u * 13 - v * 11) * 0.45 + Math.cos(u * 19 + v * 17) * 0.3;
      const moss = Math.max(0, Math.sin(u * 3 + 1.2) * Math.cos(v * 2 - 0.5) - 0.35);
      const base = 0.46 + n1 * 0.14 + n2 * 0.1;
      const i = (y * 256 + x) * 4;
      imgD.data[i] = Math.max(25, Math.min(245, Math.round((base * 145) * (1 - moss * 0.35) + moss * 68)));
      imgD.data[i + 1] = Math.max(25, Math.min(245, Math.round((base * 138) * (1 - moss * 0.15) + moss * 115)));
      imgD.data[i + 2] = Math.max(25, Math.min(245, Math.round((base * 128) * (1 - moss * 0.45) + moss * 48)));
      imgD.data[i + 3] = 255;

      imgN.data[i] = Math.max(0, Math.min(255, Math.round(128 + n2 * 70)));
      imgN.data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + n1 * 70)));
      imgN.data[i + 2] = 225;
      imgN.data[i + 3] = 255;

      const rv = Math.max(90, Math.min(245, Math.round((0.76 - n1 * 0.14 + moss * 0.14) * 255)));
      imgR.data[i] = rv;
      imgR.data[i + 1] = rv;
      imgR.data[i + 2] = rv;
      imgR.data[i + 3] = 255;
    }
  }
  ctx.putImageData(imgD, 0, 0);
  nctx.putImageData(imgN, 0, 0);
  rctx.putImageData(imgR, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  _texCache.set(`${key}:map`, map);
  _texCache.set(`${key}:norm`, normalMap);
  _texCache.set(`${key}:rough`, roughnessMap);
  return { map, normalMap, roughnessMap };
}

export function createTwilightSkyTexture(isLight: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (isLight) {
    grad.addColorStop(0.0, '#4f92ce');
    grad.addColorStop(0.45, '#99cae9');
    grad.addColorStop(0.78, '#e8eef5');
    grad.addColorStop(0.92, '#fce7c8');
    grad.addColorStop(1.0, '#d7e2ec');
  } else {
    // Rich luminous sunset-twilight sky instead of pitch-black background!
    grad.addColorStop(0.0, '#102242');
    grad.addColorStop(0.38, '#1f3b64');
    grad.addColorStop(0.68, '#3f5d84');
    grad.addColorStop(0.86, '#a47052');
    grad.addColorStop(0.94, '#e09a56');
    grad.addColorStop(1.0, '#2a3d56');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSunHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
  g.addColorStop(0.14, 'rgba(255, 234, 178, 0.92)');
  g.addColorStop(0.32, 'rgba(255, 196, 108, 0.45)');
  g.addColorStop(0.62, 'rgba(245, 148, 72, 0.14)');
  g.addColorStop(1.0, 'rgba(240, 120, 50, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAsphaltTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle aggregate speckles
  for (let i = 0; i < 3600; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.23) % 1;
    const px = Math.abs(x) * 256;
    const py = Math.abs(y) * 256;
    const v = 20 + (i % 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(px, py, 2, 2);
  }
  // Subtle dashed yellow lane divider down center (U = 0.5)
  ctx.fillStyle = 'rgba(215, 172, 68, 0.72)';
  for (let dy = 12; dy < 256; dy += 44) {
    ctx.fillRect(126, dy, 4, 22);
  }

  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#9c9c9c';
  rctx.fillRect(0, 0, 256, 256);
  // Dark low-roughness rain-puddle patches
  for (let i = 0; i < 18; i++) {
    const px = ((i * 67) % 210) + 20;
    const py = ((i * 97) % 210) + 20;
    const g = rctx.createRadialGradient(px, py, 4, px, py, 32);
    g.addColorStop(0, '#181818');
    g.addColorStop(1, 'rgba(156,156,156,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(px, py, 32, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap };
}

export function createWaterRippleNormalMap(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const dx =
        Math.cos(u * 4 + v * 2) * 0.35 +
        Math.cos(u * 9 - v * 5) * 0.25 +
        Math.sin(u * 14 + v * 11) * 0.12;
      const dy =
        Math.sin(v * 5 - u * 2) * 0.35 +
        Math.cos(v * 8 + u * 6) * 0.25 +
        Math.cos(u * 13 - v * 10) * 0.12;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((dx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      d[idx + 2] = 228;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

export function createTerrainMicroDetailTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const px = Math.abs((Math.sin(i * 41.3) * 9137.4) % 1) * 256;
    const py = Math.abs((Math.sin(i * 19.7) * 5123.8) % 1) * 256;
    const shade = 188 + (i % 60);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(px, py, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

export function createFresnelShieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0x10f5a6) },
      uGold: { value: new THREE.Color(0xe5c97b) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uGold;
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float fresnel = pow(1.0 - max(0.0, abs(dot(normalize(vNormalW), normalize(vViewDir)))), 2.3);
        float scan = 0.5 + 0.5 * sin(vLocalPos.y * 5.0 - uTime * 3.0);
        vec3 col = mix(uColor, uGold, scan * 0.35 + fresnel * 0.25);
        float alpha = clamp(fresnel * 0.72 + scan * 0.08, 0.03, 0.82);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createAtmosphericCloudSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-145, 86, -280).normalize() },
      uSkyTop: { value: new THREE.Color(0x09479e) },
      uSkyMid: { value: new THREE.Color(0x2b84ea) },
      uSkyHorizon: { value: new THREE.Color(0x82c7fc) },
      uSunColor: { value: new THREE.Color(0xfff1c9) },
      uCloudLight: { value: new THREE.Color(0xffffff) },
      uCloudShadow: { value: new THREE.Color(0x6387b8) },
      uStorm: { value: 0.0 },
      uLightningGlow: { value: 0.0 },
      uRaySteps: { value: 8.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLight;
      uniform vec3 uCloudShadow;
      uniform float uStorm;
      uniform float uLightningGlow;
      uniform float uRaySteps;
      varying vec3 vWorldDir;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
              mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
              mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(11.3, 5.7, 17.9);
          a *= 0.48;
        }
        return v;
      }

      // Henyey-Greenstein solar forward scattering phase for silver-lining glow
      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159 * pow(max(0.05, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
      }

      float sampleCloudDensity(vec3 p, float heightFrac) {
        vec3 windP = p * vec3(0.45, 0.85, 0.45) + vec3(uTime * 0.032, 0.0, uTime * 0.014);
        float base = fbm3(windP);
        // Sculpted cumulus slab profile: flat cloud base + billowing dome tops
        float slab = smoothstep(0.0, 0.22, heightFrac) * (1.0 - smoothstep(0.42, 1.0, heightFrac));
        float coverage = mix(0.48, 0.16, clamp(uStorm, 0.0, 1.0));
        float detail = fbm3(windP * 2.4 - vec3(0.0, uTime * 0.01, 0.0)) * 0.28;
        return clamp((base * slab - coverage + detail * 0.32) * mix(2.2, 3.1, uStorm), 0.0, 1.0);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float up = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uSkyHorizon, uSkyMid, pow(up, 0.26));
        sky = mix(sky, uSkyTop, smoothstep(0.08, 0.68, up));

        float sunDot = max(0.0, dot(dir, sunDir));
        sky += uSunColor * (pow(sunDot, 10.0) * 0.26 + pow(sunDot, 84.0) * 0.72) * (1.0 - clamp(uStorm, 0.0, 1.0));

        // Raymarched Volumetric Cloud Slab (3D thickness, Beer-Lambert optical absorption, silver lining & anvil darkening)
        if (dir.y > 0.018) {
          float slabLow = 1.6;
          float slabHigh = 3.4;
          float tMin = slabLow / max(0.04, dir.y);
          float tMax = slabHigh / max(0.04, dir.y);
          float steps = clamp(uRaySteps, 4.0, 10.0);
          float dtRay = min(4.0, (tMax - tMin) / steps);
          float phaseHG = mix(hgPhase(dot(dir, sunDir), 0.56), hgPhase(dot(dir, sunDir), -0.25), 0.32);

          vec3 accumLight = vec3(0.0);
          float transmittance = 1.0;

          for (int i = 0; i < 8; i++) {
            if (float(i) >= steps || transmittance < 0.04) break;
            float tRay = tMin + (float(i) + 0.5) * dtRay;
            vec3 sampleP = dir * tRay;
            float hFrac = clamp((sampleP.y - slabLow) / (slabHigh - slabLow), 0.0, 1.0);
            float dens = sampleCloudDensity(sampleP, hFrac);
            if (dens > 0.01) {
              // Single directional sun-march occlusion sample for thick self-shadowing bellies
              float lightOccl = sampleCloudDensity(sampleP + sunDir * 0.55, clamp(hFrac + 0.28, 0.0, 1.0));
              float lightTrans = exp(-lightOccl * mix(1.9, 3.2, uStorm));
              float powder = 1.0 - exp(-dens * 2.4);
              vec3 directScatter = uCloudLight * lightTrans * (0.65 + phaseHG * 0.95) * (1.0 - uStorm * 0.55);
              vec3 lightningBoost = vec3(0.68, 0.88, 1.0) * uLightningGlow * (0.55 + 0.45 * (1.0 - hFrac));
              vec3 ambientScatter = mix(uCloudShadow, uCloudLight * 0.52, hFrac * 0.72) + lightningBoost;
              vec3 sampleCol = ambientScatter + directScatter * mix(0.95, 1.35, powder);

              float stepAlpha = clamp(dens * dtRay * 0.48, 0.0, 0.85);
              accumLight += transmittance * sampleCol * stepAlpha;
              transmittance *= (1.0 - stepAlpha);
            }
          }

          float horizonFade = smoothstep(0.018, 0.16, dir.y);
          vec3 cloudFinal = accumLight + sky * transmittance;
          sky = mix(sky, cloudFinal, horizonFade);
        }
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

export function createProceduralBuildingFacadeTexture(variant: 'res' | 'comm' | 'civic'): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const [ec, ectx] = makeCanvas(size, size);

  ctx.fillStyle = variant === 'comm' ? '#243547' : variant === 'civic' ? '#9e624e' : '#8d8070';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  const cols = 8;
  const rows = 8;
  const cw = size / cols;
  const ch = size / rows;
  for (let r = 0; r < rows; r++) {
    // Architectural horizontal spandrel slab band
    ctx.fillStyle = variant === 'comm' ? '#1b2634' : '#655c52';
    ctx.fillRect(0, r * ch, size, 5);
    for (let col = 0; col < cols; col++) {
      const x = col * cw + 4;
      const y = r * ch + 7;
      const w = cw - 8;
      const h = ch - 10;
      const litSeed = Math.abs(Math.sin(r * 13.7 + col * 29.3));
      if (litSeed > 0.56) {
        ctx.fillStyle = variant === 'comm' ? '#d4c398' : '#e6bf78';
        ectx.fillStyle = variant === 'comm' ? '#7a6845' : '#9c7838';
      } else {
        ctx.fillStyle = variant === 'comm' ? '#132232' : '#252f3a';
        ectx.fillStyle = '#05070a';
      }
      ctx.fillRect(x, y, w, h);
      ectx.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

export function createRiverWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-145, 86, -280).normalize() },
      uSkyHorizon: { value: new THREE.Color(0x9ac5dc) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyHorizon;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float waveHeight(vec2 p, float t) {
        return sin(p.x * 1.6 + t * 2.1) * cos(p.y * 1.4 - t * 1.7) * 0.25
             + sin(p.x * 3.7 - p.y * 2.9 + t * 3.2) * 0.12
             + cos(p.x * 7.3 + p.y * 6.1 - t * 4.5) * 0.05;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.08;
        float h0 = waveHeight(p, uTime);
        float hx = waveHeight(p + vec2(eps, 0.0), uTime);
        float hz = waveHeight(p + vec2(0.0, eps), uTime);
        // Jacobian crest pinch + shoreline curvature detection
        float jRatio = clamp((h0 * 2.0 - hx - hz) * 14.0, -1.0, 1.0);
        vec3 n = normalize(vec3(h0 - hx, eps * 1.65, h0 - hz));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.2);
        vec3 refl = reflect(-v, n);
        float sunSpec = pow(max(0.0, dot(refl, normalize(uSunDir))), 86.0);
        // Beer-Lambert optical depth absorption: clear warm shallow bank revealing submerged riverbed -> deep pelagic channel
        float bankT = clamp(abs(vUv.x - 0.5) * 2.0, 0.0, 1.0);
        float estDepthM = mix(3.4, 0.25, bankT * bankT);
        vec3 absorption = exp(-estDepthM * vec3(0.55, 0.17, 0.11));
        vec3 riverBedCol = vec3(0.42, 0.36, 0.24);
        vec3 pelagicCol = vec3(0.015, 0.18, 0.29);
        vec3 waterCol = mix(pelagicCol, riverBedCol * absorption + vec3(0.04, 0.28, 0.34), clamp(absorption.g * 0.72, 0.0, 0.85));
        float jacobianFoam = smoothstep(0.18, 0.65, jRatio + bankT * 0.38) * 0.55;
        vec3 col = mix(waterCol, uSkyHorizon, fresnel * 0.66) + vec3(1.0, 0.91, 0.74) * sunSpec * 0.82;
        col = mix(col, vec3(0.92, 0.97, 1.0), clamp(jacobianFoam, 0.0, 0.72));
        float bankFade = 1.0 - smoothstep(0.76, 1.0, bankT);
        float alpha = clamp(mix(0.94, 0.68, bankT) * bankFade + fresnel * 0.12 + jacobianFoam * 0.18, 0.20, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
