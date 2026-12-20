# S.A.R.A.T.H.I / CASCADETWIN — Complete Light-Mode System, Breaking News & AI Results Report

> **Generated:** 2026-12-20T08:23:46.925157+00:00  
> **Captured Screens:** **26 Full Light-Mode Verified Screenshots**  
> **Contents:** Live Light-Mode walkthrough of every UI module, dedicated Breaking News emergency broadcast coverage (Rain Flood, Cyclone, Earthquake, Coastal Tsunami), full AI Model Training & Unseen-City Evaluation Results (`97.27%` accuracy / `0.9969 ROC-AUC`), exact architectural behavior, and system limitations.

## How the AI Models Were Trained, What Was Used & How Accuracy Was Achieved

- **Leakage-Free City-Graph Data Split:** 540 synthetic multi-sector city graphs (built with deterministic seed=2026 across 5 urban archetypes grounded in Copernicus DEM GLO-30, OpenStreetMap topologies, WorldPop densities, and EPANET/IEEE physics tolerances) were strictly partitioned by unseen `city_graph_id`: **367 Training Cities (177,144 node rows / 2,936 scenarios)**, **86 Validation Cities (41,040 rows / 688 scenarios)**, and **87 Locked Test Cities (40,504 rows / 696 scenarios)**. No city topology or scenario ever crosses splits.
- **Strictly Pre-Simulation Features (Zero Label Leakage):** At `t=0` (before cascade propagation runs), the pipeline computes **74 node features + 35 enriched scenario features** via `prepare_node_feature_matrix()` and `build_enriched_scenario_features()`: physical ground elevation, flood wall height, wind tolerance, backup battery hours, redundancy flag, minimum hop distance to initially damaged nodes (`min_hop_dist_to_t0`), exponential hop decay reach (`eng_hop_decay_reach`), 5-hop structural topology stress (`eng_topo_risk_5hop`), single-point power reach (`eng_spof_power_reach`), and backup exhaustion risk (`eng_backup_exhaustion_risk`).
- **5 Distinct Model Families + Validation-Stacked Meta-Calibrator (Trained on NVIDIA GeForce RTX 4050 Laptop GPU):**
  1. **CascadeGNN-JK (`CascadeGraphNet`, PyTorch Geometric, CUDA):** 5-hop directed message passing interleaving multi-head `GATv2Conv` (4 heads, edge-attribute aware over 6 dependency types + redundancy/weight) and `SAGEConv` (`max`/`mean`), fused with residual `LayerNorm + SiLU` blocks and a 4-stage `JumpingKnowledge` readout (`concat(h0, h1, h3, h5)`). Trained for 72 epochs with AdamW (`lr=1.5e-3`), CosineAnnealingLR, and a `1.55x` sample weight boost specifically on indirect downstream cascade victims (`is_direct_t0_failure == 0`). Achieves **97.23% accuracy, 0.9967 ROC-AUC, 0.9984 PR-AUC, and 0.9932 cascade-only ROC-AUC** in **99.57 ms** across all 40,504 unseen test nodes.
  2. **XGBoost Classifier** (`max_depth` tuned with early stopping): **94.86% accuracy, 0.9892 ROC-AUC, 0.9950 PR-AUC, 0.9778 cascade-only ROC-AUC**.
  3. **LightGBM Classifier**: **94.32% accuracy, 0.9884 ROC-AUC, 0.9946 PR-AUC, 0.9762 cascade-only ROC-AUC**.
  4. **PyTorch Residual Tabular MLP (CUDA)**: **94.12% accuracy, 0.9862 ROC-AUC, 0.9936 PR-AUC**.
  5. **HistGradientBoosting & RandomForest (`95.16% accuracy, 0.9894 ROC-AUC`) + LogisticRegression Baseline (`93.02% accuracy, 0.9826 ROC-AUC`)**.
  6. **Meta-Stacked Calibrated Ensemble (Validation-Logit Stacking):** Trains a regularized `LogisticRegression` meta-calibrator strictly on held-out validation logits (`normalized weights: CascadeGNN 51.22%, LightGBM 46.20%, PyTorch Tabular MLP 2.58%`), achieving **97.27% accuracy, 0.9815 recall, 0.9800 F1, 0.9969 ROC-AUC, 0.9985 PR-AUC, 0.02041 Brier Score, 97.75% critical-node recall, and 0.9937 cascade-only ROC-AUC**.
- **Scenario Impact Regression & Custom Upload Adaptation:** A `GNN+Topology Ensemble Regressor` predicts city-wide `Service Disruption %` on unseen graphs at **R² = 0.9327 (MAE = 2.88%, RMSE = 9.01%)**. When custom GeoJSON/CSV layouts are uploaded, `site_adapter.py` automatically runs 20 site-specific stress sweeps (floods, wind storms, minor-flux thresholds, N-1 substation trips) and fits a fast residual logit calibrator on 10 scenarios (verified on 6 held-out site stress tests).

## How Breaking News Emergency Broadcast Works

- Implemented in `BreakingNewsModal.tsx` (React Portal at top layer `z-[10010]`) synchronized with `CityTwin3DViewport.tsx` and `soundEngine.ts`.
- Clicking **Start Flood / Storm** switches the 3D scene straight into the active hazard drone sweep while overlaying a clean TV newsroom HUD: pulsing red **BREAKING NEWS** bulletin, `SplitFlapText` hazard classification tag, animated `TextDecode` headline, live `REC • DRONE CAM 01` clock, animated `ALERT AUDIO` equalizer, smooth `Surge Progression %` bar, 4 live `OdometerNumber` cards (`Facilities Offline`, `People Affected`, `Roads Flooded`, `Hospitals Offline`), plain-English situation/safety/protection cards, instant disaster-switch pills inside the modal (`Heavy Rain & Thunder`, `Severe Cyclone`, `Earthquake`, `Flood Wave`, and `Sea Tsunami Wave` when coastal bathymetry exists), and an infinite scrolling `26s` bottom alert ticker.

---

## 1. Command Centre (Light Mode)

### 01. Overview Command Centre — Light Mode KPIs & Quick Presets

![Overview Command Centre — Light Mode KPIs & Quick Presets](screenshots/light_01_overview_top.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_01_overview_top.png
- **Local File:** [`light_01_overview_top.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_01_overview_top.png)
- **What Is Happening:** Frosted high-contrast light botanical interface showing live simulated infrastructure disruption KPIs (19 of 47 offline, 5,46,711 affected residents, 6 hospitals offline, 584 km² twin coverage) with plain-English Simple View enabled.
- **Working Status & Limitations:** Working: City selector, Light/Dark ink-wipe theme orb, Sound mute orb, History replay, Help guide, 5 hazard scenario presets. Limitation: Values represent deterministic simulation metrics rather than live municipal telemetry feeds.

### 02. Overview Upload Dropzone & Real Public Hazard Evidence

![Overview Upload Dropzone & Real Public Hazard Evidence](screenshots/light_02_overview_upload_evidence.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_02_overview_upload_evidence.png
- **Local File:** [`light_02_overview_upload_evidence.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_02_overview_upload_evidence.png)
- **What Is Happening:** Mid-page Overview displaying drag-and-drop GeoJSON/CSV custom city builder alongside regional flood/cyclone/wind datasets grounded in public inventories.
- **Working Status & Limitations:** Working: 1-Click Demo Upload, Sample GeoJSON downloader, scenario preset runners, and cross-links to Repair Plan, AI Check, and Data Sources.

## 2. Krypton 3D Studio (Light Mode)

### 03. Krypton 3D Studio — Light Mode Dry Metropolis & Cerulean Sky

![Krypton 3D Studio — Light Mode Dry Metropolis & Cerulean Sky](screenshots/light_03_studio_dry_cerulean_sky.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_03_studio_dry_cerulean_sky.png
- **Local File:** [`light_03_studio_dry_cerulean_sky.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_03_studio_dry_cerulean_sky.png)
- **What Is Happening:** Full 3D urban digital twin under clear azure daytime sky with volumetric clouds, continuous utility distribution arcs, animated road traffic circuits, and real map inventory (23.5 x 24.9 km, 47 utilities, 18,913 buildings, 15,433 road corridors).
- **Working Status & Limitations:** Working: All layer toggles (Ground, Buildings, Roads, Rivers, Flood Water, People Heat, Supply Links), 4 color filters (Real, Vivid, Classic, Bold), Camera presets, and zero intrusive audio on opening.

### 04. 3D Building Selection & Power Feeder Trace (Light Mode)

![3D Building Selection & Power Feeder Trace (Light Mode)](screenshots/light_04_studio_building_click.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_04_studio_building_click.png
- **Local File:** [`light_04_studio_building_click.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_04_studio_building_click.png)
- **What Is Happening:** Clicking directly on an arbitrary structure highlights it on the canvas and opens its ground elevation, floor count, structure height, connected feeder hub, and operational supply status in the right drawer.
- **Working Status & Limitations:** Working: Raycast picking across all 18,913 rendered buildings; Zoom Here camera glide; Inspect Utility Hub jump; double-click street zoom; triple-click fullscreen.

### 05. Fullscreen Studio — Light Glassmorphism Control Dock

![Fullscreen Studio — Light Glassmorphism Control Dock](screenshots/light_05_studio_fullscreen_light_dock.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_05_studio_fullscreen_light_dock.png
- **Local File:** [`light_05_studio_fullscreen_light_dock.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_05_studio_fullscreen_light_dock.png)
- **What Is Happening:** Triple-tapping or clicking Fullscreen expands 3D Studio borderlessly with legible dark-text light glassmorphism controls across filters, cameras, layer toggles, and link channels.
- **Working Status & Limitations:** Working: Every hazard switcher, Start Disaster button, Dry Reset, layer switch, and link filter operates directly inside Fullscreen mode.

## 3. Breaking News Alert System (Live Broadcast Showcase)

### 06. Neon Coastal Harbor — Sandy Beachfront Dry Map (Light Mode)

![Neon Coastal Harbor — Sandy Beachfront Dry Map (Light Mode)](screenshots/light_09_neon_coastal_dry_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_09_neon_coastal_dry_light.png
- **Local File:** [`light_09_neon_coastal_dry_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_09_neon_coastal_dry_light.png)
- **What Is Happening:** Light Mode coastal geography archetype showing sandy coastline, palm clusters, ocean horizon, coastal towers, and elevated bridges.
- **Working Status & Limitations:** Working: Sea Tsunami Wave option becomes enabled specifically when coastal ocean bathymetry is present.

### 07. Breaking News Broadcast — Coastal Sea Tsunami Wave Alert

![Breaking News Broadcast — Coastal Sea Tsunami Wave Alert](screenshots/light_10_breaking_news_tsunami.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_10_breaking_news_tsunami.png
- **Local File:** [`light_10_breaking_news_tsunami.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_10_breaking_news_tsunami.png)
- **What Is Happening:** Coastal Sea Wave Alert triggered on Neon Harbor displaying advancing tsunami crest over sandy shore beneath the live Breaking News glassmorphism broadcast panel.
- **Working Status & Limitations:** Working: Ocean wave inundation rises dynamically across coastal low-elevation facilities and seaside bridges.

## 2. Krypton 3D Studio (Light Mode)

### 08. Severe Cyclone Active — Wind Streaks & Roadblocks (Light Mode)

![Severe Cyclone Active — Wind Streaks & Roadblocks (Light Mode)](screenshots/light_11_studio_cyclone_active_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_11_studio_cyclone_active_light.png
- **Local File:** [`light_11_studio_cyclone_active_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_11_studio_cyclone_active_light.png)
- **What Is Happening:** Light Mode 3D viewport showing dark storm sky, diagonal gusting wind ribbons, felled roadside trees cutting transport corridors, and plain-English causal failure reason in the inspector.
- **Working Status & Limitations:** Working: Rain/Wind streaks, treefall corridor blockers, and causal outage propagation work end-to-end.

### 09. Major Earthquake — Watch Collapse Focus & Fault Links (Light Mode)

![Major Earthquake — Watch Collapse Focus & Fault Links (Light Mode)](screenshots/light_12_studio_earthquake_collapse_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_12_studio_earthquake_collapse_light.png
- **Local File:** [`light_12_studio_earthquake_collapse_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_12_studio_earthquake_collapse_light.png)
- **What Is Happening:** Watch Collapse camera zooms straight onto structurally collapsed buildings with ground fissure cracks and rising dust clouds while keeping continuous utility cables and fault markers legible in Light Mode.
- **Working Status & Limitations:** Working: Rapid collapse physics (<0.85s), ground fractures, dust plumes, and seismic causal inspection.

### 10. With Protection Plan — 3D Emerald & Gold Shields (Light Mode)

![With Protection Plan — 3D Emerald & Gold Shields (Light Mode)](screenshots/light_13_studio_protection_shields_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_13_studio_protection_shields_light.png
- **Local File:** [`light_13_studio_protection_shields_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_13_studio_protection_shields_light.png)
- **What Is Happening:** Displays optimizer-selected protective barriers and mobile generators directly atop protected stations alongside before/after facility and citizen savings banner.
- **Working Status & Limitations:** Working: Only optimizer-chosen MILP interventions receive active 3D shields; Protection Profit panel quantifies saved residents.

### 11. RTX Stills (5) — Zoomed Main Source Evidence Gallery (Light Mode)

![RTX Stills (5) — Zoomed Main Source Evidence Gallery (Light Mode)](screenshots/light_14_studio_rtx_stills_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_14_studio_rtx_stills_light.png
- **Local File:** [`light_14_studio_rtx_stills_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_14_studio_rtx_stills_light.png)
- **What Is Happening:** Automated 5-angle gallery zoomed directly onto the main failing source hub, downstream domino hospital, flooded bridge corridor, panoramic skyline, and protected station in Light Mode.
- **Working Status & Limitations:** Working: Refresh Live Stills shifts camera azimuths for new angles; clicking any still opens lightbox or downloads PNG.

## 4. Data Ingestion & Dependency Analysis (Light Mode)

### 12. Upload & Build 3D City Workspace (Light Mode)

![Upload & Build 3D City Workspace (Light Mode)](screenshots/light_15_upload_studio_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_15_upload_studio_light.png
- **Local File:** [`light_15_upload_studio_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_15_upload_studio_light.png)
- **What Is Happening:** Dataset requirement checklist (GeoJSON/CSV, min 3 facilities, valid lon/lat, name & sector columns) with 4 ready-to-download starter cities (Boron, Cobalt, Radium CSV, Iridium) in crisp Light Mode.
- **Working Status & Limitations:** Working: Upfront schema validator rejects malformed coordinates cleanly; passing uploads build terrain, classify malls/colonies/bridges, generate 20 stress scenarios, and auto-redirect to /twin.

### 13. District Focus — Sub-District & Bounding Box Builder (Light Mode)

![District Focus — Sub-District & Bounding Box Builder (Light Mode)](screenshots/light_16_district_focus_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_16_district_focus_light.png
- **Local File:** [`light_16_district_focus_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_16_district_focus_light.png)
- **What Is Happening:** Independent district cards and optional lat/lon bounding box extractor rendered in Light Mode.
- **Working Status & Limitations:** Working: Selecting any district card constructs a localized high-density sub-twin directly into Krypton 3D Studio.

### 14. Asset Connections — Sector Shapes & Critical Hubs (Light Mode)

![Asset Connections — Sector Shapes & Critical Hubs (Light Mode)](screenshots/light_17_asset_connections_3d_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_17_asset_connections_3d_light.png
- **Local File:** [`light_17_asset_connections_3d_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_17_asset_connections_3d_light.png)
- **What Is Happening:** Interactive 3D Dependency Graph showing distinct facility shapes (Hospital +Cross, Gold Substation Crystal, Fuel Cylinder, Water Tank, Telecom Cone) with Green/Amber/Red rings and Most Critical Facilities ranking table in Light Mode.
- **Working Status & Limitations:** Working: Filter by Online/Backup/Offline, add custom redundant backup feeders, or click any hub to trace downstream cascades.

## 5. AI Model Results & Evaluation Proof (Light Mode)

### 15. AI Risk Calculator — Plain-English Simple View Results (Light Mode)

![AI Risk Calculator — Plain-English Simple View Results (Light Mode)](screenshots/light_19_ai_simple_summary_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_19_ai_simple_summary_light.png
- **Local File:** [`light_19_ai_simple_summary_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_19_ai_simple_summary_light.png)
- **What Is Happening:** Light Mode AI Risk Calculator summary cards (19 Places Very Likely to Fail, 100% Prediction Accuracy matching city tests, 84% Certainty, 5,67,118 Residents Affected) above the Building-by-Building Forecast table translating GNN+Ensemble predictions into clear English reasons.
- **Working Status & Limitations:** Working: Filter chips switch between All Buildings, High Risk (>=70%), and Borderline Cases.

### 16. AI Building-by-Building Forecast — Opaque Light Sticky Header

![AI Building-by-Building Forecast — Opaque Light Sticky Header](screenshots/light_20_ai_simple_scrolled_table_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_20_ai_simple_scrolled_table_light.png
- **Local File:** [`light_20_ai_simple_scrolled_table_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_20_ai_simple_scrolled_table_light.png)
- **What Is Happening:** Scrolled Building-by-Building table in Light Mode proving clean opaque white sticky column header alignment and crisp plain-English risk causes per substation, water plant, pump station, and hospital.
- **Working Status & Limitations:** Working: Eliminates table scroll overlap while surfacing actionable facility outage probabilities.

### 17. AI Model Results (Expert View) — 7-Model Unseen-City Benchmark Table

![AI Model Results (Expert View) — 7-Model Unseen-City Benchmark Table](screenshots/light_21_ai_expert_benchmarks_top.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_21_ai_expert_benchmarks_top.png
- **Local File:** [`light_21_ai_expert_benchmarks_top.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_21_ai_expert_benchmarks_top.png)
- **What Is Happening:** Expert Validation Panel displaying strict unseen-city split evaluation (367 train / 86 val / 87 locked test cities = 40,504 unseen test nodes across 696 scenarios on NVIDIA GeForce RTX 4050) and full side-by-side comparison table across all 7 trained classifiers (Meta-Stacked Calibrated Ensemble reaching 97.27% accuracy, 0.9969 ROC-AUC, 0.9985 PR-AUC, 0.9937 cascade-only ROC-AUC; CascadeGNN-JK 5-Hop GATv2+SAGE reaching 97.23% accuracy and 0.9967 ROC-AUC in 99.57 ms).
- **Working Status & Limitations:** Working: Transparently exposes exact metrics across both full graph nodes and cascade-only non-directly-hit nodes; Limitation: Trained on synthetic generated city topologies calibrated to real DEM/OSM distributions.

### 18. AI Model Results — Validation Stack Weights & Impact Regressors

![AI Model Results — Validation Stack Weights & Impact Regressors](screenshots/light_22_ai_expert_regressors_weights.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_22_ai_expert_regressors_weights.png
- **Local File:** [`light_22_ai_expert_regressors_weights.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_22_ai_expert_regressors_weights.png)
- **What Is Happening:** Shows validation-selected ensemble stacking weights (CascadeGNN 51.22%, LightGBM 46.20%, PyTorch Residual MLP 2.58%), Scenario Impact Regressors (Service Disruption % GNN+Topology Ensemble R²=0.9327, MAE=2.88%), and top XGBoost engineered drivers.
- **Working Status & Limitations:** Working: Stacked calibrator trained strictly on held-out validation logits prevents overfitting.

### 19. AI Model Results — Top Feature Drivers & Zero-Leakage Audit

![AI Model Results — Top Feature Drivers & Zero-Leakage Audit](screenshots/light_23_ai_expert_feature_drivers_leakage.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_23_ai_expert_feature_drivers_leakage.png
- **Local File:** [`light_23_ai_expert_feature_drivers_leakage.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_23_ai_expert_feature_drivers_leakage.png)
- **What Is Happening:** Top engineered physical & graph drivers (eng_topo_risk_5hop 40.6%, eng_backup_exhaustion_risk 8.8%, eng_spof_power_reach 6.2%, eng_hop_decay_reach 6.1%, is_direct_t0_failure 5.9%) alongside explicit Zero Data Leakage Audit (all post-simulation outcome columns excluded from inputs).
- **Working Status & Limitations:** Working: Verifies 74 node + 35 scenario features are strictly pre-simulation at t=0.

## 6. Optimization, Human Impact & Datasets (Light Mode)

### 20. Protection Planner — MILP Optimization & Before/After Divider (Light Mode)

![Protection Planner — MILP Optimization & Before/After Divider (Light Mode)](screenshots/light_24_protection_planner_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_24_protection_planner_light.png
- **Local File:** [`light_24_protection_planner_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_24_protection_planner_light.png)
- **What Is Happening:** Light Mode Protection Planner displaying HiGHS MILP budget summary ($135k of $160k budget saving +4,17,365 citizens & +13 facilities, 35% drop in disruption), Before vs After drag divider, prioritized step cards, and full evaluated action matrix.
- **Working Status & Limitations:** Working: Exact 0-1 knapsack optimization; interactive drag handle glides between baseline losses and recommended protection outcomes.

### 21. People & Reports — Human Impact & 60-Run Weather Uncertainty (Light Mode)

![People & Reports — Human Impact & 60-Run Weather Uncertainty (Light Mode)](screenshots/light_25_people_and_reports_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_25_people_and_reports_light.png
- **Local File:** [`light_25_people_and_reports_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_25_people_and_reports_light.png)
- **What Is Happening:** Light Mode citizen impact metrics (5,46,711 affected residents, 6 hospitals offline, 66.7% drinking water loss), Monte Carlo 60-storm boundary uncertainty range (518k-820k hit, 64% Weather Prediction Clarity), and one-click Export PDF/CSV/GeoJSON/Mail bar.
- **Working Status & Limitations:** Working: Quantifies boundary-uncertain nodes; Export PDF simulates peak disaster, captures zoomed evidence photos, builds plain-English report, and resets.

### 22. City Data & Maps — 70 Cataloged Datasets & Live Sample Inspector (Light Mode)

![City Data & Maps — 70 Cataloged Datasets & Live Sample Inspector (Light Mode)](screenshots/light_26_datasets_catalog_preview_light.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_26_datasets_catalog_preview_light.png
- **Local File:** [`light_26_datasets_catalog_preview_light.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_26_datasets_catalog_preview_light.png)
- **What Is Happening:** Light Mode Dataset Library (15 Weather & Flood files, 17 Maps & Elevation files, 6 Utility Benchmarks, 1,165 MB total) with live row preview table open on the right.
- **Working Status & Limitations:** Working: Clearly labels Real Public Data, Processed Real Data, Engineering Benchmarks, and Simulation Labels with starter test kit buttons.

## 4. Dependencies & Cascade Simulator (Light Mode)

### 23. Disaster Simulator & Scannable QR Mobile Master Portal

![Disaster Simulator & Scannable QR Mobile Master Portal](screenshots/light_18_disaster_simulator_qr.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_18_disaster_simulator_qr.png
- **Local File:** [`light_18_disaster_simulator_qr.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_18_disaster_simulator_qr.png)
- **What Is Happening:** Interactive hazard parameter sliders, Coastal Tsunami / Cyclone / Earthquake / Flood auto-presets with plain-English explanation, and high-contrast scannable QR Code pairing the PC session to any smartphone on the same Wi-Fi LAN or live cloud URL.
- **Working Status & Limitations:** Working: Verified in Playwright (QR SVG renders cleanly and switches desktop directly into Krypton 3D Studio on scan).

## 7. Mobile QR Master Control Portal (Light Mode)

### 24. Phone Master Control Portal — Live Paired Studio Remote

![Phone Master Control Portal — Live Paired Studio Remote](screenshots/light_27_mobile_master_portal.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_27_mobile_master_portal.png
- **Local File:** [`light_27_mobile_master_portal.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_27_mobile_master_portal.png)
- **What Is Happening:** Touch-first smartphone portal opened from the QR code: shows PC Paired status, one-tap Sound On/Off sync, city & camera controls, hazard launchpad, and facility Collapse / Cut Utility Links buttons.
- **Working Status & Limitations:** Working: Verified E2E bidirectional sound sync and instant automatic PC navigation to /twin.

### 25. Desktop Krypton 3D Studio Auto-Redirected & Zoomed After Mobile Collapse

![Desktop Krypton 3D Studio Auto-Redirected & Zoomed After Mobile Collapse](screenshots/light_28_studio_mobile_collapse_focus.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_28_studio_mobile_collapse_focus.png
- **Local File:** [`light_28_studio_mobile_collapse_focus.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_28_studio_mobile_collapse_focus.png)
- **What Is Happening:** Desktop Krypton 3D Studio after tapping 'Collapse Building' on the phone: automatically redirected into /twin, zoomed the 3D camera directly onto the collapsed node, updated sidebar failure telemetry, and displays 'Phone Paired' in the header.
- **Working Status & Limitations:** Working: Camera focus, Building & Utility inspector, and live cascade graph update synchronously.

### 26. Mobile Portal Synced Destroyed Facilities & Cut Network Links Feed

![Mobile Portal Synced Destroyed Facilities & Cut Network Links Feed](screenshots/light_29_mobile_destroyed_cut_links.png)

- **Server Image URL:** http://127.0.0.1:8091/api/v1/tour/screenshots/light_29_mobile_destroyed_cut_links.png
- **Local File:** [`light_29_mobile_destroyed_cut_links.png`](file:///C:/Users/Aryan kumar/Downloads/SARATHI_Slide_Presentation/screenshots/light_29_mobile_destroyed_cut_links.png)
- **What Is Happening:** Phone screen live feed right after collapsing a facility and cutting feeder links: displays total destroyed buildings, residents impacted, tap-to-zoom destroyed assets list, and exact severed Source -> Target utility channels.
- **Working Status & Limitations:** Working: Live sub-second state sync between desktop simulation engine and handheld remote controller.
