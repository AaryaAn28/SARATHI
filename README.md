<div align="center">

<img src="./assets/sarathi-hero.svg" alt="S.A.R.A.T.H.I / CASCADETWIN Animated Hero Banner" width="100%" />

# S.A.R.A.T.H.I — Smart Disaster Infrastructure Dependency Analyzer (`CASCADETWIN`)

**Real-Time 3D Urban Digital Twin, Cross-Sector Cascading Failure Simulator, 5-Hop GNN Ensemble (`0.9969 ROC-AUC`) & HiGHS MILP Budget Optimizer**

<p>
  <a href="https://sarathi-cascadetwin.onrender.com">
    <img src="https://img.shields.io/badge/LIVE_DEMO-sarathi--cascadetwin.onrender.com-1e6b47?style=for-the-badge&logo=render&logoColor=white" alt="Live Demo" />
  </a>
  &nbsp;
  <a href="https://render.com/deploy?repo=https://github.com/AaryaAn28/SARATHI">
    <img src="https://render.com/images/deploy-to-render-button.svg" alt="Deploy to Render" />
  </a>
  &nbsp;
  <img src="https://img.shields.io/badge/ROC--AUC-0.9969-0284c7?style=for-the-badge" alt="ROC-AUC 0.9969" />
  <img src="https://img.shields.io/badge/Accuracy-97.27%25-10b981?style=for-the-badge" alt="Accuracy 97.27%" />
  <img src="https://img.shields.io/badge/FastAPI-0.141+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/PyTorch_Geometric-5--Hop_GNN-ee4c2c?style=for-the-badge&logo=pytorch&logoColor=white" alt="PyG" />
</p>

> **Live Web Application:** [**https://sarathi-cascadetwin.onrender.com**](https://sarathi-cascadetwin.onrender.com)

> **Simulated Decision-Support Prototype Notice:** Public basemaps, elevation tiles (Copernicus DEM GLO-30), OpenStreetMap footprints/roads, WorldPop density rasters, and hazard archives anchor the digital twin. Cross-sector utility linkages and cascade outage simulations are engineering decision-support models — **not** live emergency dispatch telemetry.

</div>

---

## Animated System Pipeline

<img src="./assets/sarathi-cascade-flow.svg" alt="S.A.R.A.T.H.I Animated Pipeline Flow" width="100%" />

```mermaid
flowchart LR
    A[Public GIS & Custom CSV/GeoJSON] --> B[Urban Topology Builder]
    B --> C[NetworkX Multi-Layer Cascade Engine]
    C --> D[5-Hop GATv2+SAGE GNN + LightGBM Ensemble]
    C --> E[HiGHS 0-1 MILP Protection Planner]
    B --> F[Three.js 3D Studio + Breaking News Broadcast]
    D --> F
    E --> F
    F --> G[Chromium Auto-Capture Executive PDF]
```

---

## Why S.A.R.A.T.H.I Exists

Flooding a single primary power substation or felling trees across a bridge corridor rarely stops at one asset: pumps lose electricity, treatment plants stall, hospital fuel backups drain, and telecom relays drop simultaneously. Ignoring cross-sector interdependencies underestimates affected citizens by over **100%**.

**S.A.R.A.T.H.I / CASCADETWIN** unifies physics-based domino cascade simulation, explainable multi-model AI forecasting, exact budget optimization, and an interactive multi-kilometer 3D digital twin into one plain-English operational studio.

---

## Light-Mode Visual Walkthrough

| Overview Command Centre | Krypton 3D Studio & Sky Engine |
| :---: | :---: |
| <img src="./reports/screenshots/light_01_overview_top.png" width="460" /> | <img src="./reports/screenshots/light_03_studio_dry_cerulean_sky.png" width="460" /> |
| **Live Breaking News Emergency Broadcast** | **Major Earthquake Collapse & Fault Links** |
| <img src="./reports/screenshots/light_10_breaking_news_tsunami.png" width="460" /> | <img src="./reports/screenshots/light_12_studio_earthquake_collapse_light.png" width="460" /> |
| **AI Model Unseen-City Benchmark Results** | **HiGHS MILP Protection & Before/After Split** |
| <img src="./reports/screenshots/light_21_ai_expert_benchmarks_top.png" width="460" /> | <img src="./reports/screenshots/light_24_protection_planner_light.png" width="460" /> |
| **Disaster Simulator + Scannable QR Portal Card** | **Phone Master Control & Live 3D Collapse Sync** |
| <img src="./reports/screenshots/light_18_disaster_simulator_qr.png" width="460" /> | <img src="./reports/screenshots/light_28_studio_mobile_collapse_focus.png" width="460" /> |

---

## Core Capabilities

- **Multi-Kilometer 3D Digital Twin Studio (`/twin`)**:
  - Real DEM relief (`23.5 x 24.9 km` Krypton Urban Grid, Argon River Delta, Helium Mountain Ridge, Neon Coastal Beach, Xenon Industrial Zone, Hydrogen Coastal Plain), volumetric cumulus sky, continuous utility arcs (Electricity, Water, Fuel, Drainage, Roads, Telecom), animated closed traffic loops, and Relief Helicopters.
  - Click **any** building on the canvas to inspect floor height, ground elevation, and power/water feeder; double-tap to zoom in; triple-tap for High-Contrast Light & Dark Fullscreen Studio.
  - **4 Physics-Driven Disaster Modes**: Heavy Rain & Monsoon Flood, Coastal Sea Tsunami Wave, Severe Cyclone (swirling wind gusts + felled trees blocking corridors), and Major Earthquake (instant structural collapse, ground fissures, dust clouds, and Watch Collapse camera focus).
- **Live Full-Screen Breaking News Alert**:
  - Launches synchronously over the moving 3D drone camera with pulsing ticker, flip-board hazard tag, `OdometerNumber` KPI cards, citizen safety steps, and 60-second hazard soundscapes scoped strictly to `/twin`.
- **Upload & Build Any City (`GeoJSON` / `CSV`) (`/upload-studio`)**:
  - Validates coordinates, geometry, and naming schema upfront; auto-classifies hospitals, malls, bridges, housing blocks, and utilities; generates 20 site stress scenarios for residual AI calibration; redirects straight into interactive `/twin`.
  - Ready-to-download starter kits included in [`testing/`](./testing): `boron_coastal_harbor.geojson`, `cobalt_mountain_grid.geojson`, `radium_metro_corridor.csv`, and `iridium_industrial_delta.geojson`.
- **3D Asset Connections (`/graph`) & Cascade Simulator (`/cascade`) + Phone QR Remote Portal (`/remote/:sessionId`)**:
  - Distinct sector 3D geometry (Hospital `+Cross`, Gold Power Crystal, Fuel Tank, Water Cylinder, Telecom Mast) with Green/Amber/Red operational halos and Hour-by-Hour timeline playback across River Flood, Coastal Tsunami Surge, Severe Cyclone, Earthquake, Power Grid Outage, and Manual Shutdown modes.
  - Built-in **Scannable QR Master Control Portal**: scanning the QR code on `/cascade` opens a mobile control panel (`/remote/:sessionId`) on any smartphone over Wi-Fi LAN or live HTTPS, automatically switches the desktop browser straight into **Krypton 3D Studio (`/twin`)**, syncs audio on/off live, triggers disasters, and lets presenters tap **Collapse Building** or **Cut Utility Links** to fly the desktop 3D camera onto the damaged asset while streaming destroyed facilities and severed feeder links back to the phone screen.
- **Explainable AI Risk Calculator (`/ai`), Supported vs Unsupported Protection Planner (`/optimize`) & Fast PDF Reports (`/impact`)**:
  - Starts in crisp **Light Mode** directly on `/overview`, with optimized WebGL studio rendering (GLB template caching, single-pass ACES tone mapping, `webglcontextlost` recovery) and gzip-cached city graphs.
  - **AI Risk Calculator (`/ai`)** explains *why* every building received its outage score (barrier headroom, ground elevation, backup hours, upstream feeders) and lets you expand `Supports X Downstream` to trace dependent hospitals, pumps, and towers.
  - **HiGHS MILP Protection Planner (`/optimize`)** solves exact CapEx budgets (`+4,17,365` residents protected for `$135k` out of `$160k`), explains why every action was picked or skipped, and includes a **Show Supported vs Unsupported** inspector + single-action modal (`If Fixed, See What It Supports & Misses`) showing directly hardened facilities, downstream cascading rescues, and remaining gaps with 1-click `+Fund Fix`.
  - Visualized via interactive **Before vs After Drag Divider** and fast compressed-plate Chromium PDF reports.

---

## AI Training Methodology & Unseen-City Evaluation Results

- **Zero-Leakage City-Graph Isolation**: **540 diverse city graphs** (`seed=2026`) split strictly by `city_graph_id`: **367 Train Cities (177,144 nodes / 2,936 scenarios)**, **86 Val Cities (41,040 nodes / 688 scenarios)**, and **87 Locked Unseen Test Cities (40,504 nodes / 696 scenarios)** trained on NVIDIA GeForce RTX 4050 GPU.
- **Pre-Simulation Feature Engineering**: **74 node features + 35 enriched scenario features** extracted cleanly at `t=0` (elevation headroom, flood wall margin, wind tolerance, backup autonomy, `min_hop_dist_to_t0`, `eng_hop_decay_reach`, `eng_topo_risk_5hop`, `eng_spof_power_reach`, `eng_backup_exhaustion_risk`).
- **Benchmark Results (40,504 Unseen Test Nodes)**:

| Model | Accuracy | F1 Score | ROC-AUC | PR-AUC | Cascade-Only ROC-AUC | Critical Recall | Inference Speed |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| LogisticRegression (Baseline) | 93.02% | 0.9481 | 0.9826 | 0.9917 | 0.9645 | 94.07% | 10.84 ms |
| PyTorch Residual MLP | 94.12% | 0.9567 | 0.9862 | 0.9936 | 0.9717 | 96.36% | 33.89 ms |
| HistGradientBoosting | 94.31% | 0.9580 | 0.9878 | 0.9943 | 0.9748 | 95.91% | 557.82 ms |
| LightGBM | 94.32% | 0.9582 | 0.9884 | 0.9946 | 0.9762 | 95.90% | 55.72 ms |
| XGBoost | 94.86% | 0.9621 | 0.9892 | 0.9950 | 0.9778 | 96.29% | 55.22 ms |
| **CascadeGNN-JK (5-Hop GATv2+SAGE)** | **97.23%** | **0.9796** | **0.9967** | **0.9984** | **0.9932** | **97.21%** | **99.57 ms** |
| **Meta-Stacked Calibrated Ensemble** | **97.27%** | **0.9800** | **0.9969** | **0.9985** | **0.9937** | **97.75%** | **802.21 ms** |

- **Scenario Disruption Regressor**: `GNN+Topology Ensemble Regressor` predicts city-wide `Service Disruption %` at **R² = 0.9327 (MAE = 2.88%, RMSE = 9.01%)**.

---

## Dependencies & Tech Stack

| Layer | Libraries & Frameworks |
| :--- | :--- |
| **Backend & API** | `FastAPI`, `Uvicorn`, `Pydantic`, `Python-Multipart` |
| **Simulation & MILP** | `NetworkX`, `SciPy (HiGHS MILP)`, `NumPy`, `Pandas` |
| **AI / Deep Learning** | `PyTorch (CPU/CUDA)`, `PyTorch Geometric (GATv2Conv + SAGEConv)`, `XGBoost`, `LightGBM`, `Scikit-Learn`, `Joblib` |
| **Geospatial & Reporting** | `GeoPandas`, `Shapely`, `PyProj`, `Rasterio`, `xarray`, `netCDF4`, `Matplotlib`, `Headless Chromium PDF`, `Pillow`, `qrcode` |
| **Frontend & 3D** | `React 18`, `TypeScript`, `Vite`, `TailwindCSS`, `Three.js`, `Zustand`, `Axios`, `Lucide Icons` |

---

## Deploying to Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/AaryaAn28/SARATHI)

This repository includes pre-configured [`render.yaml`](./render.yaml), multi-stage [`Dockerfile`](./Dockerfile), [`.dockerignore`](./.dockerignore), and clean [`requirements.txt`](./requirements.txt):

1. Click **Deploy to Render** above (or connect `AaryaAn28/SARATHI` as a Blueprint / Web Service in Render).
2. Render automatically uses `render.yaml` (`runtime: docker`) on Python 3.12 (`MALLOC_ARENA_MAX=2`, single-thread BLAS/LOKY, and auto `SARATHI_LOW_MEM=1` cloud memory mode) to keep container RAM well within Render Free Tier's `512 MB` limit (~`173 MB` boot RSS, ~`315 MB` peak across 3D twins, LightGBM/HistGB inference, and HiGHS optimization) while still running the full PyTorch + 5-Hop GNN + XGBoost stack on GPU/local machines.
3. Health probe verifies live readiness at `GET /api/v1/system/health`.

---

## Running Locally

```bash
# 1. Install Python dependencies (use CPU PyTorch wheel or GPU wheel)
pip install -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu

# 2. Build React 3D Frontend
cd web && npm install && npm run build && cd ..

# 3. Start Unified FastAPI + Frontend Server
PYTHONPATH=src python -m uvicorn api.app:app --app-dir src --host 0.0.0.0 --port 8091
```

Open `http://127.0.0.1:8091` in your browser.
