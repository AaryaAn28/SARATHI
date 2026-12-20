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
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      float fbm5(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          v += a * noise2(p);
          p = rot * p * 2.04 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float up = clamp(dir.y, 0.0, 1.0);
        // Vivid Azure/Cobalt sky curve rising crisply right from city horizon
        vec3 sky = mix(uSkyHorizon, uSkyMid, pow(up, 0.25));
        sky = mix(sky, uSkyTop, smoothstep(0.08, 0.68, up));

        // Mie forward scattering & bright solar glow (subdued cleanly in heavy storms)
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        sky += uSunColor * (pow(sunDot, 12.0) * 0.28 + pow(sunDot, 96.0) * 0.68) * (1.0 - clamp(uStorm, 0.0, 1.0));

        // Multi-layer Volumetric Billowy Cumulus + High Cirrus Streaks
        if (dir.y > 0.015) {
          vec2 drift = vec2(uTime * 0.0085, uTime * 0.0038);
          vec2 projUV = dir.xz / (dir.y + 0.22);
          float warpX = fbm5(projUV * 0.42 + drift * 0.7);
          float warpY = fbm5(projUV * 0.42 + vec2(5.2, 1.3) - drift * 0.5);
          vec2 uvCumulus = projUV * 0.62 + vec2(warpX, warpY) * 0.36 + drift;
          float baseN = fbm5(uvCumulus);
          float tuftN = fbm5(uvCumulus * 2.35 - vec2(uTime * 0.004, 0.0));
          float billow = baseN * 0.72 + tuftN * 0.28;

          float loEdge = mix(0.50, 0.16, clamp(uStorm, 0.0, 1.0));
          float hiEdge = mix(0.76, 0.56, clamp(uStorm, 0.0, 1.0));
          float density = smoothstep(loEdge, hiEdge, billow);

          // Self-shadowed bottom bellies & crisp silver-lining solar rims
          float lightSample = fbm5(uvCumulus + normalize(uSunDir).xz * 0.09);
          float bevel = clamp(1.18 - smoothstep(0.28, 0.85, baseN * 0.55 + lightSample * 0.45), 0.12, 1.0);
          float silverRim = pow(sunDot, 4.5) * (1.0 - density * 0.42) * 0.55 * (1.0 - uStorm * 0.75);
          vec3 cloudCol = mix(uCloudShadow, uCloudLight, clamp(bevel + silverRim, 0.0, 1.0));

          // Soft high-altitude wispy cirrus layer on clear skies
          float cirrusN = fbm5(projUV * vec2(1.45, 0.35) + drift * 1.4);
          float cirrusAlpha = smoothstep(0.58, 0.86, cirrusN) * 0.28 * (1.0 - uStorm) * smoothstep(0.05, 0.35, dir.y);
          sky = mix(sky, mix(uCloudLight, uSkyHorizon, 0.22), cirrusAlpha * 0.55);

          float horizonFade = smoothstep(0.015, 0.20, dir.y);
          sky = mix(sky, cloudCol, density * horizonFade * mix(0.92, 0.98, clamp(uStorm, 0.0, 1.0)));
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
        vec3 n = normalize(vec3(h0 - hx, eps * 1.8, h0 - hz));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.2);
        vec3 refl = reflect(-v, n);
        float sunSpec = pow(max(0.0, dot(refl, normalize(uSunDir))), 72.0);
        vec3 deepWater = vec3(0.03, 0.21, 0.30);
        vec3 bankWater = vec3(0.08, 0.36, 0.42);
        // Smooth bank fade from center U=0.5 out toward edges U=0/1 (when UV.x is bank cross-coord)
        float bankT = clamp(abs(vUv.x - 0.5) * 2.0, 0.0, 1.0);
        vec3 baseCol = mix(deepWater, bankWater, bankT * 0.65);
        vec3 col = mix(baseCol, uSkyHorizon, fresnel * 0.62) + vec3(1.0, 0.90, 0.72) * sunSpec * 0.75;
        float bankFade = 1.0 - smoothstep(0.76, 1.0, bankT);
        float alpha = clamp(0.86 * bankFade + fresnel * 0.12, 0.18, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
