---
name: 3d-model-skill
description: >-
  Comprehensive 3D Graphics, Shader, Physics, Procedural Geometry & Rendering Realism Skill
  (paired companion to the Master Website Skill). Always activate and apply these 22
  production 3D rendering, PBR material, ocean/atmosphere simulation, fracture, instancing,
  and articulated animation techniques whenever building, upgrading, or reviewing any 3D model
  or interactive WebGL / Three.js / Blender scene.
---

# 3D Model Skill — 22-Point Realism, Shader & Simulation Standard

Whenever creating or upgrading any 3D scene, digital twin, vehicle, structure, maritime environment, landscape, or procedural Three.js / WebGL / Blender asset, apply ALL relevant techniques below instead of shipping flat primitive geometry or basic matte shaders. Adapt every technique naturally to the target scene's domain (cities, infrastructure, landscapes, vehicles, oceans, relief equipment, interiors, etc.).

---

## Checklist Overview (All 22 Techniques)

### Part I — Photorealistic Surfaces, Optics, Shadows & Atmospheric VFX
1. **Clearcoat Metallic-Flake Shader** — `MeshPhysicalMaterial` (`clearcoat: 1.0`, `clearcoatRoughness: 0.05–0.12`) layered with procedural high-frequency Voronoi/hash micro-flake normal perturbation and metallic sparkle glint for painted metals, vehicles, canopies, roofs, and industrial casings.
2. **Dynamic Real-Time Reflections** — Live `THREE.CubeCamera` (`WebGLCubeRenderTarget` with mipmaps) paired with `PMREMGenerator` / environment maps so glossy vehicles, glass towers, domes, and wet surfaces reflect real surrounding sky, lightning, structures, and terrain rather than static dead gray. Refresh periodically (`every ~30–60 frames` or on weather/theme state shifts), hiding self-meshes during capture to avoid WebGL feedback loops.
3. **Parallax Occlusion Mapping (POM)** — Tangent-space GLSL heightfield raymarching (`linear search + secant binary refinement + self-shadow horizon check`) using screen-space derivatives (`dFdx`/`dFdy`) to build orthonormal TBN matrices without extra vertex tangent buffers. Gives asphalt roads, brickwork, stone seawalls, wood planks, and terrain cliff faces deep 3D tactile bumps at minimal triangle cost.
4. **Leaf Translucency (Subsurface Scattering / SSS)** — Wrapped Lambertian diffuse + view-dependent backlit transmission (`pow(clamp(dot(-viewDir, sunDir), 0.0, 1.0), 2.5) * warmChlorophyllTint`) injected into instanced tree foliage, palm fronds, pine canopies, and green vegetation so sunlight glows warmly through leaves.
5. **Cascaded Shadow Maps (CSM)** — Three.js `CSM` (`three/examples/jsm/csm/CSM.js`, 2–3 frustum cascades with `CSM_FADE` blending and texel snapping) so close street-level props/vehicles have razor-sharp shadows while wide 1–2+ km terrain stays shadowed without shadow-acne or frustum clipping. **Important**: When materials use custom `onBeforeCompile` hooks, call `csm.setupMaterial(mat)` first and chain its saved `onBeforeCompile` callback inside your custom shader hook so CSM cascade uniforms and custom shaders both run!
6. **Interactive Ripple Simulation** — Multi-source damped wave heightfield (`cos(k*r - w*t) * exp(-damping)`) + surface-slope normal perturbation (`dH/dx, dH/dz`) triggered around moving vehicles in shallow water, rotor downwash, raindrop impacts, and floating hulls.
7. **Volumetric Smoke Plumes** — Soft-edged raymarched / layered FBM noise plumes (`mix(darkCore, lightPuff, fbm)` with spherical boundary falloff and wind shear drift) rising from damaged substations, exhausts, stacks, rubble, and emergency sites.
8. **Heat Haze Distortion** — Buoyant convective dual-octave sine/noise thermal distortion planes above fires, hot transformers, exhausts, and sun-baked asphalt bending optical sheen & shimmer cleanly in shader space.
9. **God Rays (Crepuscular Sunbeams)** — Sun-aligned additive volumetric Mie scattering shafts streaming diagonally from the solar azimuth through towers, ridges, and tree crowns, fading smoothly at grazing angles and dimming cleanly during storm overcast.
10. **Per-Object Motion Blur** — Velocity-tangent directional shader streaks & trailing motion blur shells scaled dynamically by real instantaneous speed (`speedMult`) on fast moving vehicles, aircraft rotors, and surging debris.

### Part II — Hydrodynamics, Volumetric Sky, GPU Scale, Destruction & Rigging
11. **Gerstner Waves** — Multi-octave trochoidal wave equations displacing `(x, y, z)` in both vertex height and horizontal crest pinching with exact analytical tangents/normals (`N = normalize(T x B)`).
12. **Physical Wave Buoyancy** — Multi-point probe sampling matching the exact Gerstner displacement field `(height, gradX, gradZ)` across craft bow/stern/port/starboard points to compute real-time heave, pitch, and roll for boats, pontoons, and floating debris so nothing clips blindly through waves.
13. **Jacobian Foam** — Analytical 2x2 horizontal warp Jacobian determinant (`J = Jxx * Jzz - Jxz * Jzx`) computed inside the water fragment/vertex shader plus shallow shore-depth breaking so crisp lacy foam forms organically on squeezed wave crests (`J < threshold`) and wave fronts.
14. **Porosity-Aware PBR Materials** — Full calibrated `map`, `normalMap`, `roughnessMap`, and `aoMap` across wood, concrete, stone, and terrain, plus wetness porosity physics (darkened diffuse albedo + compressed mirror-low roughness `~0.10` where soaked by rain or flood).
15. **Cloth Simulation** — Vertex-driven aerodynamic flutter, gravity catenary sag, and wind-gust pressure waves (`sin(u*freq - t*windSpeed) * pinWeight`) for emergency relief canopies, flags, windsocks, awnings, and sails reacting continuously to wind speed.
16. **GPU Instancing & Photoscanned Organic Geometry** — `THREE.InstancedMesh` matrices + per-instance color variation across trees, palms, pines, displaced multi-octave boulder rocks, buoys, and street furniture so thousands of rich meshes render in a handful of draw calls.
17. **Depth Absorption (Beer-Lambert Optical Attenuation)** — `vec3 transmittance = exp(-depth * vec3(0.45, 0.14, 0.08))` using exact `waterY - groundY` depth so shallow shores/riverbeds stay translucent revealing sand & stones while deeper channels shift naturally to emerald/pelagic navy.
18. **Raymarched Volumetric Clouds** — Multi-step volumetric raymarching (`6–8` steps along `rayDir` through cloud slab altitude) evaluating 3D FBM noise, Beer-powder light absorption, and Henyey-Greenstein solar forward scattering inside the sky dome for true 3D thickness, anvil storm bases, and luminous silver linings.
19. **GPU Particle Systems** — Zero-CPU-loop `BufferGeometry` + `ShaderMaterial` driving thousands of rain streaks, cyclone wind debris, sparks, and sea spray via modular wrapping (`mod(aOrigin + aVel * uTime, uBounds)`) directly in the vertex shader.
20. **Branched Fractal Lightning** — Recursive midpoint-displacement 3D geometry generator creating jagged main trunks plus secondary/tertiary forked branches with white-hot core + outer cyan corona synced with point-light spikes and sky cloud illumination.
21. **Voronoi Fracture Destruction** — Procedural Voronoi cell partitioning splitting structural shells/walls into irregular jagged rigid fragments that break apart radially with angular velocity, tilt, and rising dust/smoke upon collapse or high impact.
22. **Inverse Kinematics (IK) Articulated Rigging** — Analytical 2-bone cosine-law & 3D plane-aligned IK solver (`solveTwoBoneIK(root, target, l1, l2, pole)`) driving articulated mechanical arms, rescue cranes, and tentacle/boom rigs so multi-segment appendages track, reach, and grasp targets smoothly instead of staying rigid.

---

## Shader Composition & Performance Best Practices

- **Chaining `CSM` with custom `onBeforeCompile` hooks**:
  Always attach `csm.setupMaterial(mat)` first, then wrap the callback:
  ```ts
  csm.setupMaterial(mat);
  const csmCompile = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    csmCompile?.(shader, renderer);
    // Inject custom GLSL uniforms / #include replacements safely here
  };
  ```
- **Tangent-free POM (`dFdx`/`dFdy`)**: Compute cotangent frame in fragment shader using `dFdx(vWorldPos)` and `dFdx(vUv)` so procedural `PlaneGeometry` and extruded `BufferGeometry` surfaces work immediately without needing precomputed vertex tangent attributes.
- **No per-frame GPU buffer churn**: Use uniform-driven shaders for particles, clouds, Gerstner waves, ripples, and cloth instead of mutating large `Float32Array` position buffers on CPU inside `requestAnimationFrame`.
- **Single-pass + Mobile/Cloud awareness**: Keep `CubeCamera` at `128x128` updated on throttled cadence (`~45–90 frames`), `CSM` at `2–3` cascades (`512px` mobile / `1024px` desktop), and graceful fallbacks if any WebGL extension is constrained.
