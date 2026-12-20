# CASCADETWIN Dataset Library & Provenance Catalog

- **Updated:** 2026-12-20T04:26:42Z
- **Total Cataloged Datasets:** 71
- **Total Storage Footprint:** 1165.02 MB

## Provenance Classification Summary

| Category | Count |
|---|---|
| `DERIVED_DATA` | 1 |
| `PUBLIC_BENCHMARK_DATA` | 6 |
| `REAL_WORLD_GEOGRAPHIC_DATA` | 17 |
| `REAL_WORLD_OBSERVATIONS` | 15 |
| `RESEARCH_DATA` | 28 |
| `SIMULATION_GENERATED_LABELS` | 3 |
| `SYNTHETIC_DATA` | 1 |

## Detailed Dataset Records

### India Flood Inventory-Impacts Processed (Odisha & Bhubaneswar Corridor Subset) (`india_flood_inventory_impacts_processed`)

- **Classification:** `DERIVED_DATA`
- **Source / Publisher:** Derived from Zenodo 16994648 India_Flood_Inventory_v3.csv (CASCADETWIN Data Pipeline (derived from IIT Delhi IFI-Impacts))
- **URL:** https://zenodo.org/api/records/16994648
- **License:** CC BY-NC 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** Odisha State (highlighting Khordha/Bhubaneswar, Cuttack, Puri, Jagatsinghpur, Kendrapara)
- **Temporal Coverage:** 1967-2023
- **Resolution / Units:** Event / District level | events, counts, days
- **Format / Path:** `CSV` — `data/processed/india_flood_inventory_impacts_processed.csv` (0.058 MB)
- **SHA-256:** `1393436fe4129283df57d317bee96aed0139cf11aabccd8b229f440427dc2b21`
- **Records / CRS:** 157 | None
- **Description:** Filtered Odisha historical flood inventory with corridor district flags.
- **Quality & Limitations:** Historical district names vary (Orissa vs Odisha, Khordha vs Khurda, Undivided Puri pre-1993); missing impact values preserved as NaN.
- **Processing History:** Filtered raw IFI v3 for Odisha/Orissa and flagged Mahanadi delta / Bhubaneswar corridor districts.
- **Intended Use in CASCADETWIN:** Disaster Scenario Studio historical event templates and severity validation.

### EPANET Water Benchmark Net1 (`benchmark_epanet_net1`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** OpenWaterAnalytics / EPANET Example Networks (US EPA / OpenWaterAnalytics)
- **URL:** https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net1.inp
- **License:** MIT / Public Domain
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar WATCO system)
- **Temporal Coverage:** 24-48h hydraulic simulation
- **Resolution / Units:** Junction, pipe, pump, tank level | meters head, LPS/GPM flow
- **Format / Path:** `INP + JSON` — `data/external/public_benchmarks/water/Net1.inp` (0.006 MB)
- **SHA-256:** `7dc5446f381d1c788ac144860da79e443bff2d80bacf7ed3cc5669a41f92beeb`
- **Records / CRS:** 9 | None
- **Description:** Hydraulic benchmark (9 junctions, 12 pipes, 1 pumps) simulated in WNTR/EPANET including pump-trip outage test.
- **Quality & Limitations:** Example hydraulic benchmark only; does not depict Bhubaneswar municipal pipe layout.
- **Processing History:** Downloaded .inp network and executed baseline + pump-outage hydraulic simulation via WNTR EpanetSimulator.
- **Intended Use in CASCADETWIN:** Water pressure-loss propagation calibration when power loss shuts down pumping stations.

### EPANET Water Benchmark Net2 (`benchmark_epanet_net2`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** OpenWaterAnalytics / EPANET Example Networks (US EPA / OpenWaterAnalytics)
- **URL:** https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net2.inp
- **License:** MIT / Public Domain
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar WATCO system)
- **Temporal Coverage:** 24-48h hydraulic simulation
- **Resolution / Units:** Junction, pipe, pump, tank level | meters head, LPS/GPM flow
- **Format / Path:** `INP + JSON` — `data/external/public_benchmarks/water/Net2.inp` (0.014 MB)
- **SHA-256:** `8f82ee1a2eba0fd11ccde4ca7aaf0eab1900bf263b1d6891c638b5ee1b30cec4`
- **Records / CRS:** 35 | None
- **Description:** Hydraulic benchmark (35 junctions, 40 pipes, 0 pumps) simulated in WNTR/EPANET including pump-trip outage test.
- **Quality & Limitations:** Example hydraulic benchmark only; does not depict Bhubaneswar municipal pipe layout.
- **Processing History:** Downloaded .inp network and executed baseline + pump-outage hydraulic simulation via WNTR EpanetSimulator.
- **Intended Use in CASCADETWIN:** Water pressure-loss propagation calibration when power loss shuts down pumping stations.

### EPANET Water Benchmark Net3 (`benchmark_epanet_net3`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** OpenWaterAnalytics / EPANET Example Networks (US EPA / OpenWaterAnalytics)
- **URL:** https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net3.inp
- **License:** MIT / Public Domain
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar WATCO system)
- **Temporal Coverage:** 24-48h hydraulic simulation
- **Resolution / Units:** Junction, pipe, pump, tank level | meters head, LPS/GPM flow
- **Format / Path:** `INP + JSON` — `data/external/public_benchmarks/water/Net3.inp` (0.029 MB)
- **SHA-256:** `d95b068194ba747605bea851d608333e577ac667658aaa1680cf1c07e43faf53`
- **Records / CRS:** 92 | None
- **Description:** Hydraulic benchmark (92 junctions, 117 pipes, 2 pumps) simulated in WNTR/EPANET including pump-trip outage test.
- **Quality & Limitations:** Example hydraulic benchmark only; does not depict Bhubaneswar municipal pipe layout.
- **Processing History:** Downloaded .inp network and executed baseline + pump-outage hydraulic simulation via WNTR EpanetSimulator.
- **Intended Use in CASCADETWIN:** Water pressure-loss propagation calibration when power loss shuts down pumping stations.

### IEEE 118-Bus Test Case (Pandapower / MATPOWER Benchmark) (`benchmark_ieee_case118`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** Pandapower / IEEE Power System Test Cases (IEEE / Fraunhofer IEE Pandapower)
- **URL:** https://github.com/e2nIEE/pandapower/tree/master/pandapower/networks
- **License:** BSD-3-Clause
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar real feeder grid)
- **Temporal Coverage:** Standard benchmark
- **Resolution / Units:** Bus & transmission line level | MW, MVAr, p.u. voltage, % thermal loading
- **Format / Path:** `JSON` — `data/external/public_benchmarks/power/ieee_case118_benchmark.json` (0.006 MB)
- **SHA-256:** `5ce0ead0c70f975929e41d599fba87af32471642f71afc0775fd624b8bf3ea6b`
- **Records / CRS:** 118 | None
- **Description:** Standard AC power flow & N-1 contingency benchmark (118 buses, 173 lines, 4242.0 MW).
- **Quality & Limitations:** Benchmark topology for grid fragility physics validation; does NOT depict Bhubaneswar CESU/TPCODL distribution lines.
- **Processing History:** Loaded via pandapower.networks, solved AC power flow + N-1 line contingency experiments.
- **Intended Use in CASCADETWIN:** Power-grid failure physics validation and voltage/overload cascade rules calibration.

### IEEE 14-Bus Test Case (Pandapower / MATPOWER Benchmark) (`benchmark_ieee_case14`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** Pandapower / IEEE Power System Test Cases (IEEE / Fraunhofer IEE Pandapower)
- **URL:** https://github.com/e2nIEE/pandapower/tree/master/pandapower/networks
- **License:** BSD-3-Clause
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar real feeder grid)
- **Temporal Coverage:** Standard benchmark
- **Resolution / Units:** Bus & transmission line level | MW, MVAr, p.u. voltage, % thermal loading
- **Format / Path:** `JSON` — `data/external/public_benchmarks/power/ieee_case14_benchmark.json` (0.003 MB)
- **SHA-256:** `dffd476d5e03c02362a9537ae001b8600f16eec651d455e2369fd647d56617a2`
- **Records / CRS:** 14 | None
- **Description:** Standard AC power flow & N-1 contingency benchmark (14 buses, 15 lines, 259.0 MW).
- **Quality & Limitations:** Benchmark topology for grid fragility physics validation; does NOT depict Bhubaneswar CESU/TPCODL distribution lines.
- **Processing History:** Loaded via pandapower.networks, solved AC power flow + N-1 line contingency experiments.
- **Intended Use in CASCADETWIN:** Power-grid failure physics validation and voltage/overload cascade rules calibration.

### IEEE 30-Bus Test Case (Pandapower / MATPOWER Benchmark) (`benchmark_ieee_case30`)

- **Classification:** `PUBLIC_BENCHMARK_DATA`
- **Source / Publisher:** Pandapower / IEEE Power System Test Cases (IEEE / Fraunhofer IEE Pandapower)
- **URL:** https://github.com/e2nIEE/pandapower/tree/master/pandapower/networks
- **License:** BSD-3-Clause
- **Download Date:** 2026-12-19T06:00:34Z
- **Geographic Coverage:** Abstract Benchmark Topology (NOT Bhubaneswar real feeder grid)
- **Temporal Coverage:** Standard benchmark
- **Resolution / Units:** Bus & transmission line level | MW, MVAr, p.u. voltage, % thermal loading
- **Format / Path:** `JSON` — `data/external/public_benchmarks/power/ieee_case30_benchmark.json` (0.006 MB)
- **SHA-256:** `6e10f2a02edee083b833cb69ab81946e9ea0bb472d44212d5f0bfb987d9a2fb4`
- **Records / CRS:** 30 | None
- **Description:** Standard AC power flow & N-1 contingency benchmark (30 buses, 34 lines, 283.4 MW).
- **Quality & Limitations:** Benchmark topology for grid fragility physics validation; does NOT depict Bhubaneswar CESU/TPCODL distribution lines.
- **Processing History:** Loaded via pandapower.networks, solved AC power flow + N-1 line contingency experiments.
- **Intended Use in CASCADETWIN:** Power-grid failure physics validation and voltage/overload cascade rules calibration.

### Copernicus DEM GLO-30 (Bhubaneswar–Mahanadi Corridor) (`copernicus_dem_glo30_bhubaneswar`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Copernicus / AWS Open Data Registry (European Space Agency / Copernicus)
- **URL:** https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N20_00_E085_00_DEM/Copernicus_DSM_COG_10_N20_00_E085_00_DEM.tif
- **License:** Copernicus DEM License (Free & Open)
- **Download Date:** 2026-12-19T06:09:26Z
- **Geographic Coverage:** Bhubaneswar–Cuttack–Mahanadi Corridor, Odisha
- **Temporal Coverage:** 2011–2015 TanDEM-X acquisition epoch (DGED GLO-30)
- **Resolution / Units:** 1 arc-second (~30 m) | meters above EGM2008 geoid
- **Format / Path:** `GeoTIFF` — `data/raw/elevation/copernicus_dem_glo30_bhubaneswar_raw.tif` (6.335 MB)
- **SHA-256:** `2e403be92ed625fea3ea443c76e81ac67983a3ce7a031c0c65dd8bb859f5f6b2`
- **Records / CRS:** None | EPSG:4326
- **Description:** 30 m Digital Surface Model (DSM) used for terrain elevation, slope, low-lying flood basin detection, and 3D topography.
- **Quality & Limitations:** DSM (includes building/canopy heights), not bare-earth DTM; urban micro-drainage culverts are unresolved at 30 m.
- **Processing History:** Window-clipped from Copernicus_DSM_COG_10_N20_00_E085_00_DEM.tif preserving native float32 meters.
- **Intended Use in CASCADETWIN:** 3D terrain mesh heightmap, flood depth/elevation susceptibility features, and drainage context.

### Copernicus Global Land Service LC100 Discrete Classification (Odisha Window) (`copernicus_global_landcover_lc100`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Copernicus Land Monitoring Service / Zenodo 3939050 (Copernicus / VITO)
- **URL:** https://zenodo.org/api/records/3939050/files/PROBAV_LC100_global_v3.0.1_2019-nrt_Discrete-Classification-map_EPSG-4326.tif/content
- **License:** CC BY 4.0
- **Download Date:** 2026-12-19T06:09:26Z
- **Geographic Coverage:** Odisha State, India
- **Temporal Coverage:** 2019-nrt (Collection 3)
- **Resolution / Units:** 100 m | CGLS discrete land cover code
- **Format / Path:** `GeoTIFF` — `data/raw/land_cover/copernicus_global_landcover_raw.tif` (3.121 MB)
- **SHA-256:** `ec07494dd83a195c6d9422cd10a19c5eb2ff6d09ec8f772b680a0b10e0c9f3fb`
- **Records / CRS:** None | EPSG:4326
- **Description:** Copernicus Global Land Cover 100m discrete classification extracted over Odisha.
- **Quality & Limitations:** 100m resolution and 2019 epoch; finer urban patches are better resolved in ESA WorldCover 10m.
- **Processing History:** Windowed read from Zenodo 3939050 GeoTIFF over Odisha bbox preserving exact native class codes.
- **Intended Use in CASCADETWIN:** Regional Odisha land-cover context and flood runoff/exposure enrichment.

### ESA WorldCover 10m v200 (N18E084 Tile & Bhubaneswar) (`esa_worldcover_10m_bhubaneswar`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** ESA / Copernicus Sentinel-1+2 WorldCover AWS (European Space Agency)
- **URL:** https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N18E084_Map.tif
- **License:** CC BY 4.0
- **Download Date:** 2026-12-19T06:09:26Z
- **Geographic Coverage:** N18-N21, E84-E87 (includes Bhubaneswar-Mahanadi Corridor)
- **Temporal Coverage:** 2021
- **Resolution / Units:** 10 m | categorical land cover class ID
- **Format / Path:** `GeoTIFF` — `data/processed/esa_worldcover_10m_bhubaneswar.tif` (1.301 MB)
- **SHA-256:** `478e54063bf754202d09463fa514da3384a72f6f83b26b3801c8421582ad4e26`
- **Records / CRS:** None | EPSG:4326
- **Description:** High-resolution 10 m land cover classification (built-up=50, water=80, trees=10, cropland=40, wetland=90).
- **Quality & Limitations:** 2021 land cover epoch; rapid peri-urban expansion in Bhubaneswar after 2021 is not captured.
- **Processing History:** Downloaded full 3x3 deg tile N18E084 and clipped exact Bhubaneswar-Mahanadi corridor.
- **Intended Use in CASCADETWIN:** Built-up impermeability, water surface context, vegetation/runoff coefficients, and 3D city biome coloring.

### NASA SRTM GL1 30m (Bhubaneswar Cross-Check) (`nasa_srtm_30m_bhubaneswar`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** AWS Mapzen Skadi / NASA LP DAAC SRTM (NASA / NGA)
- **URL:** https://s3.amazonaws.com/elevation-tiles-prod/skadi/N20/N20E085.hgt.gz
- **License:** Public Domain
- **Download Date:** 2026-12-19T06:09:26Z
- **Geographic Coverage:** Bhubaneswar–Cuttack–Mahanadi Corridor, Odisha
- **Temporal Coverage:** 2000-02 Shuttle Radar Topography Mission
- **Resolution / Units:** 1 arc-second (~30 m) | meters above EGM96 geoid
- **Format / Path:** `GeoTIFF` — `data/raw/elevation/nasa_srtm_30m_bhubaneswar_raw.tif` (1.695 MB)
- **SHA-256:** `68a04136f6d9aa5d7adb8cec4e985b49dd149943e2c870546399b383342bf4f3`
- **Records / CRS:** None | EPSG:4326
- **Description:** Independent 30 m C-band radar elevation product used to cross-validate Copernicus GLO-30 terrain elevation.
- **Quality & Limitations:** 2000 epoch radar DSM (EGM96 vertical datum vs Copernicus EGM2008); urban growth since 2000 differs from surface height.
- **Processing History:** Gunzipped N20E085.hgt.gz and clipped to Mahanadi corridor GeoTIFF.
- **Intended Use in CASCADETWIN:** Independent elevation cross-validation against Copernicus DEM GLO-30.

### OpenStreetMap Buildings Footprint Extract (Bhubaneswar) (`osm_bhubaneswar_buildings_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_bhubaneswar_buildings_raw.geojson` (8.386 MB)
- **SHA-256:** `72e19dffc6843e4b8c7880d40e318fb226e90c288e4e9970de42788eb78ae36b`
- **Records / CRS:** 24274 | EPSG:4326
- **Description:** Building footprints for 3D extrusion and flood exposure overlay
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Emergency Facilities (Bhubaneswar) (`osm_bhubaneswar_emergency_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_bhubaneswar_emergency_facilities_raw.geojson` (0.005 MB)
- **SHA-256:** `7bfbd07b032c3307a55b55c6df7d4fe322cdd71ebd1f1d553f7a0d81c208cf3c`
- **Records / CRS:** 15 | EPSG:4326
- **Description:** Mapped fire stations, police posts, shelters, and emergency points
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Healthcare Facilities (Bhubaneswar) (`osm_bhubaneswar_healthcare_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_bhubaneswar_healthcare_raw.geojson` (0.068 MB)
- **SHA-256:** `c0232d2f7e8f41bee9f9877d266dec9eadb670b9d33e9892c14a44b9fd643124`
- **Records / CRS:** 276 | EPSG:4326
- **Description:** Mapped hospitals, clinics, and pharmacies
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Multi-Sector Infrastructure Features (Bhubaneswar) (`osm_bhubaneswar_infra_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GPKG` — `data/raw/osm/osm_bhubaneswar_infrastructure_features_raw.gpkg` (0.492 MB)
- **SHA-256:** `32d1f7dfaf0c01b63e19f0dbfd0ab22e4cee312c93d2c85032b26829d150bf39`
- **Records / CRS:** 1991 | EPSG:4326
- **Description:** Mapped power substations/lines, water works, telecom masts, fuel, bridges, and landuse
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Roads, Bridges & Rail Network (Bhubaneswar) (`osm_bhubaneswar_roads_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GPKG` — `data/raw/osm/osm_bhubaneswar_roads_raw.gpkg` (6.594 MB)
- **SHA-256:** `91f1dad0c937b9ab1af8d80cca0a1240fa06dcacf000262a3c920f560a0848c1`
- **Records / CRS:** 24691 | EPSG:4326
- **Description:** Road classifications, bridges, and railway links for transport disruption
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Waterways, Rivers & Lakes (Bhubaneswar) (`osm_bhubaneswar_waterways_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Bhubaneswar, Odisha, India (bbox (85.72, 20.18, 85.94, 20.38))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_bhubaneswar_waterways_raw.geojson` (0.276 MB)
- **SHA-256:** `768be8c9df2c2b6fdfcf12d8fcb94d402a4c4e909fa238af57ddac497642f559`
- **Records / CRS:** 244 | EPSG:4326
- **Description:** Mapped streams, canals, rivers, and reservoirs for drainage/flood context
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.72, 20.18, 85.94, 20.38).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Buildings Footprint Extract (Cuttack) (`osm_cuttack_buildings_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_cuttack_buildings_raw.geojson` (0.395 MB)
- **SHA-256:** `a9176d846ee1b833d927ac383c9865fb1a097b3f5a55acfbb7b39b801349eb6b`
- **Records / CRS:** 1165 | EPSG:4326
- **Description:** Building footprints for 3D extrusion and flood exposure overlay
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Emergency Facilities (Cuttack) (`osm_cuttack_emergency_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_cuttack_emergency_facilities_raw.geojson` (0.001 MB)
- **SHA-256:** `13a52460271b5e9712a8087f5691a1228c9b12536a48ee3aefc0f2e391acc0e4`
- **Records / CRS:** 4 | EPSG:4326
- **Description:** Mapped fire stations, police posts, shelters, and emergency points
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Healthcare Facilities (Cuttack) (`osm_cuttack_healthcare_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_cuttack_healthcare_raw.geojson` (0.036 MB)
- **SHA-256:** `e3b2e36b5043f3d2b85a0017395b9415f72eaa16155dc46d1249abd8cc54b9dc`
- **Records / CRS:** 145 | EPSG:4326
- **Description:** Mapped hospitals, clinics, and pharmacies
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Multi-Sector Infrastructure Features (Cuttack) (`osm_cuttack_infra_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GPKG` — `data/raw/osm/osm_cuttack_infrastructure_features_raw.gpkg` (0.238 MB)
- **SHA-256:** `0f60dd6e0f6f71c75b213d1b74e265ea030e33a15d1b2b4f1349deb2f7870ffa`
- **Records / CRS:** 651 | EPSG:4326
- **Description:** Mapped power substations/lines, water works, telecom masts, fuel, bridges, and landuse
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Roads, Bridges & Rail Network (Cuttack) (`osm_cuttack_roads_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GPKG` — `data/raw/osm/osm_cuttack_roads_raw.gpkg` (1.383 MB)
- **SHA-256:** `77880009f5a751caf807c683c24a5a03ba8a6bde4c7cf387439c54e76add5144`
- **Records / CRS:** 4999 | EPSG:4326
- **Description:** Road classifications, bridges, and railway links for transport disruption
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### OpenStreetMap Waterways, Rivers & Lakes (Cuttack) (`osm_cuttack_waterways_raw`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** Geofabrik OpenStreetMap India (Eastern Zone) (OpenStreetMap contributors / Geofabrik GmbH)
- **URL:** https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf
- **License:** ODbL 1.0 (© OpenStreetMap contributors)
- **Download Date:** 2026-12-19T06:08:06Z
- **Geographic Coverage:** Cuttack, Odisha, India (bbox (85.78, 20.41, 85.96, 20.52))
- **Temporal Coverage:** 2026-12 snapshot
- **Resolution / Units:** Vector coordinates (WGS84 / EPSG:4326) | degrees / meters (projected)
- **Format / Path:** `GEOJSON` — `data/raw/osm/osm_cuttack_waterways_raw.geojson` (0.109 MB)
- **SHA-256:** `ad5523bbd596ee4968ae237a65597c288e8c48ab926ce1408b83c839e0a54e01`
- **Records / CRS:** 141 | EPSG:4326
- **Description:** Mapped streams, canals, rivers, and reservoirs for drainage/flood context
- **Quality & Limitations:** Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.
- **Processing History:** Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox (85.78, 20.41, 85.96, 20.52).
- **Intended Use in CASCADETWIN:** Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.

### WorldPop India 2024 Constrained 100m Population Count (`worldpop_india_2024_100m`)

- **Classification:** `REAL_WORLD_GEOGRAPHIC_DATA`
- **Source / Publisher:** WorldPop Hub (Global_2015_2030 R2024B) (WorldPop / University of Southampton)
- **URL:** https://data.worldpop.org/GIS/Population/Global_2015_2030/R2024B/2024/IND/v1/100m/constrained/ind_pop_2024_CN_100m_R2024B_v1.tif
- **License:** CC BY 4.0
- **Download Date:** 2026-12-19T06:09:26Z
- **Geographic Coverage:** India (National raw 100m GeoTIFF + Odisha & Bhubaneswar extracts)
- **Temporal Coverage:** 2024
- **Resolution / Units:** 3 arc-seconds (~100 m) | estimated residents per 100m pixel
- **Format / Path:** `GeoTIFF` — `data/raw/population/worldpop_india_2024_population_100m_raw.tif` (731.366 MB)
- **SHA-256:** `29b13ce757733d6bffea51e087ee1f4ae90df58cec1996f46e5632911372116e`
- **Records / CRS:** None | EPSG:4326
- **Description:** Constrained 100m gridded population distribution. Bhubaneswar-Mahanadi corridor total estimated residents: 2,634,211.
- **Quality & Limitations:** Modelled residential population count (not dynamic daytime occupancy or real-time mobile counts).
- **Processing History:** Preserved unmodified national raw GeoTIFF and derived Odisha/Bhubaneswar LZW GeoTIFF extracts keeping native units.
- **Intended Use in CASCADETWIN:** Human impact exposure estimation, service demand weighting, and equity analysis.

### CWC Odisha Reservoir Storage Manual Daily (1970-2025) (`cwc_reservoir_levels_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** National Water Informatics Centre (NWIC / CWC / Odisha Water Dept) (Government of India — National Water Data Portal)
- **URL:** https://nwdp.nwic.gov.in/dataset/48b101e1-f642-4730-9150-bfbccc3e34af/resource/8a0793de-d541-43c8-b7ad-b041f13c78e9/download/reservior_storage_manual_daily_cwc_od_1970_2025.csv
- **License:** Government Open Data License — India
- **Download Date:** 2026-12-19T05:57:28Z
- **Geographic Coverage:** Odisha / Mahanadi River Basin (station-verified distances to Bhubaneswar)
- **Temporal Coverage:** 1970-2025 (Manual Daily)
- **Resolution / Units:** Station point gauge | MCM / meters
- **Format / Path:** `CSV` — `data/raw/hydrology/cwc_reservoir_levels_raw.csv` (0.063 MB)
- **SHA-256:** `b92b39224e28287ef5b9889feb833a20e7ae29324a7fdc0ef7fbba915181b155`
- **Records / CRS:** 364 | None
- **Description:** Official station hydrological observations (364 rows across 1 verified station coordinates).
- **Quality & Limitations:** Gauges reflect specific river/reservoir station coordinates (e.g., Mahanadi/Alipingal/Tikarpara/Hirakud) and NOT un-gauged Bhubaneswar urban storm drains; station coordinates verified via Haversine.
- **Processing History:** Preserved unmodified CSV from nwdp.nwic.gov.in; verified station lat/lon proximity to Bhubaneswar.
- **Intended Use in CASCADETWIN:** River surge boundary forcing, upstream flood warning lead-time, and Odisha rainfall calibration.

### Odisha Water Dept Manual Daily River Discharge (2001-2025) (`cwc_river_discharge_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** National Water Informatics Centre (NWIC / CWC / Odisha Water Dept) (Government of India — National Water Data Portal)
- **URL:** https://nwdp.nwic.gov.in/dataset/7009cbb3-8ba4-4f57-9a98-76116283d936/resource/262560dc-4d86-4948-818f-8bb8d819a1e0/download/river_discharge_manual_daily_odisha_od_2001_2025.csv
- **License:** Government Open Data License — India
- **Download Date:** 2026-12-19T05:57:28Z
- **Geographic Coverage:** Odisha / Mahanadi River Basin (station-verified distances to Bhubaneswar)
- **Temporal Coverage:** 2001-2025 (Manual Daily)
- **Resolution / Units:** Station point gauge | m3/s (cumecs)
- **Format / Path:** `CSV` — `data/raw/hydrology/cwc_river_discharge_raw.csv` (38.338 MB)
- **SHA-256:** `2b497dfceb1df30a167fceff4375e6a8701c916057068a4ebe1719b394a3712d`
- **Records / CRS:** 265513 | None
- **Description:** Official station hydrological observations (265,513 rows across 42 verified station coordinates).
- **Quality & Limitations:** Gauges reflect specific river/reservoir station coordinates (e.g., Mahanadi/Alipingal/Tikarpara/Hirakud) and NOT un-gauged Bhubaneswar urban storm drains; station coordinates verified via Haversine.
- **Processing History:** Preserved unmodified CSV from nwdp.nwic.gov.in; verified station lat/lon proximity to Bhubaneswar.
- **Intended Use in CASCADETWIN:** River surge boundary forcing, upstream flood warning lead-time, and Odisha rainfall calibration.

### CWC Telemetry Hourly River Water Level — Mahanadi Basin (2021-2025) (`cwc_river_water_level_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** National Water Informatics Centre (NWIC / CWC / Odisha Water Dept) (Government of India — National Water Data Portal)
- **URL:** https://nwdp.nwic.gov.in/dataset/68600163-c5a0-4327-aa1a-fa7157b86cce/resource/c8e91c3f-9841-4e47-b0d8-5ec1bd32fab7/download/rwl_tel_hr_cwc_005_2021_2025.csv
- **License:** Government Open Data License — India
- **Download Date:** 2026-12-19T05:57:28Z
- **Geographic Coverage:** Odisha / Mahanadi River Basin (station-verified distances to Bhubaneswar)
- **Temporal Coverage:** 2021-2025 (Telemetry Hourly)
- **Resolution / Units:** Station point gauge | meters (Reduced Level / gauge water level)
- **Format / Path:** `CSV` — `data/raw/hydrology/cwc_river_water_level_raw.csv` (141.755 MB)
- **SHA-256:** `de6b749d7ea7248841e256ca677c17bb3e98cc730a2ed159ad86bf4d8c61fa33`
- **Records / CRS:** 921203 | None
- **Description:** Official station hydrological observations (921,203 rows across 37 verified station coordinates).
- **Quality & Limitations:** Gauges reflect specific river/reservoir station coordinates (e.g., Mahanadi/Alipingal/Tikarpara/Hirakud) and NOT un-gauged Bhubaneswar urban storm drains; station coordinates verified via Haversine.
- **Processing History:** Preserved unmodified CSV from nwdp.nwic.gov.in; verified station lat/lon proximity to Bhubaneswar.
- **Intended Use in CASCADETWIN:** River surge boundary forcing, upstream flood warning lead-time, and Odisha rainfall calibration.

### Global Flood Database (MODIS DFO Historical Flood Events & QC Metadata) (`global_flood_database_events_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Cloud to Street / Floodbase / Dartmouth Flood Observatory (Cloud to Street & DFO (Tellman et al., Nature 2021))
- **URL:** https://raw.githubusercontent.com/cloudtostreet/MODIS_GlobalFloodDatabase/main/data/gfd_qcdatabase_2019_08_01.csv
- **License:** CC BY 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** Global (913 MODIS DFO events; filtered India & Odisha events)
- **Temporal Coverage:** 2000-2018
- **Resolution / Units:** 250 m MODIS satellite raster + event metadata | inundation binary/duration days, population exposed
- **Format / Path:** `CSV + GeoTIFF ZIP` — `data/raw/flood/global_flood_database_events_raw.csv` (0.741 MB)
- **SHA-256:** `f6268b2386302647ba21ee3d261e89c58d2ce3619b83d51c8845f395ca783be4`
- **Records / CRS:** 913 | None
- **Description:** Satellite-derived historical flood catalog (913 QC rows, 85 India rows) plus downloaded MODIS flood extent archive(s): ['DFO_1747_From_20010708_to_20010810.zip', 'DFO_2338_From_20030827_to_20031020.zip'].
- **Quality & Limitations:** 250 m MODIS pixels under-detect narrow urban street flooding and cloud-occluded flash floods; coverage ends 2018 in v1.4.
- **Processing History:** Downloaded official QC catalog CSV, GCS gfd_v1_4 manifest (913 events), and India/Odisha DFO GeoTIFF archives.
- **Intended Use in CASCADETWIN:** Historical satellite flood footprint comparison and scenario exposure validation.

### India District-Level Flood Impact (IFI-Impacts) (`india_district_flood_impact_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Zenodo Record 16994648 (IIT Delhi / IFI-Impacts) (IIT Delhi / Zenodo)
- **URL:** https://zenodo.org/api/records/16994648/files/District_FloodImpact.csv/content
- **License:** CC BY-NC 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** India (National & District Level)
- **Temporal Coverage:** 1967-2023
- **Resolution / Units:** Event / District level | events, counts, days, km2 / hectares (varies by column)
- **Format / Path:** `CSV` — `data/raw/flood/india_district_flood_impact_raw.csv` (0.018 MB)
- **SHA-256:** `0cc7381e8153cdd34e287540e64947e4cd2e5ff46d2461581e7b6c041b3655fb`
- **Records / CRS:** 732 | None
- **Description:** District-level human and economic impact aggregations.
- **Quality & Limitations:** Not every historical event includes complete fatality/damage counts or high-precision local polygon boundaries.
- **Processing History:** Preserved unmodified raw CSV from Zenodo 16994648.
- **Intended Use in CASCADETWIN:** Historical flood calibration, Odisha/Khordha severity benchmarks, and realistic disaster scenario priors.

### India District Flood Severity Index (DFSI) (`india_district_flood_severity_index_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Zenodo Record 16994648 (IIT Delhi / IFI-Impacts) (IIT Delhi / Zenodo)
- **URL:** https://zenodo.org/api/records/16994648/files/DFSI.csv/content
- **License:** CC BY-NC 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** India (National & District Level)
- **Temporal Coverage:** 1967-2023
- **Resolution / Units:** Event / District level | events, counts, days, km2 / hectares (varies by column)
- **Format / Path:** `CSV` — `data/raw/flood/india_district_flood_severity_index_raw.csv` (0.028 MB)
- **SHA-256:** `25cb6ad0ad7b8b681ece2c99dcc6030de1debf2569f5e8e8a47a4144d90a8cac`
- **Records / CRS:** 744 | None
- **Description:** Composite district flood severity index derived from IFI-Impacts.
- **Quality & Limitations:** Not every historical event includes complete fatality/damage counts or high-precision local polygon boundaries.
- **Processing History:** Preserved unmodified raw CSV from Zenodo 16994648.
- **Intended Use in CASCADETWIN:** Historical flood calibration, Odisha/Khordha severity benchmarks, and realistic disaster scenario priors.

### India District-Level Flooded Area (IFI-Impacts) (`india_district_flooded_area_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Zenodo Record 16994648 (IIT Delhi / IFI-Impacts) (IIT Delhi / Zenodo)
- **URL:** https://zenodo.org/api/records/16994648/files/District_FloodedArea.csv/content
- **License:** CC BY-NC 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** India (National & District Level)
- **Temporal Coverage:** 1967-2023
- **Resolution / Units:** Event / District level | events, counts, days, km2 / hectares (varies by column)
- **Format / Path:** `CSV` — `data/raw/flood/india_district_flooded_area_raw.csv` (0.031 MB)
- **SHA-256:** `738d5edf8a29c70de520b3b7b8e148eb7eed2ce89bbd9f0ecacd3cbc17b07610`
- **Records / CRS:** 732 | None
- **Description:** District-level flooded area statistics across India.
- **Quality & Limitations:** Not every historical event includes complete fatality/damage counts or high-precision local polygon boundaries.
- **Processing History:** Preserved unmodified raw CSV from Zenodo 16994648.
- **Intended Use in CASCADETWIN:** Historical flood calibration, Odisha/Khordha severity benchmarks, and realistic disaster scenario priors.

### India Flood Inventory-Impacts (IFI-Impacts) v3 (1967-2023) (`india_flood_inventory_impacts_1967_2023_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Zenodo Record 16994648 (IIT Delhi / IFI-Impacts) (IIT Delhi / Zenodo)
- **URL:** https://zenodo.org/api/records/16994648/files/India_Flood_Inventory_v3.csv/content
- **License:** CC BY-NC 4.0
- **Download Date:** 2026-12-19T06:02:21Z
- **Geographic Coverage:** India (National & District Level)
- **Temporal Coverage:** 1967-2023
- **Resolution / Units:** Event / District level | events, counts, days, km2 / hectares (varies by column)
- **Format / Path:** `CSV` — `data/raw/flood/india_flood_inventory_impacts_1967_2023_raw.csv` (1.718 MB)
- **SHA-256:** `ef9ab2cd0db7bf917dcc22c7cb094ec599f5013ef1b96ba525d816f26ff1b108`
- **Records / CRS:** 6876 | None
- **Description:** Primary national flood inventory detailing dates, durations, states/districts, causes, fatalities, displaced persons, and flooded areas.
- **Quality & Limitations:** Not every historical event includes complete fatality/damage counts or high-precision local polygon boundaries.
- **Processing History:** Preserved unmodified raw CSV from Zenodo 16994648.
- **Intended Use in CASCADETWIN:** Historical flood calibration, Odisha/Khordha severity benchmarks, and realistic disaster scenario priors.

### Global Natural Disasters Catalog (1900-2021 / EM-DAT EOSDIS) (`kaggle_eosdis_natural_disasters`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Kaggle (brsdincer/all-natural-disasters-19002021-eosdis) (brsdincer)
- **URL:** https://www.kaggle.com/datasets/brsdincer/all-natural-disasters-19002021-eosdis
- **License:** Open Database
- **Download Date:** 2026-12-19T06:03:30Z
- **Geographic Coverage:** Global (filterable to India & Odisha)
- **Temporal Coverage:** 1900-2021
- **Resolution / Units:** Tabular event / telemetry record | varies by column
- **Format / Path:** `CSV` — `data/external/kaggle/kaggle_eosdis_natural_disasters/DISASTERS/1900_2021_DISASTERS.xlsx - emdat data.csv` (4.526 MB)
- **SHA-256:** `b5a26317ac0dcc8c69e32c9a7876aeb8318293b3a31953e0a69a4dac88423929`
- **Records / CRS:** 16126 | None
- **Description:** Inspected Kaggle dataset (16,126 rows, 45 columns, 45.39% missingness). Columns: ['Year', 'Seq', 'Glide', 'Disaster Group', 'Disaster Subgroup', 'Disaster Type', 'Disaster Subtype', 'Disaster Subsubtype', 'Event Name', 'Country', 'ISO', 'Region', 'Continent', 'Location', 'Origin'].
- **Quality & Limitations:** Macro event-level records; reporting completeness improves significantly post-1980.
- **Processing History:** Downloaded archive from Kaggle public API, inspected columns/rows/missingness, verified schema before admission.
- **Intended Use in CASCADETWIN:** Cross-hazard frequency, storm vs flood human-impact scaling, and multi-disaster benchmarking.

### 15 Years of US Electric Grid Disruptions (DOE OE-417 Standardized, 2000-2014) (`kaggle_power_outages_15yrs`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** Kaggle (autunno/15-years-of-power-outages) (autunno)
- **URL:** https://www.kaggle.com/datasets/autunno/15-years-of-power-outages
- **License:** CC0: Public Domain
- **Download Date:** 2026-12-19T06:03:30Z
- **Geographic Coverage:** United States (NERC regions)
- **Temporal Coverage:** 2000-2014
- **Resolution / Units:** Tabular event / telemetry record | varies by column
- **Format / Path:** `CSV` — `data/external/kaggle/kaggle_power_outages_15yrs/Grid_Disruption_00_14_standardized - Grid_Disruption_00_14_standardized.csv` (0.256 MB)
- **SHA-256:** `40caf69ed7ba6ae7946683f28cf65eb4466361a3e4824a8796d9056bb70d15ed`
- **Records / CRS:** 1652 | None
- **Description:** Inspected Kaggle dataset (1,652 rows, 12 columns, 3.38% missingness). Columns: ['Event Description', 'Year', 'Date Event Began', 'Time Event Began', 'Date of Restoration', 'Time of Restoration', 'Respondent', 'Geographic Areas', 'NERC Region', 'Demand Loss (MW)', 'Number of Customers Affected', 'Tags'].
- **Quality & Limitations:** US bulk-power disturbances (DOE Form OE-417); used for empirical failure-cause and restoration-duration distributions, NOT Indian city topology.
- **Processing History:** Downloaded archive from Kaggle public API, inspected columns/rows/missingness, verified schema before admission.
- **Intended Use in CASCADETWIN:** Real grid disturbance cause distributions (severe weather, equipment failure), demand loss MW, and customer impact priors.

### NASA POWER Daily & Hourly Precipitation/Wind (Bhubaneswar Point 2015-2024) (`nasa_power_bhubaneswar_precip_weather`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** NASA Langley Research Center POWER API (NASA POWER Project)
- **URL:** https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M,WS10M,RH2M,PS&community=RE&longitude=85.8245&latitude=20.2961&start=20150101&end=20241231&format=JSON
- **License:** Public Domain (NASA Open Data)
- **Download Date:** 2026-12-19T06:02:25Z
- **Geographic Coverage:** Bhubaneswar (20.2961N, 85.8245E)
- **Temporal Coverage:** 2015-2024 daily + 2019 Cyclone Fani hourly
- **Resolution / Units:** 0.5 x 0.625 deg MERRA-2 / GPM-IMERG calibrated assimilation, daily & hourly | mm/day (precip), m/s (wind), C, kPa
- **Format / Path:** `JSON + CSV` — `data/processed/bhubaneswar_daily_weather_precip_2015_2024.csv` (0.139 MB)
- **SHA-256:** `810de207f75309f266699e346bc1fba7c9b6fdfe1ab87b00da8e8aa6a04a1415`
- **Records / CRS:** 3653 | None
- **Description:** 10-year daily weather and Cyclone Fani hourly time series for Bhubaneswar.
- **Quality & Limitations:** Reanalysis grid (~50 km) can understate peak localized urban wind gusts vs station anemometers.
- **Processing History:** Fetched JSON via POWER REST API; parsed daily time series to CSV preserving -999 missingness as NaN.
- **Intended Use in CASCADETWIN:** Rainfall & storm intensity drivers in Disaster Scenario Studio.

### NOAA CPC Global Unified Gauge-Based Daily Precipitation (Odisha Subset 2019 & 2023) (`noaa_cpc_daily_precipitation_odisha`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** NOAA PSL CPC Global Unified Precipitation (open unauthenticated alternative to Earthdata-gated GPM IMERG) (NOAA Physical Sciences Laboratory)
- **URL:** https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/
- **License:** Public Domain
- **Download Date:** 2026-12-19T06:02:25Z
- **Geographic Coverage:** Odisha State (81-88E, 17.5-23N)
- **Temporal Coverage:** 2019 (Cyclone Fani year) & 2023 (Monsoon)
- **Resolution / Units:** 0.5 deg x 0.5 deg, daily | mm/day
- **Format / Path:** `NetCDF4` — `data/raw/rainfall/noaa_cpc_daily_precipitation_odisha_2023_raw.nc` (0.156 MB)
- **SHA-256:** `761a483c9c17c3b17aeb317852c84a08a1e10cccb6092b88bdd5564db4a35f14`
- **Records / CRS:** None | EPSG:4326
- **Description:** Gauge-interpolated daily precipitation NetCDF over Odisha. Note: NASA GES DISC GPM IMERG HDF5/NetCDF requires interactive NASA Earthdata Login credentials and was not fabricated; open NOAA CPC NetCDF + NASA POWER + NWDP Odisha Telemetry Hourly Rainfall are provided instead.
- **Quality & Limitations:** 0.5 degree grid (~55 km) smooths convective urban cloudburst peaks; paired with NASA POWER and Odisha station hourly data.
- **Processing History:** Downloaded global daily NetCDF for 2019 and 2023, sliced exact Odisha bounding box, removed global tmp files to preserve disk.
- **Intended Use in CASCADETWIN:** Regional precipitation forcing, extreme rainfall return analysis, and hazard trigger thresholds.

### NOAA IBTrACS v04r01 North Indian Ocean Cyclone Best Track (`noaa_ibtracs_north_indian_cyclones`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** NOAA National Centers for Environmental Information (NCEI) (NOAA NCEI / WMO)
- **URL:** https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv
- **License:** Public Domain
- **Download Date:** 2026-12-19T06:02:25Z
- **Geographic Coverage:** North Indian Ocean & Bay of Bengal (filtered Odisha landfalls)
- **Temporal Coverage:** 1877-present
- **Resolution / Units:** 3-hourly / 6-hourly storm track fixes | knots (wind), hPa/mb (pressure), degrees
- **Format / Path:** `CSV` — `data/raw/flood/noaa_ibtracs_north_indian_cyclones_raw.csv` (26.665 MB)
- **SHA-256:** `fcfb8b0021f0f030ad66026ea069ae21556b2be6019bf7832023be161ba0c0d8`
- **Records / CRS:** 63026 | None
- **Description:** Official historical cyclone tracks including Cyclone Fani (2019), Phailin (2013), Titli (2018), Yaas (2021), Dana (2024).
- **Quality & Limitations:** Pre-satellite tracks (pre-1970) have higher position and intensity uncertainty.
- **Processing History:** Preserved unmodified raw CSV and produced Odisha corridor track subset.
- **Intended Use in CASCADETWIN:** Real cyclone wind/pressure hazard modeling for Odisha power & telecom fragility.

### Odisha Telemetry Hourly Rainfall (2021-2025) (`nwdp_odisha_rainfall_telemetry_hourly`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** National Water Informatics Centre (NWIC / CWC / Odisha Water Dept) (Government of India — National Water Data Portal)
- **URL:** https://nwdp.nwic.gov.in/dataset/1cc138cd-8511-45f6-8994-5704bff8b7cb/resource/c73ba1cb-e9e4-47ca-88e6-3623f78bf13c/download/rainfall_tel_hr_odisha_od_2021_2025.csv
- **License:** Government Open Data License — India
- **Download Date:** 2026-12-19T05:57:28Z
- **Geographic Coverage:** Odisha / Mahanadi River Basin (station-verified distances to Bhubaneswar)
- **Temporal Coverage:** 2021-2025 (Telemetry Hourly)
- **Resolution / Units:** Station point gauge | mm/hour
- **Format / Path:** `CSV` — `data/raw/rainfall/nwdp_odisha_rainfall_telemetry_hourly_raw.csv` (12.749 MB)
- **SHA-256:** `a8ca1cf8bf238527a9a235d73f6705448b689c548c102b2f348f2d7d93351add`
- **Records / CRS:** 119311 | None
- **Description:** Official station hydrological observations (119,311 rows across 124 verified station coordinates).
- **Quality & Limitations:** Gauges reflect specific river/reservoir station coordinates (e.g., Mahanadi/Alipingal/Tikarpara/Hirakud) and NOT un-gauged Bhubaneswar urban storm drains; station coordinates verified via Haversine.
- **Processing History:** Preserved unmodified CSV from nwdp.nwic.gov.in; verified station lat/lon proximity to Bhubaneswar.
- **Intended Use in CASCADETWIN:** River surge boundary forcing, upstream flood warning lead-time, and Odisha rainfall calibration.

### WRI Global Power Plant Database v1.3.0 (`wri_global_power_plant_database_raw`)

- **Classification:** `REAL_WORLD_OBSERVATIONS`
- **Source / Publisher:** World Resources Institute (GitHub output_database) (World Resources Institute)
- **URL:** https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv
- **License:** CC BY 4.0
- **Download Date:** 2026-12-19T05:57:16Z
- **Geographic Coverage:** Global (filtered India & within 350 km of Bhubaneswar)
- **Temporal Coverage:** 2021 v1.3.0 release
- **Resolution / Units:** Plant point coordinates | MW (capacity), GWh (estimated/reported generation)
- **Format / Path:** `CSV` — `data/raw/electricity/wri_global_power_plant_database_raw.csv` (11.419 MB)
- **SHA-256:** `4b1f93e0fd93664f18684d9b05d0a52ed9658c6a8cf0d21ff2520791379ba7fc`
- **Records / CRS:** 34936 | None
- **Description:** Comprehensive global inventory of 34,936 power plants (1,589 in India; 42 within 350 km of Bhubaneswar) with fuel type and capacity.
- **Quality & Limitations:** Contains power generation plants ONLY — does NOT represent distribution substations, feeder lines, or plant-to-pump circuit topology.
- **Processing History:** Preserved unmodified global CSV; derived India and <=350 km Odisha corridor subsets.
- **Intended Use in CASCADETWIN:** Macro generation supply context and realistic regional power generation capacities.

### ASIA-FLOOD: 25-Year Flood Risk Atlas (2000-2024) (`kaggle_asia_flood_risk_atlas`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Kaggle (aliahmadmphil/asia-flood-25-year-flood-risk-atlas-2000-2024) (aliahmadmphil)
- **URL:** https://www.kaggle.com/datasets/aliahmadmphil/asia-flood-25-year-flood-risk-atlas-2000-2024
- **License:** Apache 2.0
- **Download Date:** 2026-12-19T06:03:30Z
- **Geographic Coverage:** South & Southeast Asia (filterable for India)
- **Temporal Coverage:** 2000-2024
- **Resolution / Units:** Tabular event / telemetry record | varies by column
- **Format / Path:** `CSV` — `data/external/kaggle/kaggle_asia_flood_risk_atlas/ASIA_FLOOD_25YEAR_DATASET/data/station_daily_data_full.csv` (54.982 MB)
- **SHA-256:** `2d2faa13ce685917c974aae62e620bbe5990fe78f491fc438c30472fa11cc871`
- **Records / CRS:** 456600 | None
- **Description:** Inspected Kaggle dataset (456,600 rows, 21 columns, 0.0% missingness). Columns: ['station_id', 'station_name', 'basin', 'country', 'latitude', 'longitude', 'date', 'year', 'month', 'day', 'day_of_year', 'rainfall_mm', 'river_level_m', 'soil_moisture_percent', 'temperature_celsius'].
- **Quality & Limitations:** Compiled secondary dataset; cross-checked against primary IIT Delhi IFI-Impacts before trusting severity labels.
- **Processing History:** Downloaded archive from Kaggle public API, inspected columns/rows/missingness, verified schema before admission.
- **Intended Use in CASCADETWIN:** Regional Asian flood severity and cross-check comparison against Zenodo IFI-Impacts.

### Bengaluru Urban Heat, Flood & Environmental Dataset (`kaggle_bengaluru_urban_flood_env`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Kaggle (melonop/bengaluru-urban-heat-flood-and-environmental-data) (melonop)
- **URL:** https://www.kaggle.com/datasets/melonop/bengaluru-urban-heat-flood-and-environmental-data
- **License:** Apache 2.0
- **Download Date:** 2026-12-19T06:03:30Z
- **Geographic Coverage:** Bengaluru, India
- **Temporal Coverage:** Multi-year urban environmental
- **Resolution / Units:** Tabular event / telemetry record | varies by column
- **Format / Path:** `CSV` — `data/external/kaggle/kaggle_bengaluru_urban_flood_env/grid_cells.csv` (0.054 MB)
- **SHA-256:** `093edee4544d5a0dec4233e3eda94fa5fccd6f14cee9f0ee66e21fac7bf82db3`
- **Records / CRS:** 198 | None
- **Description:** Inspected Kaggle dataset (198 rows, 21 columns, 0.0% missingness). Columns: ['row', 'col', 'lat', 'lon', 'zone', 'ward', 'dist_cbd_km', 'ndvi', 'tree_canopy', 'builtup', 'impervious', 'water', 'albedo', 'bldg_height', 'elevation'].
- **Quality & Limitations:** Specific to Bengaluru urban wards; small dataset inspected before acceptance.
- **Processing History:** Downloaded archive from Kaggle public API, inspected columns/rows/missingness, verified schema before admission.
- **Intended Use in CASCADETWIN:** Secondary Indian urban flood-environment cross-city comparison.

### Electrical Transformer Operational Telemetry & Fault Monitoring (`kaggle_transformer_monitoring`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Kaggle (sreshta140/ai-transformer-monitoring) (sreshta140)
- **URL:** https://www.kaggle.com/datasets/sreshta140/ai-transformer-monitoring
- **License:** Original Authors (Kaggle Public)
- **Download Date:** 2026-12-19T06:03:30Z
- **Geographic Coverage:** Substation asset telemetry (non-georeferenced)
- **Temporal Coverage:** Operational time series
- **Resolution / Units:** Tabular event / telemetry record | varies by column
- **Format / Path:** `CSV` — `data/external/kaggle/kaggle_transformer_monitoring/PowerFactor.csv` (1.659 MB)
- **SHA-256:** `cc36cec106b1be03a13d62da5d6b5d0fe24da9a140817f0ceac1ea715f0e39a7`
- **Records / CRS:** 19308 | None
- **Description:** Inspected Kaggle dataset (19,308 rows, 16 columns, 0.0% missingness). Columns: ['DeviceTimeStamp', 'PFL1', 'PFL2', 'PFL3', 'Avg_PF', 'Sum_PF', 'FRQ', 'THDVL1', 'THDVL2', 'THDVL3', 'THDIL1', 'THDIL2', 'THDIL3', 'MDIL1', 'MDIL2'].
- **Quality & Limitations:** Sensor telemetry benchmark without city geo-coordinates; cannot be treated as Odisha grid SCADA.
- **Processing History:** Downloaded archive from Kaggle public API, inspected columns/rows/missingness, verified schema before admission.
- **Intended Use in CASCADETWIN:** Substation transformer thermal/oil-temperature overload stress feature inspiration.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_0437f431_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T12:22:52.264792+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_0437f431_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `ce90ba1f1f8027a4cfd3fb8056b04a48350fafd5fad4cf12a4b802c3d700c32e`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_21ab5e99_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T08:03:50.261170+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_21ab5e99_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `64477737b09bbdccf163c52231455cce2fcc59f80b96b580080ce4ea2ace4f3e`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: radium metro corridor (`uploaded_2d0ac764_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (radium_metro_corridor.csv) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-20T04:02:18.858850+00:00
- **Geographic Coverage:** Custom BBox [85.8192, 20.2565, 85.8722, 20.3082]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_2d0ac764_ml_dataset.csv` (0.043 MB)
- **SHA-256:** `f6811d535ad468a3e7c8726b249bf4b1ed40286b77d689bcae95bd6fa1db8dcb`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from radium_metro_corridor.csv (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_2d5329e2_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T14:58:37.894668+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_2d5329e2_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `087b6c2fdde6d01c9daf6cf19f605b7e665cf6db65690e03acdd7b9c2369b1a0`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_3f393c92_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T08:11:47.098042+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_3f393c92_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `71ead393e369a55f86d4d4e27260d4697a76d58cfc00bd0b725fdb70f72f574a`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (Demo) (`uploaded_4071cf1c_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T13:56:40.045011+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_4071cf1c_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `474f1cec607c4fecbbcd61fb02b2ebab6d398b49141b72f9de0a9e13d9b75709`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_48c83ecc_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T15:23:12.231475+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_48c83ecc_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `06b094080f6dada39e3b3a31891c1a6ceb1014ce75ba8fbad293625d01e30b6d`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_6ef6d5f5_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T13:36:24.029285+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_6ef6d5f5_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `6f878cd97bbcafbf73407231162553c8383a40c786c1380ac1ebb93b8c1db2f2`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_71a6c1dc_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T18:46:08.409320+00:00
- **Geographic Coverage:** Custom BBox [85.816, 20.254, 85.874, 20.31]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_71a6c1dc_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `46c20f048063defc4398b902cff64f2e5c3b10ddb22cd8fcaef2a0f7e24b60da`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Xenon Test City (`uploaded_744abe52_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (xenon_bay_harbor_test.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-20T03:45:53.950566+00:00
- **Geographic Coverage:** Custom BBox [85.819, 20.25, 85.8775, 20.306]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_744abe52_ml_dataset.csv` (0.047 MB)
- **SHA-256:** `f67a6e2b48fa69144cec3fa0db42080af1a8e6e00c33547341ba952322ca5fe9`
- **Records / CRS:** 260 | None
- **Description:** Generated 260-row multi-scenario cascade dataset & site-calibrated ML model from xenon_bay_harbor_test.geojson (13 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_7c895529_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T07:46:25.446195+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** User scenario snapshot
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_7c895529_ml_dataset.csv` (0.002 MB)
- **SHA-256:** `fe84361a6d23bba1173c90449f6adaa23adb7dbcbbd25f7df10e7e36cad6f8d5`
- **Records / CRS:** 12 | None
- **Description:** Generated structural & AI-evaluated cascade dataset from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> Cascade Simulation -> Ensemble AI Risk -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building and resilience evaluation on uploaded layouts.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_8016267e_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T17:40:42.137960+00:00
- **Geographic Coverage:** Custom BBox [85.816, 20.254, 85.874, 20.31]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_8016267e_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `58c1cc788d1fe9427e3f0bec031ed1a5b7b9915221067513aad6c238d5deef34`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_87470614_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T10:33:24.965139+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_87470614_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `0e81e5da6bbdd43d19542d97a22047c28868c848eaf2226507bb84052ae45630`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_88a6b0e1_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T08:01:09.112461+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_88a6b0e1_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `e9f61d0b3ed50f7aaf072abc1f02a82c2f7353846dd2719937d1a1aecdd82503`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (Demo) (`uploaded_8ed9f503_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T08:04:59.735302+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_8ed9f503_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `127c99d1fa1e940a36915537b1bf8d7495f1a79fe1bfa6bd6e7ef28d98ba337e`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_93833d32_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T14:10:07.764675+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_93833d32_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `722798b1ea512c6f6823975217ec1373301c38434bbe1ff32bf54f35377d6ff4`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_b6f6b865_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T14:15:01.612385+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_b6f6b865_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `97b6d1ded2e24a229c508b413abde99815635b80d372df2c0116f1231579d043`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_c0541948_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T07:44:55.964528+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** User scenario snapshot
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_c0541948_ml_dataset.csv` (0.002 MB)
- **SHA-256:** `b3297e4dc67b6c90793e554cfe6cd1585a76bac08674cbf348510d82138d2f7c`
- **Records / CRS:** 12 | None
- **Description:** Generated structural & AI-evaluated cascade dataset from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> Cascade Simulation -> Ensemble AI Risk -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building and resilience evaluation on uploaded layouts.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_c9af1f50_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T11:49:52.184522+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_c9af1f50_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `f798a92fc9d47ad7ee5a187e6a3348588f866d21d4833d43774203c0e21c0c8c`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Xenon Test City (`uploaded_d028b573_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (xenon_bay_harbor_test.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-20T04:01:00.482375+00:00
- **Geographic Coverage:** Custom BBox [85.819, 20.25, 85.8775, 20.306]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_d028b573_ml_dataset.csv` (0.047 MB)
- **SHA-256:** `ce99bc5daaa50a7a0dfe02e1ace0ca09db655c6124f5ac41d5a5accecc21526b`
- **Records / CRS:** 260 | None
- **Description:** Generated 260-row multi-scenario cascade dataset & site-calibrated ML model from xenon_bay_harbor_test.geojson (13 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_d6114d94_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T17:45:26.432261+00:00
- **Geographic Coverage:** Custom BBox [85.816, 20.254, 85.874, 20.31]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_d6114d94_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `20c816c596a11e02cf5fefe8613242f30caafb992b08d7c6063103e1c3f02acb`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_de962b73_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T17:57:04.086537+00:00
- **Geographic Coverage:** Custom BBox [85.816, 20.254, 85.874, 20.31]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_de962b73_ml_dataset.csv` (0.044 MB)
- **SHA-256:** `a5e37e523e8bafaa789b0b73b2437a6ad23fd69a38462a4e6057a07334f70034`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Xenon Test City (`uploaded_e1888d1e_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (xenon_bay_harbor_test.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-20T03:48:57.012092+00:00
- **Geographic Coverage:** Custom BBox [85.819, 20.25, 85.8775, 20.306]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_e1888d1e_ml_dataset.csv` (0.047 MB)
- **SHA-256:** `840977401ecb539794b6cfcd2c7434949ee5eb6f668ffb9bcf70f7c64005edc1`
- **Records / CRS:** 260 | None
- **Description:** Generated 260-row multi-scenario cascade dataset & site-calibrated ML model from xenon_bay_harbor_test.geojson (13 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: radium metro corridor (`uploaded_f0bfa85a_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (radium_metro_corridor.csv) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-20T04:26:42.290382+00:00
- **Geographic Coverage:** Custom BBox [85.8192, 20.2565, 85.8722, 20.3082]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_f0bfa85a_ml_dataset.csv` (0.043 MB)
- **SHA-256:** `c7c6abdb5c76dad6ea865e9f2947b02a83e39624ad9119954ee25d453a6b8c1d`
- **Records / CRS:** 240 | None
- **Description:** Generated 240-row multi-scenario cascade dataset & site-calibrated ML model from radium_metro_corridor.csv (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.

### Uploaded Structure Dataset: Uploaded: Bhubaneswar Smart Campus (`uploaded_f17fbefd_dataset`)

- **Classification:** `RESEARCH_DATA`
- **Source / Publisher:** Uploaded Geometry (bhubaneswar_smart_campus.geojson) (User Studio Upload)
- **URL:** local://upload-structure
- **License:** User Declared
- **Download Date:** 2026-12-19T08:02:58.320700+00:00
- **Geographic Coverage:** Custom BBox [85.828, 20.266, 85.862, 20.298]
- **Temporal Coverage:** 16-Scenario Multi-Hazard Sweep
- **Resolution / Units:** Building / Asset polygon level | meters, people, USD_k
- **Format / Path:** `CSV` — `data/external/uploads/uploaded_f17fbefd_ml_dataset.csv` (0.036 MB)
- **SHA-256:** `73e9841ada0f27c7a57c5bd4236e72ab4f920023b0699e93f1225f7a5e02f7a7`
- **Records / CRS:** 192 | None
- **Description:** Generated 192-row multi-scenario cascade dataset & site-calibrated ML model from bhubaneswar_smart_campus.geojson (12 assets).
- **Quality & Limitations:** Built dynamically from user upload + inferred utility dependencies.
- **Processing History:** Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Blender 3D Build.
- **Intended Use in CASCADETWIN:** Demonstrating live Blender 3D structure building, custom dataset creation, and site model adaptation.

### Cascade Simulation Ground-Truth Dataset (TEST Split) (`simulation_labels_test`)

- **Classification:** `SIMULATION_GENERATED_LABELS`
- **Source / Publisher:** CASCADETWIN Deterministic Cascade Engine (S.A.R.A.T.H.I / CASCADETWIN)
- **URL:** local://src/simulation/cascade_engine.py
- **License:** Project Internal
- **Download Date:** 2026-12-19T17:36:02Z
- **Geographic Coverage:** Isolated test city graphs (87 cities)
- **Temporal Coverage:** 8 hazard scenarios per city (8 simulation steps)
- **Resolution / Units:** Node-scenario & scenario-aggregate | binary failure, step index, population impacted, disruption %
- **Format / Path:** `CSV` — `data/testing/cascade_nodes_test.csv` (12.647 MB)
- **SHA-256:** `6f87602c8c9469102e3181795c4a9f06d6533ff90480851c96c0205ca9554488`
- **Records / CRS:** 40504 | None
- **Description:** 40,504 labeled node-scenario instances across 696 scenarios with strictly pre-simulation input features.
- **Quality & Limitations:** Labels reflect causal simulator rules; zero graph overlap with other splits verified.
- **Processing History:** Simulated via simulate_cascade() and feature-extracted with leak-free t=0 hazard + topological features.
- **Intended Use in CASCADETWIN:** Supervised ML/GNN test partition.

### Cascade Simulation Ground-Truth Dataset (TRAIN Split) (`simulation_labels_train`)

- **Classification:** `SIMULATION_GENERATED_LABELS`
- **Source / Publisher:** CASCADETWIN Deterministic Cascade Engine (S.A.R.A.T.H.I / CASCADETWIN)
- **URL:** local://src/simulation/cascade_engine.py
- **License:** Project Internal
- **Download Date:** 2026-12-19T17:36:02Z
- **Geographic Coverage:** Isolated train city graphs (367 cities)
- **Temporal Coverage:** 8 hazard scenarios per city (8 simulation steps)
- **Resolution / Units:** Node-scenario & scenario-aggregate | binary failure, step index, population impacted, disruption %
- **Format / Path:** `CSV` — `data/training/cascade_nodes_train.csv` (55.297 MB)
- **SHA-256:** `ae28604c7e5fe31a74c3ad1fb28fafb1c99eba6afb1e1adf7f975ce21d8c023e`
- **Records / CRS:** 177144 | None
- **Description:** 177,144 labeled node-scenario instances across 2936 scenarios with strictly pre-simulation input features.
- **Quality & Limitations:** Labels reflect causal simulator rules; zero graph overlap with other splits verified.
- **Processing History:** Simulated via simulate_cascade() and feature-extracted with leak-free t=0 hazard + topological features.
- **Intended Use in CASCADETWIN:** Supervised ML/GNN train partition.

### Cascade Simulation Ground-Truth Dataset (VAL Split) (`simulation_labels_val`)

- **Classification:** `SIMULATION_GENERATED_LABELS`
- **Source / Publisher:** CASCADETWIN Deterministic Cascade Engine (S.A.R.A.T.H.I / CASCADETWIN)
- **URL:** local://src/simulation/cascade_engine.py
- **License:** Project Internal
- **Download Date:** 2026-12-19T17:36:02Z
- **Geographic Coverage:** Isolated val city graphs (86 cities)
- **Temporal Coverage:** 8 hazard scenarios per city (8 simulation steps)
- **Resolution / Units:** Node-scenario & scenario-aggregate | binary failure, step index, population impacted, disruption %
- **Format / Path:** `CSV` — `data/validation/cascade_nodes_val.csv` (12.804 MB)
- **SHA-256:** `b7bd445537d7b5c0574370d7e4a941a8f6800be0c4a57b5cab0ec85801d51786`
- **Records / CRS:** 41040 | None
- **Description:** 41,040 labeled node-scenario instances across 688 scenarios with strictly pre-simulation input features.
- **Quality & Limitations:** Labels reflect causal simulator rules; zero graph overlap with other splits verified.
- **Processing History:** Simulated via simulate_cascade() and feature-extracted with leak-free t=0 hazard + topological features.
- **Intended Use in CASCADETWIN:** Supervised ML/GNN val partition.

### CASCADETWIN Synthetic Multi-Sector City Graphs (540 Topologies) (`synthetic_city_graphs_420`)

- **Classification:** `SYNTHETIC_DATA`
- **Source / Publisher:** CASCADETWIN Synthetic Infrastructure Generator (S.A.R.A.T.H.I / CASCADETWIN Engineering)
- **URL:** local://src/data_pipeline/synthetic_generator.py
- **License:** Project Internal (MIT-equivalent)
- **Download Date:** 2026-12-19T17:36:02Z
- **Geographic Coverage:** Synthetic multi-archetype city configurations (5 urban topologies)
- **Temporal Coverage:** 8 synthetic multi-step scenarios per city (incl. minor-flux & coupled outages)
- **Resolution / Units:** Node & typed cross-sector edge level (11 sectors, 6 dependency types) | elevation (m), backup (h), population, criticality weight, hydro/wind headroom
- **Format / Path:** `JSONL` — `data/synthetic/synthetic_city_graphs.jsonl` (26.088 MB)
- **SHA-256:** `52151330acf4c5c301c90ac98e095571ab4021d519ca77b57edebb5c53cb9958`
- **Records / CRS:** 540 | None
- **Description:** 540 diverse synthetic city graphs with explicit power, water, drainage, transport, telecom, healthcare, emergency, and fuel layers plus borderline minor-flux stress regimes.
- **Quality & Limitations:** Synthetic network topologies; strictly isolated by city ID across train/validation/test partitions.
- **Processing History:** Generated deterministically with seed=2026 across 5 urban resilience archetypes.
- **Intended Use in CASCADETWIN:** Training and evaluating ML/GNN failure propagation and impact prediction models on unseen graph topologies.
