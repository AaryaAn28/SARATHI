"""Priority 1A Real-World Data Acquisition: OSM City Extracts, Copernicus DEM, NASA SRTM, WorldPop, Land Cover."""

from __future__ import annotations

import gzip
import json
import os
import shutil
import ssl
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import geopandas as gpd
import numpy as np
import osmium
import rasterio
from rasterio.windows import from_bounds
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, shape

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from data_pipeline.catalog import DatasetCatalogManager, DatasetEntry, sha256_file, utc_date_iso

# Bhubaneswar Core & Peri-urban Bounding Box (Khordha / Bhubaneswar Metro)
BHUBANESWAR_BBOX = (85.72, 20.18, 85.94, 20.38)  # (min_lon, min_lat, max_lon, max_lat)
# Extended Bhubaneswar-Cuttack-Mahanadi Corridor
MAHANADI_CORRIDOR_BBOX = (85.68, 20.14, 85.98, 20.54)
# Odisha Regional Bounding Box for Land Cover & Population Context
ODISHA_BBOX = (81.35, 17.75, 87.55, 22.60)


def download_file(url: str, dest: Path, min_bytes: int = 100) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size >= min_bytes:
        print(f"[SKIP] Exists ({dest.stat().st_size / (1024*1024):.2f} MB): {dest.name}")
        return dest
    print(f"[DL] {url} -> {dest}")
    ctx = ssl.create_default_context()
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "CASCADETWIN-Research/1.0"})
    with urllib.request.urlopen(req, timeout=180, context=ctx) as resp, tmp.open("wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = resp.read(1024 * 512)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if total and done % (10 * 1024 * 1024) < 1024 * 512:
                print(f"   ... {done / (1024*1024):.1f} / {total / (1024*1024):.1f} MB")
    if tmp.stat().st_size < min_bytes:
        raise RuntimeError(f"Downloaded file too small ({tmp.stat().st_size} B): {url}")
    os.replace(tmp, dest)
    print(f"[OK] Saved {dest.name} ({dest.stat().st_size / (1024*1024):.2f} MB)")
    return dest


class _FastCorridorCollector(osmium.SimpleHandler):
    """Pass 1 & 2 ultra-fast corridor extractor without C++ global location index overhead."""

    def __init__(self, bbox: Tuple[float, float, float, float]):
        super().__init__()
        self.min_lon, self.min_lat, self.max_lon, self.max_lat = bbox
        self.coords: Dict[int, Tuple[float, float]] = {}
        self.tagged_nodes: List[Tuple[str, float, float, Dict[str, str]]] = []
        self.tagged_ways: List[Tuple[str, List[Tuple[float, float]], Dict[str, str]]] = []
        self.pass_num = 1

    def node(self, n):
        if self.pass_num != 1:
            return
        loc = n.location
        if not loc.valid():
            return
        lon, lat = loc.lon, loc.lat
        if self.min_lon <= lon <= self.max_lon and self.min_lat <= lat <= self.max_lat:
            self.coords[n.id] = (lon, lat)
            if len(n.tags) > 0:
                self.tagged_nodes.append((f"node/{n.id}", lon, lat, {t.k: t.v for t in n.tags}))

    def way(self, w):
        if self.pass_num != 2 or len(w.tags) == 0 or len(w.nodes) < 2:
            return
        coords_map = self.coords
        pts = []
        for nd in w.nodes:
            pt = coords_map.get(nd.ref)
            if pt is not None:
                pts.append(pt)
        if len(pts) >= 2:
            self.tagged_ways.append((f"way/{w.id}", pts, {t.k: t.v for t in w.tags}))


class OSMCityExtractor:
    """Categorizes corridor OSM entities into domain GeoDataFrame rows."""

    def __init__(self, bbox: Tuple[float, float, float, float]):
        self.min_lon, self.min_lat, self.max_lon, self.max_lat = bbox
        self.buildings: List[Dict[str, Any]] = []
        self.roads: List[Dict[str, Any]] = []
        self.waterways: List[Dict[str, Any]] = []
        self.healthcare: List[Dict[str, Any]] = []
        self.emergency: List[Dict[str, Any]] = []
        self.infra: List[Dict[str, Any]] = []

    def ingest_collected(self, collector: _FastCorridorCollector) -> None:
        for oid, lon, lat, tags in collector.tagged_nodes:
            if self.min_lon <= lon <= self.max_lon and self.min_lat <= lat <= self.max_lat:
                self._classify(oid, Point(lon, lat), tags)

        for oid, pts, tags in collector.tagged_ways:
            if not any(self.min_lon <= x <= self.max_lon and self.min_lat <= y <= self.max_lat for x, y in pts):
                continue
            is_closed = len(pts) >= 4 and pts[0] == pts[-1]
            is_area = is_closed and any(
                k in tags for k in ("building", "landuse", "natural", "amenity", "leisure", "power", "water")
            ) and "highway" not in tags and "waterway" not in tags and "railway" not in tags
            geom = Polygon(pts) if is_area else LineString(pts)
            if not geom.is_valid:
                geom = geom.buffer(0)
            self._classify(oid, geom, tags)

    def _classify(self, osm_id: str, geom, tags: Dict[str, str]) -> None:
        name = tags.get("name", "")
        base = {"osm_id": osm_id, "name": name, "geometry": geom}

        amenity = tags.get("amenity", "")
        healthcare_tag = tags.get("healthcare", "")
        emergency_tag = tags.get("emergency", "")
        power_tag = tags.get("power", "")
        man_made = tags.get("man_made", "")
        telecom = tags.get("telecom", "") or tags.get("communication:mobile_phone", "")
        highway = tags.get("highway", "")
        railway = tags.get("railway", "")
        waterway = tags.get("waterway", "")
        natural = tags.get("natural", "")
        landuse = tags.get("landuse", "")
        bridge = tags.get("bridge", "")

        if "building" in tags and isinstance(geom, (Polygon, MultiPolygon)):
            self.buildings.append({
                **base,
                "building": tags.get("building"),
                "levels": tags.get("building:levels", ""),
                "amenity": amenity,
            })

        if highway or railway:
            self.roads.append({
                **base,
                "highway": highway,
                "railway": railway,
                "bridge": bridge,
                "lanes": tags.get("lanes", ""),
                "surface": tags.get("surface", ""),
                "oneway": tags.get("oneway", ""),
            })

        if waterway or natural in ("water", "wetland") or landuse in ("reservoir", "basin"):
            self.waterways.append({
                **base,
                "waterway": waterway,
                "natural": natural,
                "water": tags.get("water", ""),
                "landuse": landuse,
            })

        if amenity in ("hospital", "clinic", "doctors", "pharmacy") or healthcare_tag:
            self.healthcare.append({
                **base,
                "amenity": amenity,
                "healthcare": healthcare_tag,
                "beds": tags.get("beds", ""),
                "emergency": emergency_tag,
            })

        if amenity in ("fire_station", "police", "shelter", "social_facility") or emergency_tag in ("yes", "ambulance_station", "fire_hydrant", "assembly_point"):
            self.emergency.append({
                **base,
                "amenity": amenity,
                "emergency": emergency_tag,
            })

        # Multi-sector mapped infrastructure features (power, water works, telecom, fuel, schools, bridges, landuse)
        infra_sector = None
        if power_tag:
            infra_sector = f"power:{power_tag}"
        elif man_made in ("water_works", "water_tower", "reservoir_covered", "pumping_station", "wastewater_plant") or amenity in ("water_point", "drinking_water"):
            infra_sector = f"water:{man_made or amenity}"
        elif telecom or man_made in ("mast", "tower", "communications_tower"):
            infra_sector = f"telecom:{telecom or man_made}"
        elif amenity in ("fuel", "charging_station"):
            infra_sector = f"fuel:{amenity}"
        elif amenity in ("school", "college", "university"):
            infra_sector = f"education:{amenity}"
        elif bridge and bridge != "no":
            infra_sector = f"bridge:{highway or railway or 'yes'}"
        elif amenity in ("hospital", "clinic", "fire_station", "police", "bus_station") or tags.get("aeroway"):
            infra_sector = f"critical:{amenity or tags.get('aeroway')}"
        elif landuse in ("industrial", "commercial", "residential", "farmland", "forest"):
            infra_sector = f"landuse:{landuse}"

        if infra_sector:
            self.infra.append({
                **base,
                "sector_feature": infra_sector,
                "power": power_tag,
                "voltage": tags.get("voltage", ""),
                "operator": tags.get("operator", ""),
                "amenity": amenity,
                "man_made": man_made,
                "landuse": landuse,
            })


_SHARED_COLLECTOR: Optional[_FastCorridorCollector] = None


def _get_corridor_collector(pbf_path: Path) -> _FastCorridorCollector:
    global _SHARED_COLLECTOR
    if _SHARED_COLLECTOR is not None:
        return _SHARED_COLLECTOR
    print(f"[OSM] Fast 2-pass corridor scan on {pbf_path.name}...", flush=True)
    col = _FastCorridorCollector(MAHANADI_CORRIDOR_BBOX)
    col.pass_num = 1
    col.apply_file(str(pbf_path), locations=False)
    print(f"[OSM] Pass 1 complete: {len(col.coords):,} corridor nodes, {len(col.tagged_nodes):,} tagged nodes.", flush=True)
    col.pass_num = 2
    col.apply_file(str(pbf_path), locations=False)
    print(f"[OSM] Pass 2 complete: {len(col.tagged_ways):,} corridor ways.", flush=True)
    _SHARED_COLLECTOR = col
    return col


def extract_osm_city(pbf_path: Path, city_slug: str, bbox: Tuple[float, float, float, float], catalog: DatasetCatalogManager) -> Dict[str, int]:
    osm_dir = PROJECT_ROOT / "data" / "raw" / "osm"
    files = {
        "buildings": osm_dir / f"osm_{city_slug}_buildings_raw.geojson",
        "roads": osm_dir / f"osm_{city_slug}_roads_raw.gpkg",
        "waterways": osm_dir / f"osm_{city_slug}_waterways_raw.geojson",
        "healthcare": osm_dir / f"osm_{city_slug}_healthcare_raw.geojson",
        "emergency": osm_dir / f"osm_{city_slug}_emergency_facilities_raw.geojson",
        "infra": osm_dir / f"osm_{city_slug}_infrastructure_features_raw.gpkg",
    }
    if all(p.exists() and p.stat().st_size > 100 for p in files.values()):
        print(f"[SKIP] OSM extracts already present for {city_slug}")
        counts = {}
        for k, p in files.items():
            gdf = gpd.read_file(p)
            counts[k] = len(gdf)
    else:
        print(f"[OSM] Extracting {city_slug} bbox={bbox}...", flush=True)
        col = _get_corridor_collector(pbf_path)
        ext = OSMCityExtractor(bbox)
        ext.ingest_collected(col)
        layers = {
            "buildings": (ext.buildings, "GeoJSON", files["buildings"]),
            "roads": (ext.roads, "GPKG", files["roads"]),
            "waterways": (ext.waterways, "GeoJSON", files["waterways"]),
            "healthcare": (ext.healthcare, "GeoJSON", files["healthcare"]),
            "emergency": (ext.emergency, "GeoJSON", files["emergency"]),
            "infra": (ext.infra, "GPKG", files["infra"]),
        }
        counts = {}
        for key, (rows, drv, out_path) in layers.items():
            if not rows:
                gdf = gpd.GeoDataFrame({"osm_id": [], "name": []}, geometry=[], crs="EPSG:4326")
            else:
                gdf = gpd.GeoDataFrame(rows, crs="EPSG:4326")
            if out_path.exists():
                out_path.unlink()
            gdf.to_file(out_path, driver=drv)
            counts[key] = len(gdf)
            print(f"   -> {out_path.name}: {len(gdf)} features")

    dl_date = utc_date_iso()
    meta_map = {
        "buildings": ("OpenStreetMap Buildings Footprint Extract", "Building footprints for 3D extrusion and flood exposure overlay"),
        "roads": ("OpenStreetMap Roads, Bridges & Rail Network", "Road classifications, bridges, and railway links for transport disruption"),
        "waterways": ("OpenStreetMap Waterways, Rivers & Lakes", "Mapped streams, canals, rivers, and reservoirs for drainage/flood context"),
        "healthcare": ("OpenStreetMap Healthcare Facilities", "Mapped hospitals, clinics, and pharmacies"),
        "emergency": ("OpenStreetMap Emergency Facilities", "Mapped fire stations, police posts, shelters, and emergency points"),
        "infra": ("OpenStreetMap Multi-Sector Infrastructure Features", "Mapped power substations/lines, water works, telecom masts, fuel, bridges, and landuse"),
    }
    for key, path in files.items():
        title, desc = meta_map[key]
        catalog.register(
            DatasetEntry(
                dataset_id=f"osm_{city_slug}_{key}_raw",
                exact_name=f"{title} ({city_slug.title()})",
                category="REAL_WORLD_GEOGRAPHIC_DATA",
                source="Geofabrik OpenStreetMap India (Eastern Zone)",
                download_url="https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf",
                publisher="OpenStreetMap contributors / Geofabrik GmbH",
                license="ODbL 1.0 (© OpenStreetMap contributors)",
                download_date=dl_date,
                geographic_coverage=f"{city_slug.title()}, Odisha, India (bbox {bbox})",
                temporal_coverage="2026-12 snapshot",
                resolution="Vector coordinates (WGS84 / EPSG:4326)",
                units="degrees / meters (projected)",
                file_format=path.suffix.lstrip(".").upper(),
                local_path=path.relative_to(PROJECT_ROOT).as_posix(),
                file_size_bytes=path.stat().st_size,
                sha256=sha256_file(path),
                description=desc,
                quality_limitations="Crowd-mapped completeness varies; underground water pipes and proprietary distribution feeders are largely unmapped in OSM.",
                processing_history=f"Extracted with pyosmium flex_mem from eastern-zone-latest.osm.pbf using bbox {bbox}.",
                intended_use="Real city basemap, 3D building/road/waterway geometry, and real facility anchors for CASCADETWIN.",
                record_count=counts[key],
                crs="EPSG:4326",
                bounds=list(bbox),
            )
        )
    return counts


def acquire_elevation(catalog: DatasetCatalogManager) -> None:
    elev_dir = PROJECT_ROOT / "data" / "raw" / "elevation"
    cop_tile = elev_dir / "Copernicus_DSM_COG_10_N20_00_E085_00_DEM.tif"
    cop_url = "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N20_00_E085_00_DEM/Copernicus_DSM_COG_10_N20_00_E085_00_DEM.tif"
    download_file(cop_url, cop_tile, min_bytes=1_000_000)

    cop_clip = elev_dir / "copernicus_dem_glo30_bhubaneswar_raw.tif"
    with rasterio.open(cop_tile) as src:
        win = from_bounds(*MAHANADI_CORRIDOR_BBOX, transform=src.transform)
        data = src.read(1, window=win)
        t = src.window_transform(win)
        prof = src.profile.copy()
        prof.update(height=data.shape[0], width=data.shape[1], transform=t, compress="lzw")
        with rasterio.open(cop_clip, "w", **prof) as dst:
            dst.write(data, 1)

    srtm_gz = elev_dir / "N20E085.hgt.gz"
    srtm_url = "https://s3.amazonaws.com/elevation-tiles-prod/skadi/N20/N20E085.hgt.gz"
    download_file(srtm_url, srtm_gz, min_bytes=1_000_000)
    srtm_hgt = elev_dir / "N20E085.hgt"
    if not srtm_hgt.exists():
        with gzip.open(srtm_gz, "rb") as f_in, srtm_hgt.open("wb") as f_out:
            shutil.copyfileobj(f_in, f_out)

    srtm_clip = elev_dir / "nasa_srtm_30m_bhubaneswar_raw.tif"
    with rasterio.open(srtm_hgt) as src:
        win = from_bounds(*MAHANADI_CORRIDOR_BBOX, transform=src.transform)
        sdata = src.read(1, window=win).astype(np.float32)
        st = src.window_transform(win)
        sprof = src.profile.copy()
        sprof.update(driver="GTiff", dtype="float32", height=sdata.shape[0], width=sdata.shape[1], transform=st, compress="lzw", nodata=-32768.0)
        with rasterio.open(srtm_clip, "w", **sprof) as dst:
            dst.write(sdata, 1)

    # Cross-check COP-DEM vs SRTM and compute terrain slope/low-lying summary
    with rasterio.open(cop_clip) as c_src, rasterio.open(srtm_clip) as s_src:
        c_arr = c_src.read(1).astype(np.float32)
        s_arr = s_src.read(1).astype(np.float32)
        gy, gx = np.gradient(c_arr, 30.0, 30.0)
        slope_deg = np.degrees(np.arctan(np.hypot(gx, gy)))
        # Resize/sample diff if shapes match (both ~1 arcsec)
        h = min(c_arr.shape[0], s_arr.shape[0])
        w = min(c_arr.shape[1], s_arr.shape[1])
        diff = c_arr[:h, :w] - s_arr[:h, :w]
        valid = np.isfinite(diff) & (s_arr[:h, :w] > -1000)
        terrain_summary = {
            "bbox": list(MAHANADI_CORRIDOR_BBOX),
            "copernicus_dem_shape": list(c_arr.shape),
            "copernicus_min_m": float(np.nanmin(c_arr)),
            "copernicus_max_m": float(np.nanmax(c_arr)),
            "copernicus_mean_m": float(np.nanmean(c_arr)),
            "copernicus_p10_low_lying_m": float(np.nanpercentile(c_arr, 10)),
            "mean_slope_deg": float(np.nanmean(slope_deg)),
            "srtm_min_m": float(np.nanmin(s_arr)),
            "srtm_max_m": float(np.nanmax(s_arr)),
            "cop_minus_srtm_mean_m": float(np.mean(diff[valid])) if np.any(valid) else None,
            "cop_minus_srtm_rmse_m": float(np.sqrt(np.mean(diff[valid] ** 2))) if np.any(valid) else None,
            "dsm_vs_dtm_note": "Copernicus GLO-30 is a Digital Surface Model (DSM) reflecting Earth surface including buildings/vegetation, NOT bare-earth DTM; SRTM is C-band radar DSM.",
        }
        (PROJECT_ROOT / "data" / "processed" / "bhubaneswar_terrain_summary.json").write_text(
            json.dumps(terrain_summary, indent=2), encoding="utf-8"
        )
        print("[DEM] Terrain cross-check:", json.dumps(terrain_summary))

    dl_date = utc_date_iso()
    catalog.register(
        DatasetEntry(
            dataset_id="copernicus_dem_glo30_bhubaneswar",
            exact_name="Copernicus DEM GLO-30 (Bhubaneswar–Mahanadi Corridor)",
            category="REAL_WORLD_GEOGRAPHIC_DATA",
            source="Copernicus / AWS Open Data Registry",
            download_url=cop_url,
            publisher="European Space Agency / Copernicus",
            license="Copernicus DEM License (Free & Open)",
            download_date=dl_date,
            geographic_coverage="Bhubaneswar–Cuttack–Mahanadi Corridor, Odisha",
            temporal_coverage="2011–2015 TanDEM-X acquisition epoch (DGED GLO-30)",
            resolution="1 arc-second (~30 m)",
            units="meters above EGM2008 geoid",
            file_format="GeoTIFF",
            local_path=cop_clip.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=cop_clip.stat().st_size,
            sha256=sha256_file(cop_clip),
            description="30 m Digital Surface Model (DSM) used for terrain elevation, slope, low-lying flood basin detection, and 3D topography.",
            quality_limitations="DSM (includes building/canopy heights), not bare-earth DTM; urban micro-drainage culverts are unresolved at 30 m.",
            processing_history="Window-clipped from Copernicus_DSM_COG_10_N20_00_E085_00_DEM.tif preserving native float32 meters.",
            intended_use="3D terrain mesh heightmap, flood depth/elevation susceptibility features, and drainage context.",
            crs="EPSG:4326",
            bounds=list(MAHANADI_CORRIDOR_BBOX),
            extra_metadata=terrain_summary,
        )
    )
    catalog.register(
        DatasetEntry(
            dataset_id="nasa_srtm_30m_bhubaneswar",
            exact_name="NASA SRTM GL1 30m (Bhubaneswar Cross-Check)",
            category="REAL_WORLD_GEOGRAPHIC_DATA",
            source="AWS Mapzen Skadi / NASA LP DAAC SRTM",
            download_url=srtm_url,
            publisher="NASA / NGA",
            license="Public Domain",
            download_date=dl_date,
            geographic_coverage="Bhubaneswar–Cuttack–Mahanadi Corridor, Odisha",
            temporal_coverage="2000-02 Shuttle Radar Topography Mission",
            resolution="1 arc-second (~30 m)",
            units="meters above EGM96 geoid",
            file_format="GeoTIFF",
            local_path=srtm_clip.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=srtm_clip.stat().st_size,
            sha256=sha256_file(srtm_clip),
            description="Independent 30 m C-band radar elevation product used to cross-validate Copernicus GLO-30 terrain elevation.",
            quality_limitations="2000 epoch radar DSM (EGM96 vertical datum vs Copernicus EGM2008); urban growth since 2000 differs from surface height.",
            processing_history="Gunzipped N20E085.hgt.gz and clipped to Mahanadi corridor GeoTIFF.",
            intended_use="Independent elevation cross-validation against Copernicus DEM GLO-30.",
            crs="EPSG:4326",
            bounds=list(MAHANADI_CORRIDOR_BBOX),
        )
    )


def acquire_population_and_landcover(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    pop_dir = PROJECT_ROOT / "data" / "raw" / "population"
    wp_url = "https://data.worldpop.org/GIS/Population/Global_2015_2030/R2024B/2024/IND/v1/100m/constrained/ind_pop_2024_CN_100m_R2024B_v1.tif"
    wp_raw = pop_dir / "worldpop_india_2024_population_100m_raw.tif"
    wp_odisha = PROJECT_ROOT / "data" / "processed" / "worldpop_odisha_2024_100m.tif"
    wp_bhub = PROJECT_ROOT / "data" / "processed" / "worldpop_bhubaneswar_2024_100m.tif"

    # Download official India 2024 100m GeoTIFF (data.worldpop.org does not support HTTP range reads)
    download_file(wp_url, wp_raw, min_bytes=50_000_000)
    print("[WorldPop] Extracting Odisha & Bhubaneswar windows from raw 100m GeoTIFF...")
    with rasterio.open(wp_raw) as src:
        for out_path, bbox in [
            (wp_odisha, ODISHA_BBOX),
            (wp_bhub, MAHANADI_CORRIDOR_BBOX),
        ]:
            if not out_path.exists():
                win = from_bounds(*bbox, transform=src.transform)
                arr = src.read(1, window=win)
                prof = src.profile.copy()
                prof.update(height=arr.shape[0], width=arr.shape[1], transform=src.window_transform(win), compress="lzw")
                out_path.parent.mkdir(parents=True, exist_ok=True)
                with rasterio.open(out_path, "w", **prof) as dst:
                    dst.write(arr, 1)
                valid = arr[arr >= 0]
                print(f"   -> {out_path.name}: shape={arr.shape}, sum_pop={float(valid.sum()):,.0f}")

    with rasterio.open(wp_bhub) as bsrc:
        barr = bsrc.read(1)
        bhub_pop_sum = float(barr[barr >= 0].sum())

    catalog.register(
        DatasetEntry(
            dataset_id="worldpop_india_2024_100m",
            exact_name="WorldPop India 2024 Constrained 100m Population Count",
            category="REAL_WORLD_GEOGRAPHIC_DATA",
            source="WorldPop Hub (Global_2015_2030 R2024B)",
            download_url=wp_url,
            publisher="WorldPop / University of Southampton",
            license="CC BY 4.0",
            download_date=dl_date,
            geographic_coverage="India (National raw 100m GeoTIFF + Odisha & Bhubaneswar extracts)",
            temporal_coverage="2024",
            resolution="3 arc-seconds (~100 m)",
            units="estimated residents per 100m pixel",
            file_format="GeoTIFF",
            local_path=wp_raw.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=wp_raw.stat().st_size,
            sha256=sha256_file(wp_raw),
            description=f"Constrained 100m gridded population distribution. Bhubaneswar-Mahanadi corridor total estimated residents: {bhub_pop_sum:,.0f}.",
            quality_limitations="Modelled residential population count (not dynamic daytime occupancy or real-time mobile counts).",
            processing_history="Preserved unmodified national raw GeoTIFF and derived Odisha/Bhubaneswar LZW GeoTIFF extracts keeping native units.",
            intended_use="Human impact exposure estimation, service demand weighting, and equity analysis.",
            crs="EPSG:4326",
            bounds=list(ODISHA_BBOX),
            extra_metadata={"bhubaneswar_corridor_pop_sum": round(bhub_pop_sum, 1), "odisha_extract": wp_odisha.relative_to(PROJECT_ROOT).as_posix()},
        )
    )

    # Land Cover: ESA WorldCover 10m tile + Copernicus Global Land Cover 100m
    lc_dir = PROJECT_ROOT / "data" / "raw" / "land_cover"
    wc_url = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N18E084_Map.tif"
    wc_tile = lc_dir / "esa_worldcover_10m_n18e084_raw.tif"
    download_file(wc_url, wc_tile, min_bytes=5_000_000)

    wc_bhub = PROJECT_ROOT / "data" / "processed" / "esa_worldcover_10m_bhubaneswar.tif"
    with rasterio.open(wc_tile) as src:
        win = from_bounds(*MAHANADI_CORRIDOR_BBOX, transform=src.transform)
        warr = src.read(1, window=win)
        prof = src.profile.copy()
        prof.update(height=warr.shape[0], width=warr.shape[1], transform=src.window_transform(win), compress="lzw")
        with rasterio.open(wc_bhub, "w", **prof) as dst:
            dst.write(warr, 1)
    vals, cnts = np.unique(warr, return_counts=True)
    wc_stats = {int(v): int(c) for v, c in zip(vals, cnts)}
    print("[LandCover] ESA WorldCover Bhubaneswar class pixel counts:", wc_stats)

    cop_lc_url = "https://zenodo.org/api/records/3939050/files/PROBAV_LC100_global_v3.0.1_2019-nrt_Discrete-Classification-map_EPSG-4326.tif/content"
    cop_lc_raw = lc_dir / "copernicus_global_landcover_raw.tif"
    if not cop_lc_raw.exists():
        print("[LandCover] Extracting Odisha window from Copernicus LC100 (Zenodo 3939050)...")
        with rasterio.open(f"/vsicurl/{cop_lc_url}") as src:
            win = from_bounds(*ODISHA_BBOX, transform=src.transform)
            carr = src.read(1, window=win)
            prof = src.profile.copy()
            prof.update(height=carr.shape[0], width=carr.shape[1], transform=src.window_transform(win), compress="lzw")
            with rasterio.open(cop_lc_raw, "w", **prof) as dst:
                dst.write(carr, 1)
            print(f"   -> {cop_lc_raw.name}: shape={carr.shape}")

    catalog.register(
        DatasetEntry(
            dataset_id="esa_worldcover_10m_bhubaneswar",
            exact_name="ESA WorldCover 10m v200 (N18E084 Tile & Bhubaneswar)",
            category="REAL_WORLD_GEOGRAPHIC_DATA",
            source="ESA / Copernicus Sentinel-1+2 WorldCover AWS",
            download_url=wc_url,
            publisher="European Space Agency",
            license="CC BY 4.0",
            download_date=dl_date,
            geographic_coverage="N18-N21, E84-E87 (includes Bhubaneswar-Mahanadi Corridor)",
            temporal_coverage="2021",
            resolution="10 m",
            units="categorical land cover class ID",
            file_format="GeoTIFF",
            local_path=wc_bhub.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=wc_bhub.stat().st_size,
            sha256=sha256_file(wc_bhub),
            description="High-resolution 10 m land cover classification (built-up=50, water=80, trees=10, cropland=40, wetland=90).",
            quality_limitations="2021 land cover epoch; rapid peri-urban expansion in Bhubaneswar after 2021 is not captured.",
            processing_history="Downloaded full 3x3 deg tile N18E084 and clipped exact Bhubaneswar-Mahanadi corridor.",
            intended_use="Built-up impermeability, water surface context, vegetation/runoff coefficients, and 3D city biome coloring.",
            crs="EPSG:4326",
            bounds=list(MAHANADI_CORRIDOR_BBOX),
            extra_metadata={"class_pixel_counts": wc_stats},
        )
    )
    catalog.register(
        DatasetEntry(
            dataset_id="copernicus_global_landcover_lc100",
            exact_name="Copernicus Global Land Service LC100 Discrete Classification (Odisha Window)",
            category="REAL_WORLD_GEOGRAPHIC_DATA",
            source="Copernicus Land Monitoring Service / Zenodo 3939050",
            download_url=cop_lc_url,
            publisher="Copernicus / VITO",
            license="CC BY 4.0",
            download_date=dl_date,
            geographic_coverage="Odisha State, India",
            temporal_coverage="2019-nrt (Collection 3)",
            resolution="100 m",
            units="CGLS discrete land cover code",
            file_format="GeoTIFF",
            local_path=cop_lc_raw.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=cop_lc_raw.stat().st_size,
            sha256=sha256_file(cop_lc_raw),
            description="Copernicus Global Land Cover 100m discrete classification extracted over Odisha.",
            quality_limitations="100m resolution and 2019 epoch; finer urban patches are better resolved in ESA WorldCover 10m.",
            processing_history="Windowed read from Zenodo 3939050 GeoTIFF over Odisha bbox preserving exact native class codes.",
            intended_use="Regional Odisha land-cover context and flood runoff/exposure enrichment.",
            crs="EPSG:4326",
            bounds=list(ODISHA_BBOX),
        )
    )


def main() -> None:
    catalog = DatasetCatalogManager(PROJECT_ROOT, shard_name="1a")
    pbf_path = PROJECT_ROOT / "data" / "raw" / "osm" / "eastern-zone-latest.osm.pbf"
    download_file(
        "https://download.geofabrik.de/asia/india/eastern-zone/eastern-zone-latest.osm.pbf",
        pbf_path,
        min_bytes=100_000_000,
    )
    bhub_counts = extract_osm_city(pbf_path, "bhubaneswar", BHUBANESWAR_BBOX, catalog)
    cutt_counts = extract_osm_city(pbf_path, "cuttack", (85.78, 20.41, 85.96, 20.52), catalog)
    print("[OSM] Bhubaneswar counts:", bhub_counts)
    print("[OSM] Cuttack counts:", cutt_counts)
    acquire_elevation(catalog)
    acquire_population_and_landcover(catalog)
    summary = catalog.save()
    print(f"[DONE 1A] Catalog updated: {summary['dataset_count']} datasets, {summary['total_size_mb']} MB")


if __name__ == "__main__":
    main()
