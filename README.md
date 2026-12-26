<div align="center">

<img src="./assets/sarathi-hero.svg" alt="S.A.R.A.T.H.I / CASCADETWIN Animated Hero Banner" width="100%" />

# S.A.R.A.T.H.I. — Smart Disaster Infrastructure Dependency Analyzer (`CASCADETWIN`)

**DECODEP Hackathon (`DIS04`)** · *3D Urban Digital Twin · 5-Hop GNN Ensemble (`0.9969 ROC-AUC`) · HiGHS MILP Optimizer · Phone QR Remote*

<p>
  <img src="https://img.shields.io/badge/HACKDAY_2.0-2nd_Place-c0c0c0?style=for-the-badge" alt="HackDay 2.0 — 2nd Place" />
  <a href="https://sarathi-cascadetwin.onrender.com">
    <img src="https://img.shields.io/badge/LIVE_DEMO-sarathi--cascadetwin.onrender.com-1e6b47?style=for-the-badge&logo=render&logoColor=white" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/ROC--AUC-0.9969_Unseen-0284c7?style=for-the-badge" alt="ROC-AUC 0.9969" />
  <img src="https://img.shields.io/badge/Accuracy-97.27%25-10b981?style=for-the-badge" alt="Accuracy 97.27%" />
  <img src="https://img.shields.io/badge/PyTorch_Geometric-5--Hop_GNN-ee4c2c?style=for-the-badge&logo=pytorch&logoColor=white" alt="PyG" />
  <img src="https://img.shields.io/badge/HiGHS-0--1_MILP-f59e0b?style=for-the-badge" alt="HiGHS MILP" />
</p>

> **Live Web App:** [`https://sarathi-cascadetwin.onrender.com`](https://sarathi-cascadetwin.onrender.com) · **GitHub:** [`AaryaAn28/SARATHI`](https://github.com/AaryaAn28/SARATHI) *(hackathon mirror: [`SARATHI---decodep`](https://github.com/AaryaAn28/SARATHI---decodep))*

> **Simulated Decision-Support Notice:** Public Copernicus DEM GLO-30 tiles, OpenStreetMap footprints/roads, WorldPop rasters, and hazard archives anchor the 3D twin. Cross-sector utility cascades are engineering decision-support simulations — **not** live emergency dispatch telemetry.

</div>

---

## 🥈 HackDay 2.0 · 2nd Place

> **THE ODRISCOLLS** secured **2nd place** at DECODEP HackDay 2.0 with **S.A.R.A.T.H.I. / CASCADETWIN**, developed for the **DIS04 — Smart Disaster Infrastructure Dependency Analyzer** challenge.

This recognition celebrates our work on disaster-resilience simulation, graph-based intelligence and budget-constrained infrastructure protection.

---

## Animated System Pipeline

<img src="./assets/sarathi-flow.svg" alt="S.A.R.A.T.H.I Animated Pipeline Flow" width="100%" />

```mermaid
flowchart LR
    A[Public GIS / Custom<br/>GeoJSON & CSV Upload] --> B[Urban Topology Builder<br/>Power · Water · Fuel · Net]
    B --> C[NetworkX Multi-Layer<br/>Cascade Simulator]
    C --> D[5-Hop GATv2+SAGE GNN<br/>+ LightGBM/XGB Ensemble]
    C --> E[HiGHS 0-1 MILP<br/>Protection Planner]
    D --> F[Three.js 3D Studio<br/>+ QR Phone Master Control]
    E --> F
    F --> G[Chromium Auto-Capture<br/>Executive PDF Report]
```

---

## Light-Mode Hero Screenshots (Main Features)

| 3D Asset Connections & Critical Ranking (117 links) | Krypton 3D Digital Twin Studio |
| :---: | :---: |
| <img src="./assets/screenshots/01_overview_command_centre.png" width="460" /> | <img src="./assets/screenshots/02_krypton_3d_studio.png" width="460" /> |
| **Live Full-Screen Breaking News Tsunami Alert** | **Major Earthquake Structural Collapse & Fault Links** |
| <img src="./assets/screenshots/03_breaking_news_tsunami.png" width="460" /> | <img src="./assets/screenshots/04_earthquake_collapse_3d.png" width="460" /> |
| **Cascade Simulator + Scannable QR Remote Card** | **Unseen-City AI & 5-Hop GNN Benchmarks** |
| <img src="./assets/screenshots/05_cascade_simulator_qr.png" width="460" /> | <img src="./assets/screenshots/06_ai_gnn_benchmarks.png" width="460" /> |
| **HiGHS MILP Budget Optimizer & Before/After Split** | **Phone Master Portal Live 3D Collapse Sync** |
| <img src="./assets/screenshots/07_highs_milp_optimizer.png" width="460" /> | <img src="./assets/screenshots/08_mobile_remote_sync_3d.png" width="460" /> |

---

## Unseen-City AI Benchmark (87 Locked Cities · 40,504 Nodes)

<img src="./assets/sarathi-stats.svg" alt="S.A.R.A.T.H.I Animated Benchmark Stats" width="100%" />

**Zero-Leakage City-Graph Split (`seed=2026`, NVIDIA RTX 4050):** `367` Train Cities (`177,144` nodes) · `86` Val Cities (`41,040` nodes) · `87` Locked Unseen Test Cities (`40,504` nodes). **Disruption Regressor:** `R² = 0.9327` (`MAE = 2.88%`, `RMSE = 9.01%`).

---

## Signature Capabilities

- **Multi-Kilometer 3D Digital Twin (`/twin`):** Real DEM relief (`23.5 × 24.9 km` Krypton Grid + 5 city archetypes), volumetric sky, utility arcs (Electricity, Water, Fuel, Drainage, Roads, Telecom), animated traffic, relief helicopters, and **4 physics-driven disasters** (Monsoon Flood, Coastal Tsunami, Severe Cyclone with felled trees, Earthquake structural collapse).
- **Live Breaking News Emergency HUD:** Full-screen broadcast overlay synchronized with moving 3D drone camera, odometer KPIs, hazard soundscapes, and citizen safety steps.
- **Upload Any City (`/upload-studio`):** Accepts custom `GeoJSON`/`CSV` with upfront validation and 20 site stress scenarios for residual AI calibration (4 starter kits included in `testing/`).
- **QR Phone Master Control Portal (`/remote/:sessionId`):** Scan the QR code on `/cascade` to steer the desktop 3D studio live from any smartphone — trigger disasters, toggle audio, collapse buildings, or sever utility feeder links and watch the desktop camera fly right to the damaged node!
- **HiGHS 0-1 MILP Protection Planner (`/optimize`):** Exact CapEx optimization (e.g., `+4,17,365` residents protected for `$135k / $160k`), interactive **Before vs After Drag Divider**, and a **Supported vs Unsupported** downstream rescue inspector.
- **Low-Memory Render Free-Tier Cloud Mode:** Runs cleanly inside `512 MB` RAM (`~173 MB` boot RSS, `~315 MB` peak) while retaining full PyTorch + 5-Hop GNN + XGBoost capability locally/GPU.

---

## Run Locally

```bash
git clone https://github.com/AaryaAn28/SARATHI.git
cd SARATHI
pip install -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu
cd web && npm install && npm run build && cd ..
PYTHONPATH=src python -m uvicorn api.app:app --app-dir src --host 0.0.0.0 --port 8091
```


---

## Benefits, Pros, Cons & How It Stands Out

### Real-World Benefits
- Reveals hidden domino failures across power, water, fuel, drainage, road, and telecom lifelines — preventing >100% underestimation of disaster impact.
- Lets city planners test **any custom GeoJSON/CSV city layout** and instantly see which exact substations/pumps create the biggest cascade risk.
- Converts tight emergency budgets into exact, defensible protection plans (**`+4,17,365` citizens protected for `$135k/$160k`** via HiGHS MILP).
- Produces fast auto-captured **executive PDF reports** and live **Breaking News** briefings easy enough for non-technical decision makers.

### Pros (Verified Strengths)
- **+** **`0.9969` ROC-AUC / `97.27%` Accuracy** across `87` totally unseen locked test cities (`40,504` nodes); disruption regressor `R² = 0.9327` (`MAE 2.88%`).
- **+** Multi-kilometer **Three.js 3D Digital Twin** grounded in Copernicus DEM GLO-30, OSM footprints/roads, and WorldPop density with 4 physics-driven disasters.
- **+** **Scannable QR Phone Master Portal** lets presenters control disasters, collapse buildings, and sever links live from a smartphone with synced 3D camera flight.
- **+** Engineered to run on **Render's `512 MB` free tier** (`~173 MB` boot / `~315 MB` peak RSS) — actually live and clickable right now!

### Cons & Current Limitations (Honest Trade-Offs)
- **−** Cross-sector utility linkages and cascade dynamics are simulated engineering decision-support models — **not** live SCADA or emergency dispatch telemetry.
- **−** GNN models were trained on synthetic-yet-diverse generated city graphs (`540` graphs); real city deployments require utility-verified topology and historical outage calibration.
- **−** Render Free Tier low-memory mode swaps out the full GPU PyTorch/GNN stack for lightweight tabular inference (`LightGBM`/`HistGB`) to avoid OOM kills.
- **−** Initial cold-start on Render Free Tier takes ~30–50 seconds if the service has slept.

### How It Stands Out
- ★ Combines **5-Hop GATv2+SAGE GNN + exact HiGHS 0-1 MILP + custom city upload + Breaking News 3D studio + smartphone QR remote + automated PDF** in one cohesive app.
- ★ Zero-leakage city-graph splitting proves generalization on **87 unseen cities**, not just random node shuffles.
- ★ Interactive **Supported vs Unsupported** downstream rescue inspector explains *why* each rupee spent saved downstream hospitals and pumps.

---

<div align="center">
  <sub>DECODEP Hackathon (`DIS04`) · Built by <b>Aryan Kumar Sahoo</b> & Team THE ODRISCOLLS</sub>
</div>
