# S.A.R.A.T.H.I / CASCADETWIN — Complete System, Impact Model, Protection, 3D Architecture, Hardcoded-Data & Screenshot Audit Report

**Generated:** 2026-12-19  
**Live Prototype Server:** `http://127.0.0.1:8091`  
**Audit Coverage:** 9 Frontend Pages, 5 Studio Tabs, 2 Modals, Light & Dark Themes, Simple & Expert Modes, 34 Backend API Endpoints, Physics Cascade Engine, 8 ML Models (CUDA RTX 4050), HiGHS MILP Optimizer, Blender 4.5 RTX Stills + H.264 MP4 Video, and Three.js WebGL 3D Engine.  
**Captured Screenshots:** **44 verified live captures** (`1440x900`) stored locally in [`reports/screenshots/`](./screenshots/) (mirror copy inside artifact workspace `report_screenshots/`).  
**Google URL Hosting Status:** **Blocked pending Google Drive plugin authorization** (`gcloud` CLI absent, `list_plugin_accounts` empty; marketplace offers official `antigravity-plugins-official/plugin/gdrive`). No fabricated Google URLs have been inserted; every image table row below contains an explicit `[Pending Google Drive Upload]` slot ready to populate immediately once `Google Drive` is authorized.

---

## 1. Executive Summary — What Is Happening Across the Lab

**S.A.R.A.T.H.I / CASCADETWIN** is an interactive urban disaster resilience laboratory centered on **Bhubaneswar & Cuttack, Odisha** (plus custom user-uploaded GeoJSON/CSV sites and 1:1 OpenStreetMap neighborhood extractions). Rather than analyzing electricity, water, transport, telecom, or healthcare in isolation, the platform links real geospatial terrain, hydrology, population exposure, and infrastructure footprints to a deterministic **multi-layer causal cascade engine**, **graph & ensemble AI risk forecasters**, an **exact 0-1 Mixed-Integer Linear Programming (MILP) defense optimizer**, and dual **WebGL + Blender 4.5 RTX** 3D visualization.

### Console, API, & Test Verification Health (Measured Live)
- **Automated Test Suite (`pytest -v tests/test_cascadetwin.py`)**: **9/9 passed** (`94.24s`, zero failures, zero skipped tests) verifying leakage-isolated ML splits, physics cascade propagation, counterfactuals, Monte Carlo entropy, live AI inference, FastAPI endpoints, Bhubaneswar/Cuttack digital twins, 20-model GLB library + structure upload, and 1:1 Bhubaneswar zone extraction. Frontend production bundle (`tsc && vite build`) built cleanly in `8.80s` with `0` TypeScript errors after the final TSX edits.
- **Browser Audit Part 1 (`/overview`, `/twin`, `/datasets`)**: `0` console errors, `0` failed API calls (note: `2` browser-aborted range preloads on `hero_city_flow.mp4` during route transitions).
- **Browser Audit Part 2 (`/graph`, `/cascade`, `/ai`, `/optimize`, `/counterfactual`, `/impact`)**: `0` failed API calls across all pages and live solver/AI triggers; `1` transient DOM warning (`Uncaught IndexSizeError: Failed to execute 'setEnd' on 'Range'`) observed during automated slider dragging on `/cascade`, `0` console errors across `/graph`, `/ai`, `/optimize`, `/counterfactual`, and `/impact`.

---

## 2. How Disaster Impact Works ("What Is Happening on Impact")

When a user selects a disaster scenario (e.g., *Kuakhai–Daya Basin Severe Flood (2001/2011 Analog)*) or tweaks rainfall, surge, flood elevation, wind speed, or manual node outages, the authoritative simulation executes in `src/simulation/cascade_engine.py`:

### Step `t = 0`: Direct Physical Exposure (`_evaluate_initial_hazard`)
For each infrastructure node $n$:
1. **Spatial Flood Exposure**: Computes Haversine distance from `flood_center` within `flood_radius_km` (`spatial_factor = max(0.25, 1 - dist / (radius * 1.15))`).
2. **Inundation Calculation**: Combines river stage (`max(0, flood_water_level_m - elevation_m)`), spatial surge scaled by node `flood_susceptibility`, and extreme 24h rainfall pooling (`max(0, (rainfall_mm_24h - 85) / 140)`), minus the node's engineered `flood_wall_m`.
3. **Wind Gust Fragility**: Evaluates `wind_gust_kmh * (0.85 + 0.25 * (1 - redundancy_level))` against `wind_tolerance_kmh`.
4. **Failure Trigger**: Any node manually included in `explicit_failed_nodes`, inundated beyond `flood_tolerance_m` (`0.45m`), or exceeding wind tolerance fails immediately at **Step 0 (`t = 0h`, `DIRECT_HAZARD_FAILURE`)**.

### Steps `t = 1..max_steps`: Interdependent Domino Propagation (`simulate_cascade`)
In `2.0h` increments (`elapsed_h = step * step_hours`), the solver iterates over all directed dependency groups incoming to each operational node (`POWER_SUPPLY`, `WATER_SUPPLY`, `DRAINAGE_PROTECTION`, `TRANSPORT_ACCESS`, `TELECOM_CONTROL`, `FUEL_BACKUP`):
- **Supply Ratio**: Computes surviving weighted incoming capacity `alive_w / total_w`. Failure triggers when `supply_ratio < loss_threshold` (`0.35` if redundant dual-path links exist, otherwise `0.55`).
- **Backup Autonomy & Fuel Exhaustion**: For `POWER_SUPPLY`, even if upstream substations fail, nodes stay in `DEGRADED` ("Delayed / Strained") mode as long as `elapsed_h <= effective_backup_h`. However, if `FUEL_BACKUP` suppliers are offline, backup drops to `min(backup_power_hours, 3.0)h`, after which the node flips to `FAILED` (`CASCADE_FAILURE`) and propagates further downstream (`t = 2, 3, ...`).
- **Independent Bypass & Early Restoration**: Nodes with `has_independent_bypass` degrade instead of failing on grid cut; early-repair actions (`early_restore_step`) recover damaged upstream hubs before downstream batteries deplete.

### Human Impact & Service Loss Metrics
- **Deduplicated Residents Affected**: Combines the dominant affected household utility layer (`max` over substation, water pumps/treatment, telecom, generation) plus `25%` cross-sector spillover (`hospital`, `road_hub`, `bridge`, `wastewater_drainage`), bounded by city population.
- **Resilience Debt & Equity Exposure**: Accumulates criticality-weighted outage duration hours (`criticality_weight * remaining_steps * step_hours`) and weights affected residents by social/flood `vulnerability_index`.
- **Verified Live Bhubaneswar Output (Default Flood Analog)**:
  - **Baseline Peak Flood**: `20 / 47` failed assets (`8` direct + `12` cascading domino hits), `6` degraded, `21` operational; `609,874` citizens impacted; `6` hospitals offline (`33.3%` power outage, `66.7%` water outage).
  - **Expanded Multi-Hazard Stress Test (Browser Audit Part 2, Wind `115–116 km/h` + Chandrasekharpur 33/11kV fault)**: `42 / 47` offline, `848,466` citizens impacted across `42` chronological failure events.

### Pre-Flood Dry Start -> Progressive Flood Surge in 3D
On opening **3D & Blender Studio (`/twin`)**, `activeStepFilter` defaults to `-1` (**Pre-Flood Dry City**): floodwater starts below minimum terrain (`minE - 1.5m`), rivers stay cleanly in banks, roadways are dry, and all **47/47** telemetry chips show `OK` (`Failed: 0 · Minor Flux: 0`). Clicking **Start Flood Surge** steps `-1 -> 0 -> 1 -> ... -> Peak Combined Impact`, smoothly lerping flood height (`currentFloodYRef -> targetFloodYRef`), illuminating red outage shock rings, diamonds, amber flux indicators, and cascading arcs step-by-step.

---

## 3. How AI Prediction Works ("How the Model Is Happening")

Implemented in `src/ml/train_models.py` and `src/ml/inference.py`:
- **Zero-Leakage Dataset Discipline**: Trained on `540` synthetic multi-sector urban resilience graphs strictly isolated by `graph_id` into **367 training cities (`177,144` node rows)**, **86 validation cities (`41,040` rows)**, and **87 locked unseen test cities (`40,504` node examples / `696` scenarios)**. Every model receives **71 pre-simulation structural & hazard exposure features** + **31 scenario context features**—zero post-cascade outcome labels leak into inputs (`GET /api/v1/ai/leakage-audit` verified).
- **8 Benchmark Models Executed Live on CUDA (`NVIDIA GeForce RTX 4050 Laptop GPU`)**:
  1. `LogisticRegression (Baseline)` — ROC-AUC `0.9703`, Cascade-only ROC-AUC `0.9389`, Critical Recall `0.9266`
  2. `RandomForest` — ROC-AUC `0.975`, Cascade-only `0.949`, Critical Recall `0.944`
  3. `HistGradientBoosting` — ROC-AUC `0.973`, Cascade-only `0.945`, Critical Recall `0.927`
  4. `LightGBM` — ROC-AUC `0.974`, Cascade-only `0.946`, Critical Recall `0.933`
  5. `XGBoost` — ROC-AUC `0.975`, Cascade-only `0.948`, Critical Recall `0.940`
  6. `PyTorch Residual MLP` — ROC-AUC `0.974`, Cascade-only `0.946`, Critical Recall `0.945`
  7. `CascadeGNN-JK (5-Hop GATv2+SAGE)` — ROC-AUC `0.9954`, Cascade-only ROC-AUC `0.9906`, Critical Recall `0.9656`
  8. `Meta-Stacked Calibrated Ensemble (5-Model)` — ROC-AUC **`0.9956`**, PR-AUC **`0.9980`**, Cascade-only ROC-AUC **`0.9910`**, Brier **`0.02329`**, Critical Recall **`0.9726`**
- **Scenario Regressors**: `GNN+Topology Ensemble Regressor` achieves `R^2 = 0.9500` (`MAE = 34,888`) for People Affected; `XGBRegressor` achieves `R^2 = 0.9272` (`MAE = 2.93%`) for Service Disruption %.
- **Top Learned Predictors**: `min_hop_dist_to_t0` (`35.1%`), `eng_hop_decay_reach` (`29.0%`), `is_direct_t0_failure` (`6.8%`), `scenario_t0_failure_ratio` (`2.7%`).
- **Uncertainty & Custom Site Calibration**: Runs 8 Monte Carlo Dropout passes through the GNN to output `shannon_binary_entropy` & `gnn_mc_std` per building. For newly uploaded GeoJSON/CSV sites, `site_adapter.py` runs 20 local flood/wind variations and fits an online Platt calibrator on `[p_ens, p_gnn, p_xgb]`.

---

## 4. How Protection Works ("What the Model Is Doing on Protection")

Implemented in `src/optimization/planner.py`:
1. **Candidate Action Generation (`generate_candidate_interventions`)**: Inspects non-operational nodes in `baseline_sim` and generates up to 5 targeted engineering mitigations:
   - *Modular Flood Barrier / Equipment Elevation* (`INSTALL_FLOOD_BARRIER`, `$30k–$45k`) for Step-0 flooded nodes.
   - *Mobile +24h Backup Generator* (`DEPLOY_MOBILE_GENERATOR`, `$22k–$35k`) for power-dependent downstream nodes (hospitals, pumps, telecom).
   - *Redundant Tie-Feeder Bypass* (`ADD_REDUNDANT_FEEDER`, `$55k`) bypassing damaged primary substations.
   - *Pre-Positioned Rapid Restoration Crew* (`RESTORE_NODE_EARLY`, `t=1 / 2h`, `$40k–$65k`) restoring critical anchors before downstream backup batteries expire.
   - *Storm Wind Hardening* (`STRENGTHEN_STRUCTURE`, `$38k`, `+55 km/h` wind tolerance).
2. **True Marginal Causal Scoring**: Runs the deterministic `simulate_cascade` engine individually on each feasible candidate action to measure true `people_saved`, `nodes_saved`, `hospitals_saved`, and `weighted_impact_score` reduction.
3. **Exact 0-1 MILP Solver (`scipy.optimize.milp` / HiGHS)**: Maximizes total causal resilience score $\sum v_i x_i$ subject to $\sum c_i x_i \le \text{budget\_usd\_k}$ and exclusivity ($\le 1$ intervention per target node).
4. **Joint Counterfactual Verification**: Re-runs full `simulate_cascade` with all chosen MILP interventions applied simultaneously—never assuming linear additivity!
   - **Verified Live Output (`$160k` budget)**: Selects `4` actions spending `$135k`, cutting residents affected **`609,874 -> 246,718` (`+363,156` saved)**, failed assets **`20 -> 7` (`+13` saved)**, hospitals offline **`6 -> 2` (`+4` saved)**, cutting disruption **`-32.18%`**.
   - **Verified Live Scaled Budget (`$240k` budget)**: Selects `5` actions spending `$165k`, protecting **`+391,689` residents**, **`+14` facilities**, cutting disruption **`-33.83%`**.
   - In **3D View (`With Protection Plan`)**, shielded facilities display glowing animated teal/gold Fresnel domes.

---

## 5. What the Blender Video (`hero_city_flow.mp4` / `cascadetwin_flow_animation.mp4`) Is Doing

Generated cleanly by `src/blender_scripts/render_city_studio.py`:
- **Format & Dual Engines**: Renders `5` still views in **Cycles OptiX RTX (`1280x720`)** at the peak crest frame (`frame 60`), then switches water from volumetric Cycles glass to a fast animated **EEVEE Next** flowing shader and renders a **60-frame (`24fps`) H.264 `.mp4` camera flythrough**:
  1. **Camera Orbit**: `StudioCam` sweeps radially (`ang = -1.65 -> -0.50 rad`, `radius = 108 -> 90`, `z = 31 -> 23`) tracking central target `(0, 10, 9.5)`.
  2. **Pre-Flood Dry Opening (Frames 1–5)**: Floodwater surface sits strictly below minimum ground elevation (`z_base - 0.85m`), leaving Bhubaneswar roadways dry while sculpted GLB vehicles (`sedan`, `suv`, `ambulance`, `firetruck`, `bus`) cruise along dry elevated lanes (`animate_traffic_vehicles`) and hospital helipad rotors spin.
  3. **Wave Displacement & Surge Arrival (Frames 5–43)**: Dual scrolling `CLOUDS` texture empties (`WaveFlowDriverA`, `WaveFlowDriverB`) drive 2 `DISPLACE` surface wave modifiers (`strength = 0.045` & `0.015`) while `water_obj` rises continuously from `z_base - 0.85m` up to flood crest `z_crest`.
  4. **Outage Ripples & Domino Pulses (Frames 10–60)**: Step-keyframed expanding torus shock rings (`OutageShockRing_*`), spinning crimson `FaultCrystal_*` markers, pulsing amber `MinorFlux` indicators, spline cascade arcs with traveling glowing `CascadePacketGlow` orbs (`frame_start` aligned to causal failure step), and Fresnel protection domes appear in chronological order.

---

## 6. How the 3D Mesh & Spatial Connectivity Work

### WebGL Scene Pipeline ([CityTwin3DViewport.tsx](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/scratch/CASCADETWIN/web/src/components/CityTwin3DViewport.tsx))
- **Coordinate Projection**: Linearly maps `twin.bbox` (`minLon..maxLon`, `minLat..maxLat`) into planar scene coordinates `[-WORLD_SPAN/2 .. +WORLD_SPAN/2]` (`WORLD_SPAN = 220`) and scales Copernicus GLO-30 terrain meters cleanly along `+Y`.
- **A. Terrain Mesh**: `128x128` grid (`PlaneGeometry`) sampled from Copernicus DEM after `_carve_smooth_riverbeds` depresses OSM waterway channels (`-0.75m..-0.95m`). Uses custom `onBeforeCompile` shader hooks blending cliff rock on slopes, macro terrain tone variation, ESA WorldCover vertex tinting, and live wet shoreline darkening/gloss transitions driven by `uFloodY`.
- **B. Mitered Roads & Curbs**: Roads sorted by OpenStreetMap rank (`residential < secondary < primary < trunk/motorway`), resampled onto DEM height, joined with capped miter corner normals and vertical concrete curb embankments extending `-0.58m` into soil, plus `polygonOffset: -1` to prevent z-fighting. Builds a 2D spatial segment hash (`blockedSegGrid`) used to keep foliage and footprints clear of carriageways.
- **C. Waterways & Flood Plane**: Closed lake/tank polygons (`THREE.ShapeGeometry` converted via `.toNonIndexed()`) merge via `mergeGeometries` with moving-average Z-smoothed river ribbons (`createRiverWaterMaterial()` analytical Fresnel/sun shader). Above terrain sits a `128x128` analytical multi-wave flood plane fading alpha cleanly at `depth -> 0` with animated shoreline foam.
- **D. Exact OSM Footprints vs Hero Utility GLBs**:
  - **2,253 OSM Buildings**: Filtered through `STRtree` road clearance on the backend, extruded 1:1 from `b.polygon` (`THREE.Shape` -> `ExtrudeGeometry`), normalized in height by viewport scale (`metersPerUnit`) and footprint span, and merged per category (`res`, `comm`, `civic`) into 3 batched draw calls with roof-parapet normal masking (`onBeforeCompile`).
  - **20 Sculpted `.glb` Hero Models**: Pre-built via Blender BMesh (`scripts/blender_models/*.py`), loaded via `GLTFLoader`, instantiated for the **47 critical infrastructure nodes** (power plants, substations, water treatment, pumps, hospitals with animated rotors, telecom, fire stations, fuel depots) plus `InstancedMesh` bridges, streetlights, trees, and animated traffic agents (`Math.atan2(-tmpDir.z, tmpDir.x)` orientation along stitched dry arterials with ping-pong edge turns).
- **E. Dependency Supply Arcs & Node Connectivity**: Directed edges from `twin.edges` render `QuadraticBezierCurve3` arcs between node coordinates (`e.source -> e.target`) plus animated spherical flow packets scaled dynamically by step filter, highlighting active causal propagation paths (`crimson`), selected asset dependencies (`gold`), or nominal healthy grid links (`cyan`).

---

## 7. Hardcoded Data & Authenticity Audit

| Component / Layer | Finding | Classification & Verification Details |
| :--- | :--- | :--- |
| **React Frontend UI (`web/src/pages/*`, `Layout.tsx`)** | **Zero Hardcoded Metrics or Result Mocks** | Audited all TSX files. Removed final fallback literals in `AIPredictionPage.tsx` (`|| 87`, `|| 40504`) and inline zone fallback array in `Twin3DStudioPage.tsx`. All KPIs, model comparisons, charts, historical rainfall, datasets, node rows, and zone lists come dynamically from live FastAPI endpoints. *(Pre-mount store uses `DEFAULT_SCENARIO` strictly as initial state object until `/scenarios/presets/{city_id}` resolves on bootstrap).* |
| **Geography, Terrain, Landcover & Hazards (`data/raw/*`, `data/processed/*`)** | **Real Public Datasets** | Verified GeoTIFF/GeoJSON/GPKG/CSV/NetCDF extracts: Geofabrik OSM Bhubaneswar & Cuttack (`24,274` raw buildings, `24,691` raw roads), Copernicus DEM GLO-30 (`1440x1080`), NASA SRTM 30m, WorldPop India 2024 (`480x360`), ESA WorldCover 10m (`4800x3600`), IIT Delhi India Flood Inventory (`1967–2023`), Global Flood Database, NASA GPM/POWER Odisha rain extremes, IBTrACS cyclone wind fixes, WRI power plants, CWC gauges, EPANET & MATPOWER benchmarks. |
| **Infrastructure Graph Nodes & Edges (`src/cascadetwin/city_twin_builder.py`)** | **Hybrid: Real OSM Anchors + Curated Heuristic Feeder Network** | Public hospitals, fire stations, bridges, mapped fuel depots, waterworks & power sites use `REAL_OSM_ANCHORED` lat/lon/OSM IDs. Because Indian sub-surface power cable schematics & municipal water valve capacities are non-public, substation/pump feeder connections, backup battery hours, and synthetic missing hubs are generated deterministically as `SYNTHETIC_INFERRED_NODE` and `SYNTHETIC_HEURISTIC_LINK` — explicitly counted and disclosed in `provenance_summary`. |
| **AI Training Corpus (`src/data_pipeline/synthetic_generator.py`)** | **Reproducible Physics-Simulated Labels** | `540` urban graphs generated deterministically (`seed=2026`) across 5 archetypes with ground-truth cascade labels produced by running `simulate_cascade`. Strictly partitioned `367/86/87` by city ID (no real-world observation claims made for synthetic labels). |
| **Scenario Presets & Intervention Pricing (`app.py`, `planner.py`)** | **Curated Domain Parameters** | Odisha scenario preset targets (`flood_water_level_m=26.5` for Kuakhai–Daya analog, Fani cyclone gust speed analogs), 6 Bhubaneswar zone bounding boxes (`BHUBANESWAR_ZONES`), and unit intervention costs (`$22k–$65k`) are domain configuration inputs feeding the live physics & MILP solvers—not static output metrics. |

---

## 8. Goal Achievement Scorecard & Observed Gaps

| Goal | Status | Evidence & Notes |
| :--- | :--- | :--- |
| Eliminate building–road overlap in 3D city | **Achieved** | `STRtree` road clearance + exact OSM polygon extrusions (`CityTwin3DViewport.tsx` & `city_twin_builder.py`); verified visually in WebGL & Blender stills. |
| Smooth unpixelated river & water bodies | **Achieved** | `.toNonIndexed()` filled lakes + Z-smoothed river ribbons + analytical GLSL Fresnel water shader (`0` `mergeGeometries` console errors). |
| Progressive pre-flood dry baseline (`-1` -> surge) | **Achieved** | App boots dry (`Failed: 0 · OK: 47`); `Start Flood Surge` swells floodwater and fires causal domino outages (`Failed: 20 · OK: 21`). |
| Full working UI across every page, modal, theme & button | **Achieved** | Verified across all 9 pages (`44` screenshots captured), zero fake buttons, live ETA timers (`Elapsed / Est. ~Xs remaining`) on all overlays. |
| Extend Bhubaneswar 3D miniature across full Greater Bhubaneswar map coverage (`media_1797691250738_13d81201.jpg`) | **Pending Next Task** | **Identified Gap**: Current Bhubaneswar default scene builds `2,253` buildings inside a centered `[85.74, 20.20, 85.90, 20.36]` (`220x220`) plinth inside a `1400x1400` surround plain, whereas local raw Bhubaneswar OSM + Copernicus DEM span `[85.68, 20.14, 85.98, 20.54]` (`24,274` buildings, `24,691` roads). Queued immediately after delivery of this report. |
| Accessible external Google URLs per screenshot | **Blocked (Needs Auth)** | Requires user installation/sign-in to `antigravity-plugins-official/plugin/gdrive` (Google Drive) so local PNGs in `reports/screenshots/` can be uploaded with shareable `drive.google.com` URLs. |

---

## 9. Complete Feature Walkthrough & 44-Screenshot Catalogue

Every page, brand mark, modal, scroll position, theme, and interactive workflow verified at `1440x900` is catalogued below:

### A. Shell, Logo, Overview (`/overview`), Modals & Themes
| # | Feature / UI State | Observations & Action Tested | Local Screenshot File | Google URL Status |
|---|---|---|---|---|
| 01 | Initial ETA Loading Screen (`Preparing BHUBANESWAR Studio`) | Displays BrandEmblem logo (`S.A.R.A.T.H.I CITY RESILIENCE`), docked sidebar, live ring spinner, progress bar, `Elapsed 0s • Est. ~8s remaining (6%)` | [`01_overview_eta_loading.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/01_overview_eta_loading.png) | `[Pending Google Drive Upload]` |
| 02 | Overview Top (`Dark Mode`) | Header city switcher (`Bhubaneswar, Odisha`), `Test Disaster`, Expert/History/Help icons, Light/Dark switcher, Section 01 live cards (`20 of 47`, `609,874`, `6 hospitals`, `Blender 4.5.10`) | [`02_overview_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/02_overview_top.png) | `[Pending Google Drive Upload]` |
| 03 | Navigation Drawer & Logo | Full 3-group sidebar navigation open showing `1. Start & 3D Studio`, `2. What Breaks Next`, `3. Solutions & Reports` | [`03_sidebar_navigation_drawer.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/03_sidebar_navigation_drawer.png) | `[Pending Google Drive Upload]` |
| 04 | Overview Mid-Scroll (Section 02) | Drag-and-drop GeoJSON/CSV uploader paired with live auto-playing Blender showcase `.mp4` card | [`04_overview_mid_scroll_upload_blender.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/04_overview_mid_scroll_upload_blender.png) | `[Pending Google Drive Upload]` |
| 05 | Overview Bottom (Section 03) | Odisha preset scenario cards, real NASA POWER rainfall bars, and Real-World Evidence summary | [`05_overview_bottom_odisha_evidence.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/05_overview_bottom_odisha_evidence.png) | `[Pending Google Drive Upload]` |
| 06 | Help Guide Modal | Clicked header `?` button; renders plain-English 3-step guide + 9 module directory | [`06_header_help_guide_modal.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/06_header_help_guide_modal.png) | `[Pending Google Drive Upload]` |
| 07 | History & Activity Modal | Clicked header Clock icon; lists saved disaster runs (`Reload` buttons) and provenance audit trail | [`07_header_history_modal.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/07_header_history_modal.png) | `[Pending Google Drive Upload]` |
| 08 | Overview Light Mode | Toggled header `Light` theme button; clean crisp cream/emerald editorial palette with full contrast | [`08_overview_light_mode.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/08_overview_light_mode.png) | `[Pending Google Drive Upload]` |

### B. 3D & Blender 4.5 Studio (`/twin`) — All 5 Tabs & Simulation Modes
| # | Feature / UI State | Observations & Action Tested | Local Screenshot File | Google URL Status |
|---|---|---|---|---|
| 09 | Interactive 3D — Pre-Flood Dry Baseline (`-1`) | Initial settled state (`Pre-Flood Dry City (All Working)`), dry streets/terrain, sunlit clouds, green rings | [`09_twin3d_dry_pre_flood_baseline.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/09_twin3d_dry_pre_flood_baseline.png) | `[Pending Google Drive Upload]` |
| 10 | Interactive 3D — Device Telemetry Strip | Scrolled below canvas showing synchronized step counts (`Failed: 0 · Minor Flux: 0 · OK: 47`) & node chips | [`10_twin3d_device_telemetry_strip.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/10_twin3d_device_telemetry_strip.png) | `[Pending Google Drive Upload]` |
| 11 | Interactive 3D — Rising Flood Surge & Outages | Clicked `Start Flood Surge` -> flood rises into eastern Kuakhai–Daya lowland, red outage halos/arcs/diamonds trigger | [`11_twin3d_flood_surge_outages.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/11_twin3d_flood_surge_outages.png) | `[Pending Google Drive Upload]` |
| 12 | Interactive 3D — AI Warning Mode | Clicked `AI Warning` -> runs calibrated ensemble (`42 at-risk assets`) and overlays probability warning colors | [`12_twin3d_ai_warning_mode.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/12_twin3d_ai_warning_mode.png) | `[Pending Google Drive Upload]` |
| 13 | Interactive 3D — With Protection Plan | Clicked `With Protection Plan` -> renders glowing teal/gold Fresnel defense domes (`Failed: 7 · Minor Flux: 3 · OK: 37`) | [`13_twin3d_protection_shields_mode.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/13_twin3d_protection_shields_mode.png) | `[Pending Google Drive Upload]` |
| 14 | Flowing Video (`.mp4`) Tab | Live embedded 720p H.264 Blender EEVEE Next animation (`60 frames`), plus live scenario re-render & `.mp4` download | [`14_twin3d_flowing_video_mp4_tab.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/14_twin3d_flowing_video_mp4_tab.png) | `[Pending Google Drive Upload]` |
| 15 | RTX Stills (5) Tab — Top | Pre-rendered Cycles OptiX RTX angles + live `Render Live Cycles RTX` / `Fast EEVEE Preview` buttons | [`15_twin3d_rtx_stills_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/15_twin3d_rtx_stills_top.png) | `[Pending Google Drive Upload]` |
| 16 | RTX Stills Tab — Scrolled Down | Lower gallery cards (`flood_basin`, `critical_core`, `aerial_plan`) with lightbox zoom & PNG download | [`16_twin3d_rtx_stills_scrolled_bottom.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/16_twin3d_rtx_stills_scrolled_bottom.png) | `[Pending Google Drive Upload]` |
| 17 | 3D Assets (20) Gallery Tab | High-resolution Blender studio catalog of all 20 custom GLB models (buildings, hospital helipad, grid, vehicles) | [`17_twin3d_blender_20_assets_showcase.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/17_twin3d_blender_20_assets_showcase.png) | `[Pending Google Drive Upload]` |
| 18 | Upload & Build 3D Tab — 1:1 Google Maps Zone Importer | 6 Bhubaneswar districts (`Saheed Nagar`, `Jayadev Vihar`, etc.) + custom bounding box extractor | [`18_twin3d_1to1_google_maps_zone_importer.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/18_twin3d_1to1_google_maps_zone_importer.png) | `[Pending Google Drive Upload]` |
| 19 | Upload & Build 3D Tab — GeoJSON/CSV Uploader | Scrolled down showing custom file upload, demo campus 1-click runner, and optional auto-mail input | [`19_twin3d_geojson_upload_panel.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/19_twin3d_geojson_upload_panel.png) | `[Pending Google Drive Upload]` |

### C. City Data & Maps (`/datasets`) & Asset Connections (`/graph`)
| # | Feature / UI State | Observations & Action Tested | Local Screenshot File | Google URL Status |
|---|---|---|---|---|
| 20 | Datasets Catalog Top | Filter pills, search bar, CSV/GeoJSON upload trigger, India Flood Inventory & EPANET cards | [`20_datasets_catalog_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/20_datasets_catalog_top.png) | `[Pending Google Drive Upload]` |
| 21 | Datasets Mid-Scroll | OpenStreetMap Odisha city extracts with license, resolution, and explicit limitation notes | [`21_datasets_catalog_mid_osm.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/21_datasets_catalog_mid_osm.png) | `[Pending Google Drive Upload]` |
| 22 | Datasets Bottom Scroll | Dynamically registered uploaded datasets (`Uploaded: Bhubaneswar Smart Campus`) | [`22_datasets_catalog_bottom_uploaded.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/22_datasets_catalog_bottom_uploaded.png) | `[Pending Google Drive Upload]` |
| 23 | Dataset Sample Rows Preview | Clicked `Inspect` on India Flood Inventory -> live CSV row preview & provenance panel | [`23_datasets_sample_preview_table.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/23_datasets_sample_preview_table.png) | `[Pending Google Drive Upload]` |
| 24 | Asset Connections Top (`/graph`) | Interactive multi-layer dependency SVG (`118 links`), sector filter, custom edge creation form | [`24_graph_dependency_map_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/24_graph_dependency_map_top.png) | `[Pending Google Drive Upload]` |
| 25 | Critical Assets Table (Simple View) | Leave-one-out ranking showing `Domino Outages`, `People Hit`, and `High Risk` pills | [`25_graph_critical_assets_simple.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/25_graph_critical_assets_simple.png) | `[Pending Google Drive Upload]` |
| 26 | Critical Assets Table (Expert View) | Header Expert View enabled -> reveals `Deg In/Out` & `SPOF` flags per asset | [`26_graph_critical_assets_expert.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/26_graph_critical_assets_expert.png) | `[Pending Google Drive Upload]` |
| 27 | Graph Focused Hub (Expert View) | Clicked `Kuakhai-Palasuni Water Treatment Works` row -> highlights incoming/outgoing dependencies | [`27_graph_focused_hub_expert.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/27_graph_focused_hub_expert.png) | `[Pending Google Drive Upload]` |

### D. Disaster Simulator (`/cascade`), AI Risk Forecaster (`/ai`), Optimizer (`/optimize`)
| # | Feature / UI State | Observations & Action Tested | Local Screenshot File | Google URL Status |
|---|---|---|---|---|
| 28 | Disaster Simulator Top (`/cascade`) | Hazard sliders (`Flood Level`, `Surge`, `Rainfall`, `Wind Speed`), Quick Scenarios, Manual Outage buttons | [`28_cascade_simulator_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/28_cascade_simulator_top.png) | `[Pending Google Drive Upload]` |
| 29 | Updated Sector Impacts | Triggered `115 km/h` wind + Chandrasekharpur substation outage -> `42/47` offline (`848,466` impacted) across sector progress bars | [`29_cascade_updated_sector_impacts.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/29_cascade_updated_sector_impacts.png) | `[Pending Google Drive Upload]` |
| 30 | Cascading Event Timeline (`After 0h`) | Displays `Step-by-Step Failure Chain (42 events)` with `Hit First` badges & physical flood exceedance notes | [`30_cascade_event_timeline_t0.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/30_cascade_event_timeline_t0.png) | `[Pending Google Drive Upload]` |
| 31 | Cascading Event Timeline (Domino Hops) | Scrolled down showing `After 2h` `Domino Failure` events (`Shree Hospitals`, `OSM Fire Station`) + `Saved Scenarios` replay list | [`31_cascade_event_timeline_domino_steps.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/31_cascade_event_timeline_domino_steps.png) | `[Pending Google Drive Upload]` |
| 32 | AI Risk Forecaster Top (`/ai`) | 4 live CUDA summary cards (`42` high-risk, `53.2%` match, `69%` confidence, `900,572` est.) + `87 Test Cities • 40,504 Examples` table | [`32_ai_forecaster_top_87_cities.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/32_ai_forecaster_top_87_cities.png) | `[Pending Google Drive Upload]` |
| 33 | AI GNN Run, Feature Importance & Leakage Audit | Selected `CascadeGNN-JK`, clicked `Run AI Forecast`, scrolled to Top Warning Signals (`min_hop_dist_to_t0 35.1%`) & leakage pass badges | [`33_ai_gnn_feature_drivers_and_leakage_audit.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/33_ai_gnn_feature_drivers_and_leakage_audit.png) | `[Pending Google Drive Upload]` |
| 34 | Building-by-Building High-Risk Filter | Filtered by `High Risk >=70%` showing calibrated probabilities & uncertainty scores per facility | [`34_ai_building_high_risk_filter.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/34_ai_building_high_risk_filter.png) | `[Pending Google Drive Upload]` |
| 35 | Protection Planner Top (`/optimize`, `$160k`) | HiGHS MILP savings KPIs: `+363,156` residents saved, `+13` assets, `+4` hospitals, `-32.18%` disruption | [`35_optimizer_top_budget_160k.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/35_optimizer_top_budget_160k.png) | `[Pending Google Drive Upload]` |
| 36 | MILP Actions & Options (`$240k` Budget) | Adjusted budget to `$240k`, clicked `Calculate Best Plan` -> `5 Chosen` saving `+391,689` citizens & `14` facilities | [`36_optimizer_milp_actions_budget_240k.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/36_optimizer_milp_actions_budget_240k.png) | `[Pending Google Drive Upload]` |

### E. What-If Explorer (`/counterfactual`) & People/Reports (`/impact`)
| # | Feature / UI State | Observations & Action Tested | Local Screenshot File | Google URL Status |
|---|---|---|---|---|
| 37 | What-If Explorer Initial Form (`/counterfactual`) | 4 quick counterfactual pills + custom question & building selector | [`37_counterfactual_initial_form.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/37_counterfactual_initial_form.png) | `[Pending Google Drive Upload]` |
| 38 | Early-Repair Counterfactual Results | Tested early `t=1 (2h)` repair on `wtp_01` -> `-144,169` people hit, `-3` failed places, `-1` hospital offline | [`38_counterfactual_early_repair_kpis.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/38_counterfactual_early_repair_kpis.png) | `[Pending Google Drive Upload]` |
| 39 | Node Status Diffs Table | Shows `6` buildings whose simulated status improved under the intervention | [`39_counterfactual_node_diffs_table.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/39_counterfactual_node_diffs_table.png) | `[Pending Google Drive Upload]` |
| 40 | People & Uncertainty Top (`/impact`) | `609,874` affected, `2,351,546` high-need equity score, `848.2` recovery backlog, 60-trial Monte Carlo p10–p90 (`561k–800k`) | [`40_impact_monte_carlo_top.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/40_impact_monte_carlo_top.png) | `[Pending Google Drive Upload]` |
| 41 | Shannon Entropy Facility Uncertainty Table | Ranks borderline facilities by uncertainty (`Chance of Failing` across storm variations) | [`41_impact_entropy_uncertainty_table.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/41_impact_entropy_uncertainty_table.png) | `[Pending Google Drive Upload]` |
| 42 | Mail Dispatch Modal (`.eml` / SMTP) | Opened from `Mail Report (.eml)` -> packages PDF brief, outage CSV, and Blender RTX render | [`42_impact_mail_dispatch_modal.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/42_impact_mail_dispatch_modal.png) | `[Pending Google Drive Upload]` |
| 43 | People & Reports Light Mode + PDF Ready | Generated live executive PDF (`Download PDF` banner visible) in Light theme | [`43_impact_light_mode_pdf_ready.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/43_impact_light_mode_pdf_ready.png) | `[Pending Google Drive Upload]` |
| 44 | People & Reports Light Mode Bottom | Verified clean alignment across bottom uncertainty table rows & export controls | [`44_impact_light_mode_bottom.png`](file:///C:/Users/Aryan%20kumar/.gemini/antigravity/brain/d2cad750-7248-4034-b82b-231263730f6d/report_screenshots/44_impact_light_mode_bottom.png) | `[Pending Google Drive Upload]` |
