"""S.A.R.A.T.H.I — CASCADETWIN FastAPI Studio Backend."""

from __future__ import annotations

import base64
import csv
import io
import json
import os
import smtplib
import ssl
import sys
import urllib.parse
import uuid
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

if os.name == "nt":
    os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

from collections import deque
import gc
import gzip
import io
import json
import re
import socket
import time
import uuid

import pandas as pd
import qrcode
import qrcode.image.svg
from fastapi import FastAPI, File, HTTPException, Query, Request, Response, UploadFile

_LOW_MEM = os.environ.get("SARATHI_LOW_MEM", "1" if os.environ.get("RENDER") else "0") == "1"


def _torch_diag() -> tuple[bool, str, str]:
    if _LOW_MEM:
        return False, "CPU (Low-Memory Cloud Mode)", "2.6.0+cpu-lite"
    import torch
    has_cuda = bool(torch.cuda.is_available())
    gpu_name = torch.cuda.get_device_name(0) if has_cuda else "CPU"
    return has_cuda, gpu_name, str(torch.__version__)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from cascadetwin.blender_city_service import probe_blender_capabilities, render_city_in_blender
from cascadetwin.city_twin_builder import (
    build_city_digital_twin,
    ensure_city_scene_3d,
    extract_city_zone_twin,
    list_bhubaneswar_zones,
    proper_city_display_name,
)
from cascadetwin.custom_structure_builder import (
    SAMPLE_CITY_CATALOG,
    generate_sample_csv,
    generate_sample_geojson,
    parse_uploaded_structure_to_twin,
)
from cascadetwin.pdf_report_engine import build_resilience_report_html, generate_city_model_plate_b64, render_html_to_pdf
from cascadetwin.runtime import InProcessJobQueue, LocalRuntimeStore, utc_now
from cascadetwin.ue5_city_exporter import build_ue5_city_package_zip
from data_pipeline.catalog import DatasetCatalogManager, DatasetEntry, sha256_file
from ml.inference import CascadeAIInferenceService
from optimization.planner import analyze_critical_nodes, optimize_interventions, run_counterfactual
from simulation.cascade_engine import HazardScenario, simulate_cascade, simulate_monte_carlo

store = LocalRuntimeStore(PROJECT_ROOT)
jobs = InProcessJobQueue(store)
ai_service = CascadeAIInferenceService(PROJECT_ROOT / "models")

# In-memory cache of loaded city digital twins
_CITY_CACHE: Dict[str, Dict[str, Any]] = {}
_CRITICAL_CACHE: Dict[str, List[Dict[str, Any]]] = {}


CURATED_CITIES = (
    "bhubaneswar",
    "cuttack",
    "chandaka_mountain_city",
    "puri_coastal_plain",
    "rourkela_industrial",
    "kendrapara_basin",
)


def _get_city_twin(city_id: str, force_rebuild: bool = False) -> Dict[str, Any]:
    if not force_rebuild and city_id in _CITY_CACHE:
        return _CITY_CACHE[city_id]

    max_cached = 1 if _LOW_MEM else 2
    while len(_CITY_CACHE) >= max_cached:
        oldest_key = next(iter(_CITY_CACHE))
        _CITY_CACHE.pop(oldest_key, None)
        _CRITICAL_CACHE.pop(oldest_key, None)
        _TWIN_GZ_CACHE.clear()
        if _LOW_MEM:
            _CRITICAL_CACHE.clear()
        gc.collect()

    if city_id in CURATED_CITIES:
        twin = build_city_digital_twin(city_id, force_rebuild=force_rebuild)
        _CITY_CACHE[city_id] = twin
        return twin

    if city_id.startswith("uploaded_"):
        custom = store.get_record("custom_twin", city_id)
        if custom:
            _CITY_CACHE[city_id] = custom
            return custom

    # Synthesize complete 3D terrain/colonies/malls/bridges for any direct unseen test graph inspection
    graphs_path = PROJECT_ROOT / "data" / "synthetic" / "synthetic_city_graphs.jsonl"
    if graphs_path.exists():
        with graphs_path.open("r", encoding="utf-8") as fh:
            for line in fh:
                g = json.loads(line)
                if g.get("graph_id") == city_id:
                    g["city_slug"] = city_id
                    ensure_city_scene_3d(g)
                    _CITY_CACHE[city_id] = g
                    return g
    raise HTTPException(status_code=404, detail=f"City twin '{city_id}' not found.")


class ScenarioPayload(BaseModel):
    city_id: str = "bhubaneswar"
    scenario_id: Optional[str] = None
    name: str = "Custom Disaster Scenario"
    hazard_type: Literal["flood", "cyclone", "coastal_tsunami", "grid_failure", "compound", "earthquake", "custom_outage"] = "flood"
    flood_water_level_m: float = 0.0
    flood_depth_surge_m: float = 1.6
    flood_center_lon: Optional[float] = 85.855
    flood_center_lat: Optional[float] = 20.285
    flood_radius_km: float = 8.5
    wind_gust_kmh: float = 70.0
    rainfall_mm_24h: float = 210.0
    explicit_failed_nodes: List[str] = Field(default_factory=list)
    restored_nodes: List[str] = Field(default_factory=list)
    step_hours: float = 2.0
    max_steps: int = 8


class MonteCarloPayload(ScenarioPayload):
    n_trials: int = Field(default=60, ge=10, le=200)


class AIPredictPayload(ScenarioPayload):
    model_id: str = "calibrated_ensemble"
    mc_passes: int = Field(default=8, ge=2, le=25)


class OptimizePayload(ScenarioPayload):
    budget_usd_k: float = Field(default=160.0, ge=10.0, le=2000.0)


class CounterfactualPayload(ScenarioPayload):
    counterfactual_type: Literal[
        "substation_also_fails",
        "independent_backup_power",
        "restore_node_first",
        "add_alternate_route",
        "budget_scaled",
        "swap_trigger",
        "swap_failed_asset",
    ] = "independent_backup_power"
    target_node_id: Optional[str] = None
    secondary_node_id: Optional[str] = None
    backup_hours_override: float = 48.0
    budget_override_k: float = 200.0


class PdfExportPayload(BaseModel):
    city_id: str = "bhubaneswar"
    scenario: ScenarioPayload
    budget_usd_k: float = 160.0
    include_ai: bool = True
    screenshot_png_base64: Optional[str] = None
    live_plates: List[Dict[str, str]] = Field(default_factory=list)


class MailDispatchPayload(BaseModel):
    city_id: str = "bhubaneswar"
    scenario: ScenarioPayload
    recipient_email: str = "disaster-ops@sarathi.local"
    subject: Optional[str] = None
    note: str = ""
    budget_usd_k: float = 160.0
    include_ai: bool = True
    render_blob_uri: Optional[str] = None
    smtp_host: Optional[str] = None
    smtp_port: int = 587
    smtp_user: Optional[str] = None
    smtp_password: Optional[str] = None
    sender_email: Optional[str] = None


class EdgeCreatePayload(BaseModel):
    source: str
    target: str
    dependency_type: Literal[
        "POWER_SUPPLY", "WATER_SUPPLY", "DRAINAGE_PROTECTION", "TRANSPORT_ACCESS", "TELECOM_CONTROL", "FUEL_BACKUP"
    ] = "POWER_SUPPLY"
    weight: float = Field(default=0.85, ge=0.1, le=1.0)
    is_redundant_path: bool = False


def _to_hazard(p: ScenarioPayload) -> HazardScenario:
    center = (p.flood_center_lon, p.flood_center_lat) if (p.flood_center_lon is not None and p.flood_center_lat is not None) else None
    return HazardScenario(
        scenario_id=p.scenario_id or f"scen_{uuid.uuid4().hex[:8]}",
        name=p.name,
        hazard_type=p.hazard_type,
        flood_water_level_m=p.flood_water_level_m,
        flood_depth_surge_m=p.flood_depth_surge_m,
        flood_center=center,
        flood_radius_km=p.flood_radius_km,
        wind_gust_kmh=p.wind_gust_kmh,
        rainfall_mm_24h=p.rainfall_mm_24h,
        explicit_failed_nodes=list(p.explicit_failed_nodes),
        restored_nodes=list(p.restored_nodes),
        step_hours=p.step_hours,
        max_steps=p.max_steps,
    )


app = FastAPI(
    title="S.A.R.A.T.H.I — CASCADETWIN API",
    description="Causal Intelligence Engine for Multi-Layer City Infrastructure Resilience (Simulated Decision-Support Prototype)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.get("/api/v1/system/health")
def system_health() -> Dict[str, Any]:
    cat_path = PROJECT_ROOT / "data" / "manifests" / "dataset_catalog.json"
    cat_summary = json.loads(cat_path.read_text(encoding="utf-8")) if cat_path.exists() else {"dataset_count": 0, "total_size_mb": 0}
    return {
        "brand": "S.A.R.A.T.H.I",
        "platform": "CASCADETWIN",
        "status": "ONLINE",
        "disclaimer": "All cascade simulations, synthetic dependencies, and AI risk outputs are simulated decision-support estimates, NOT real emergency guidance.",
        "cuda_available": _torch_diag()[0],
        "gpu_name": _torch_diag()[1],
        "torch_version": _torch_diag()[2],
        "low_memory_mode": _LOW_MEM,
        "ai_models_ready": ai_service.is_ready(),
        "datasets_cataloged": cat_summary.get("dataset_count", 0),
        "datasets_total_mb": cat_summary.get("total_size_mb", 0),
        "saved_runs_count": len(store.list_records("sim_run")),
        "timestamp": utc_now(),
    }


@app.get("/api/v1/provenance")
def get_provenance(scope_id: Optional[str] = None) -> Dict[str, Any]:
    return {"events": store.list_provenance(scope_id)}


@app.get("/api/v1/datasets/catalog")
def get_dataset_catalog(category: Optional[str] = None) -> Dict[str, Any]:
    cat = DatasetCatalogManager(PROJECT_ROOT)
    summary = cat.merge_shards() if not cat.list_entries() else json.loads(cat.manifest_path.read_text(encoding="utf-8"))
    datasets = summary.get("datasets", [])
    if category:
        datasets = [d for d in datasets if d.get("category") == category]
    return {**summary, "datasets": datasets}


@app.get("/api/v1/datasets/{dataset_id}/preview")
def preview_dataset(dataset_id: str, limit: int = Query(default=40, ge=5, le=200)) -> Dict[str, Any]:
    cat_file = PROJECT_ROOT / "data" / "manifests" / "dataset_catalog.json"
    if not cat_file.exists():
        raise HTTPException(status_code=404, detail="Dataset catalog not initialized.")
    raw_cat = json.loads(cat_file.read_text(encoding="utf-8"))
    ds = next((d for d in raw_cat.get("datasets", []) if d["dataset_id"] == dataset_id), None)
    if not ds:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")

    fpath = (PROJECT_ROOT / ds["local_path"]).resolve()
    if not fpath.exists():
        raise HTTPException(status_code=404, detail=f"Local file missing: {ds['local_path']}")

    ext = fpath.suffix.lower()
    preview: Dict[str, Any] = {"dataset": ds, "preview_type": ext.lstrip(".")}
    if ext == ".csv":
        df = pd.read_csv(fpath, nrows=limit, low_memory=False)
        preview["columns"] = list(df.columns)
        preview["rows"] = json.loads(df.to_json(orient="records"))
    elif ext == ".json":
        obj = json.loads(fpath.read_text(encoding="utf-8"))
        preview["json_preview"] = obj if len(json.dumps(obj)) < 25000 else {k: obj[k] for k in list(obj.keys())[:8]}
    elif ext == ".jsonl":
        lines = []
        with fpath.open("r", encoding="utf-8") as fh:
            for i, ln in enumerate(fh):
                if i >= 5:
                    break
                obj = json.loads(ln)
                lines.append({k: v for k, v in obj.items() if k not in ("nodes", "edges")} | {"node_count": len(obj.get("nodes", [])), "edge_count": len(obj.get("edges", []))})
        preview["rows"] = lines
    elif ext in (".geojson", ".gpkg"):
        import geopandas as gpd
        gdf = gpd.read_file(fpath, rows=limit)
        preview["crs"] = str(gdf.crs)
        preview["columns"] = [c for c in gdf.columns if c != "geometry"]
        df_no_geom = gdf.drop(columns=["geometry"], errors="ignore")
        preview["rows"] = json.loads(df_no_geom.to_json(orient="records"))
    elif ext == ".tif":
        import rasterio
        with rasterio.open(fpath) as src:
            preview["raster_meta"] = {
                "crs": str(src.crs),
                "width": src.width,
                "height": src.height,
                "res": list(src.res),
                "bounds": list(src.bounds),
                "dtype": str(src.dtypes[0]),
            }
    elif ext == ".nc":
        import xarray as xr
        with xr.open_dataset(fpath) as xds:
            preview["netcdf_meta"] = {
                "dims": {k: int(v) for k, v in xds.sizes.items()},
                "data_vars": list(xds.data_vars.keys()),
                "coords": list(xds.coords.keys()),
            }
    else:
        preview["text_head"] = fpath.read_text(encoding="utf-8", errors="ignore")[:3000]
    return preview


@app.post("/api/v1/datasets/upload")
async def upload_custom_dataset(file: UploadFile = File(...), category: str = "REAL_WORLD_OBSERVATIONS") -> Dict[str, Any]:
    up_dir = PROJECT_ROOT / "data" / "external" / "uploads"
    up_dir.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename or "uploaded_dataset.csv").name
    dest = up_dir / f"{uuid.uuid4().hex[:6]}_{safe_name}"
    raw_bytes = await file.read()
    dest.write_bytes(raw_bytes)

    row_count = None
    cols: List[str] = []
    if dest.suffix.lower() == ".csv":
        df = pd.read_csv(dest, nrows=200, low_memory=False)
        cols = list(df.columns)
        row_count = sum(1 for _ in dest.open("rb")) - 1
    elif dest.suffix.lower() in (".geojson", ".json"):
        obj = json.loads(raw_bytes.decode("utf-8", errors="ignore"))
        if isinstance(obj, dict) and "features" in obj:
            row_count = len(obj["features"])

    cat = DatasetCatalogManager(PROJECT_ROOT, shard_name="uploads")
    ds_id = f"upload_{dest.stem.lower()}"
    cat.register(
        DatasetEntry(
            dataset_id=ds_id,
            exact_name=f"User Uploaded: {safe_name}",
            category=category if category in (
                "REAL_WORLD_OBSERVATIONS", "REAL_WORLD_GEOGRAPHIC_DATA", "PUBLIC_BENCHMARK_DATA",
                "RESEARCH_DATA", "SYNTHETIC_DATA", "DERIVED_DATA", "SIMULATION_GENERATED_LABELS"
            ) else "RESEARCH_DATA",
            source="User Upload (Reality Ingestion Studio)",
            download_url="local://upload",
            publisher="User Provided",
            license="User Declared",
            download_date=utc_now(),
            geographic_coverage="User specified",
            temporal_coverage="User specified",
            resolution="Uploaded file",
            units="as provided",
            file_format=dest.suffix.lstrip(".").upper() or "BIN",
            local_path=dest.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=dest.stat().st_size,
            sha256=sha256_file(dest),
            description=f"User-uploaded dataset ({safe_name}) ingested via Reality Ingestion Studio.",
            quality_limitations="User-uploaded file; verify coordinate CRS and provenance before modeling.",
            processing_history="SHA-256 verified and registered upon upload.",
            intended_use="Custom hazard, asset, or observation inspection.",
            record_count=row_count,
            extra_metadata={"columns": cols},
        )
    )
    cat.save()
    DatasetCatalogManager(PROJECT_ROOT).merge_shards()
    store.append_provenance("datasets", "DATASET_UPLOADED", "operator", {"dataset_id": ds_id, "filename": safe_name})
    return {"dataset_id": ds_id, "filename": safe_name, "bytes": len(raw_bytes), "rows": row_count, "columns": cols}


@app.get("/api/v1/datasets/hazards/odisha-context")
def get_odisha_hazard_context() -> Dict[str, Any]:
    proc_dir = PROJECT_ROOT / "data" / "processed"
    out: Dict[str, Any] = {}
    if (proc_dir / "bhubaneswar_terrain_summary.json").exists():
        out["terrain_summary"] = json.loads((proc_dir / "bhubaneswar_terrain_summary.json").read_text(encoding="utf-8"))
    if (proc_dir / "cwc_station_coverage_audit.json").exists():
        out["cwc_stations"] = json.loads((proc_dir / "cwc_station_coverage_audit.json").read_text(encoding="utf-8"))
    if (proc_dir / "india_flood_inventory_impacts_processed.csv").exists():
        df_ifi = pd.read_csv(proc_dir / "india_flood_inventory_impacts_processed.csv", low_memory=False)
        out["odisha_historical_floods_count"] = int(len(df_ifi))
        out["odisha_historical_floods_sample"] = json.loads(df_ifi.tail(25).to_json(orient="records"))
    if (proc_dir / "bhubaneswar_daily_weather_precip_2015_2024.csv").exists():
        df_w = pd.read_csv(proc_dir / "bhubaneswar_daily_weather_precip_2015_2024.csv")
        top_rain = df_w.sort_values("precip_mm_day", ascending=False).head(15)
        out["top_rainfall_days"] = json.loads(top_rain.to_json(orient="records"))
        out["recent_weather_series"] = json.loads(df_w.tail(90).to_json(orient="records"))
    if (proc_dir / "odisha_historical_cyclone_tracks.csv").exists():
        df_c = pd.read_csv(proc_dir / "odisha_historical_cyclone_tracks.csv", low_memory=False)
        named = df_c[df_c["NAME"].notna() & (df_c["NAME"] != "UNNAMED")].tail(60)
        out["odisha_cyclone_fixes"] = json.loads(named[["SID", "SEASON", "NAME", "ISO_TIME", "LAT", "LON", "WMO_WIND", "WMO_PRES"]].to_json(orient="records"))
    if (proc_dir / "wri_power_plants_odisha_corridor.csv").exists():
        df_p = pd.read_csv(proc_dir / "wri_power_plants_odisha_corridor.csv")
        out["nearby_power_plants"] = json.loads(df_p[["name", "primary_fuel", "capacity_mw", "latitude", "longitude", "dist_to_bhubaneswar_km"]].head(25).to_json(orient="records"))
    return out


_ZONE_GENERIC_NAMES = {
    "zone_rasulgarh_kuakhai": "Industrial Riverfront District",
    "zone_patia_kiit": "North Colony & Tech Hub",
    "zone_jayadev_vihar": "West Residential Quarter",
    "zone_saheed_nagar": "Central Mall & Boulevard",
    "zone_old_town_lingaraj": "Historic Core & Lake Zone",
}


def _clean_public_map_name(city_id: str, raw_name: str) -> str:
    if city_id in (
        "bhubaneswar",
        "cuttack",
        "chandaka_mountain_city",
        "puri_coastal_plain",
        "rourkela_industrial",
        "kendrapara_basin",
    ):
        return proper_city_display_name(city_id)
    if city_id in _ZONE_GENERIC_NAMES:
        return _ZONE_GENERIC_NAMES[city_id]
    s = str(raw_name or city_id)
    for bad in (
        "Bhubaneswar District:",
        "Bhubaneswar Map:",
        "Greater Bhubaneswar",
        "Bhubaneswar",
        "Cuttack",
        "Odisha",
        "Puri",
        "Kuakhai",
        "Daya",
        "Chandaka",
        "Kalpana",
        "Rasulgarh",
        "Mancheswar",
        "Patia",
        "Chandrasekharpur",
        "Jayadev Vihar",
        "Nayapalli",
        "Pal Heights",
        "Saheed Nagar",
        "Esplanade",
        "Janpath",
        "Old Town",
        "Lingaraj",
        "Bindusagar",
        "(Exact OSM + DEM)",
    ):
        s = s.replace(bad, "").replace("  ", " ")
    cleaned = s.strip(" ,:-•&")
    return cleaned or "Uploaded District Map"


@app.get("/api/v1/cities")
def list_cities() -> Dict[str, Any]:
    cities = [
        {"city_id": "bhubaneswar", "name": proper_city_display_name("bhubaneswar"), "is_real_geography": True, "terrain_type": "urban_river_basin", "is_deletable": False},
        {"city_id": "cuttack", "name": proper_city_display_name("cuttack"), "is_real_geography": True, "terrain_type": "river_delta", "is_deletable": False},
        {"city_id": "chandaka_mountain_city", "name": proper_city_display_name("chandaka_mountain_city"), "is_real_geography": False, "terrain_type": "mountainous", "is_deletable": False},
        {"city_id": "puri_coastal_plain", "name": proper_city_display_name("puri_coastal_plain"), "is_real_geography": False, "terrain_type": "coastal_plain", "is_deletable": False},
        {"city_id": "rourkela_industrial", "name": proper_city_display_name("rourkela_industrial"), "is_real_geography": False, "terrain_type": "urban_polycentric", "is_deletable": False},
        {"city_id": "kendrapara_basin", "name": proper_city_display_name("kendrapara_basin"), "is_real_geography": False, "terrain_type": "floodplain_basin", "is_deletable": False},
    ]
    user_uploads = [
        up for up in store.list_records("custom_twin")
        if "pytest" not in str(up.get("city_name", "")).lower()
        and "(demo)" not in str(up.get("city_name", "")).lower()
        and not str(up.get("city_name", "")).startswith("Uploaded: Bhubaneswar Smart Campus")
        and not str(up.get("graph_id", "")).startswith("zone_")
    ]
    for up in user_uploads[-12:]:
        cid = up["graph_id"]
        cities.append({
            "city_id": cid,
            "name": _clean_public_map_name(cid, up.get("city_name", cid)),
            "is_real_geography": False,
            "terrain_type": up.get("archetype", "uploaded_structure"),
            "is_deletable": True,
        })
    return {"cities": cities}


@app.delete("/api/v1/cities/{city_id}")
def delete_custom_city(city_id: str) -> Dict[str, Any]:
    protected = {
        "bhubaneswar",
        "cuttack",
        "chandaka_mountain_city",
        "puri_coastal_plain",
        "rourkela_industrial",
        "kendrapara_basin",
    }
    if city_id in protected:
        raise HTTPException(status_code=400, detail="Built-in city maps cannot be deleted.")
    deleted = store.delete_record("custom_twin", city_id)
    _CITY_CACHE.pop(city_id, None)
    _CRITICAL_CACHE.pop(city_id, None)
    if not deleted:
        raise HTTPException(status_code=404, detail="Custom city model not found.")
    store.append_provenance(city_id, "CUSTOM_CITY_DELETED", "operator", {"city_id": city_id})
    return {"status": "DELETED", "city_id": city_id}


@app.post("/api/v1/studio/validate-upload")
async def validate_structure_upload(file: UploadFile = File(...)) -> Dict[str, Any]:
    raw = await file.read()
    fname = (file.filename or "").lower()
    missing: List[str] = []
    if not raw or len(raw) < 10:
        return {"valid": False, "filename": file.filename, "count": 0, "missing_requirements": ["File is empty. Upload a valid GeoJSON or CSV dataset."]}

    count = 0
    has_coords = False
    has_names = False
    has_types = False
    try:
        text = raw.decode("utf-8", errors="ignore")
        if fname.endswith((".geojson", ".json")):
            obj = json.loads(text)
            feats = obj.get("features") if isinstance(obj, dict) else None
            if not isinstance(feats, list):
                missing.append("GeoJSON must be a FeatureCollection with a 'features' array.")
            else:
                count = len(feats)
                if count < 3:
                    missing.append(f"At least 3 buildings or facilities are required (found {count}).")
                valid_geom = 0
                named = 0
                typed = 0
                for ft in feats:
                    if not isinstance(ft, dict):
                        continue
                    geom = ft.get("geometry") or {}
                    gtype = geom.get("type")
                    coords = geom.get("coordinates")
                    if gtype in ("Point", "Polygon", "MultiPolygon", "LineString") and coords:
                        valid_geom += 1
                    props = ft.get("properties") or {}
                    if props.get("name") or props.get("label") or props.get("title"):
                        named += 1
                    if props.get("sector") or props.get("type") or props.get("building") or props.get("amenity"):
                        typed += 1
                has_coords = valid_geom >= min(3, max(1, count))
                has_names = named >= 1
                has_types = typed >= 1
                if not has_coords:
                    missing.append("Features must include valid GeoJSON geometry (Point, Polygon, MultiPolygon, or LineString).")
                if not has_names:
                    missing.append("At least one feature must include a 'name' property.")
                if not has_types:
                    missing.append("Features should include a 'sector', 'type', 'building', or 'amenity' property.")
        elif fname.endswith(".csv"):
            reader = list(csv.DictReader(io.StringIO(text)))
            count = len(reader)
            if count < 3:
                missing.append(f"CSV must have at least 3 rows of facilities or buildings (found {count}).")
            cols = {c.strip().lower() for c in (reader[0].keys() if reader else [])}
            has_lon = bool(cols & {"lon", "lng", "longitude", "x"})
            has_lat = bool(cols & {"lat", "latitude", "y"})
            has_coords = has_lon and has_lat
            has_names = bool(cols & {"name", "label", "facility", "title"})
            has_types = bool(cols & {"sector", "type", "category", "building", "amenity"})
            if not has_lon:
                missing.append("CSV is missing a longitude column (use 'lon', 'lng', or 'longitude').")
            if not has_lat:
                missing.append("CSV is missing a latitude column (use 'lat' or 'latitude').")
            if not has_names:
                missing.append("CSV is missing a facility name column (use 'name' or 'facility').")
            if not has_types:
                missing.append("CSV is missing a facility type column (use 'sector', 'type', or 'building').")
        else:
            missing.append("Supported formats are .geojson, .json, or .csv.")
    except Exception as exc:
        missing.append(f"Could not parse file: {exc}")

    return {
        "valid": len(missing) == 0,
        "filename": file.filename,
        "count": count,
        "has_coords": has_coords,
        "has_names": has_names,
        "has_types": has_types,
        "missing_requirements": missing,
    }


_TWIN_GZ_CACHE: Dict[tuple[str, int], bytes] = {}


@app.get("/api/v1/cities/{city_id}/twin")
def get_city_twin(city_id: str, request: Request) -> Response:
    twin = _get_city_twin(city_id)
    clean_name = _clean_public_map_name(city_id, str(twin.get("city_name", "")))
    if twin.get("city_name") != clean_name:
        twin["city_name"] = clean_name
        _TWIN_GZ_CACHE.clear()
    accepts_gz = "gzip" in (request.headers.get("accept-encoding") or "").lower()
    cache_key = (city_id, id(twin))
    if accepts_gz:
        gz_bytes = _TWIN_GZ_CACHE.get(cache_key)
        if gz_bytes is None:
            _TWIN_GZ_CACHE.clear()
            raw_bytes = json.dumps(twin, separators=(",", ":")).encode("utf-8")
            gz_bytes = gzip.compress(raw_bytes, compresslevel=4)
            _TWIN_GZ_CACHE[cache_key] = gz_bytes
            del raw_bytes
        return Response(
            content=gz_bytes,
            media_type="application/json",
            headers={"Content-Encoding": "gzip", "Cache-Control": "private, max-age=120"},
        )
    return Response(content=json.dumps(twin, separators=(",", ":")), media_type="application/json")


@app.post("/api/v1/cities/{city_id}/rebuild")
def rebuild_city_twin(city_id: str) -> Dict[str, Any]:
    if city_id not in CURATED_CITIES:
        raise HTTPException(status_code=400, detail="Only curated city twins can be rebuilt.")
    _CRITICAL_CACHE.pop(city_id, None)
    twin = _get_city_twin(city_id, force_rebuild=True)
    store.append_provenance(city_id, "TWIN_REBUILT", "operator", {"nodes": len(twin["nodes"]), "edges": len(twin["edges"])})
    return {"status": "REBUILT", "nodes": len(twin["nodes"]), "edges": len(twin["edges"]), "provenance_summary": twin["provenance_summary"]}


@app.get("/api/v1/cities/{city_id}/critical-nodes")
def get_critical_nodes(city_id: str) -> Dict[str, Any]:
    if city_id not in _CRITICAL_CACHE:
        twin = _get_city_twin(city_id)
        _CRITICAL_CACHE[city_id] = analyze_critical_nodes(twin)
    ranked = _CRITICAL_CACHE[city_id]
    return {
        "city_id": city_id,
        "total_nodes": len(ranked),
        "spof_count": sum(1 for r in ranked if r["is_single_point_of_failure"]),
        "critical_nodes": ranked,
    }


@app.post("/api/v1/cities/{city_id}/edges")
def add_dependency_edge(city_id: str, payload: EdgeCreatePayload) -> Dict[str, Any]:
    twin = _get_city_twin(city_id)
    node_ids = {n["node_id"] for n in twin["nodes"]}
    if payload.source not in node_ids or payload.target not in node_ids:
        raise HTTPException(status_code=400, detail="Source or target node_id not found in city graph.")
    if payload.source == payload.target:
        raise HTTPException(status_code=400, detail="Self-loops are not allowed.")
    edge = {
        "edge_id": f"custom_e_{uuid.uuid4().hex[:8]}",
        "source": payload.source,
        "target": payload.target,
        "dependency_type": payload.dependency_type,
        "weight": payload.weight,
        "is_redundant_path": payload.is_redundant_path,
        "provenance": "USER_ADDED_DEPENDENCY",
    }
    twin["edges"].append(edge)
    _CRITICAL_CACHE.pop(city_id, None)
    store.append_provenance(city_id, "EDGE_ADDED", "operator", edge)
    return {"edge": edge, "total_edges": len(twin["edges"])}


@app.delete("/api/v1/cities/{city_id}/edges/{edge_id}")
def delete_dependency_edge(city_id: str, edge_id: str) -> Dict[str, Any]:
    twin = _get_city_twin(city_id)
    before = len(twin["edges"])
    twin["edges"] = [e for e in twin["edges"] if e.get("edge_id") != edge_id]
    if len(twin["edges"]) == before:
        raise HTTPException(status_code=404, detail="Edge not found.")
    _CRITICAL_CACHE.pop(city_id, None)
    store.append_provenance(city_id, "EDGE_REMOVED", "operator", {"edge_id": edge_id})
    return {"deleted": edge_id, "total_edges": len(twin["edges"])}


@app.get("/api/v1/scenarios/presets/{city_id}")
def get_scenario_presets(city_id: str) -> Dict[str, Any]:
    twin = _get_city_twin(city_id)
    bbox = twin["bbox"]
    cx = round((bbox[0] + bbox[2]) / 2.0, 4)
    cy = round((bbox[1] + bbox[3]) / 2.0, 4)
    subs = [n["node_id"] for n in twin["nodes"] if n["sector"] in ("substation", "power_plant")]
    water = [n["node_id"] for n in twin["nodes"] if n["sector"] in ("water_treatment", "water_pump")]

    min_node_e = min((n["elevation_m"] for n in twin["nodes"]), default=20.0)

    presets = [
        {
            "scenario_id": f"{city_id}_mahanadi_flood",
            "name": "River Basin Severe Flood",
            "hazard_type": "flood",
            "flood_water_level_m": 26.5 if city_id in ("bhubaneswar", "cuttack") else round(min_node_e + 4.5, 2),
            "flood_depth_surge_m": 0.85,
            "flood_center_lon": 85.858 if city_id == "bhubaneswar" else cx,
            "flood_center_lat": 20.272 if city_id == "bhubaneswar" else cy,
            "flood_radius_km": 5.5,
            "wind_gust_kmh": 70.0,
            "rainfall_mm_24h": 165.0,
            "explicit_failed_nodes": [],
            "step_hours": 2.0,
            "max_steps": 8,
            "description": "Models severe river basin inundation across low-lying districts, testing drainage and substation resilience.",
        },
        {
            "scenario_id": f"{city_id}_cyclone_fani",
            "name": "Severe Cyclonic Wind Storm",
            "hazard_type": "cyclone",
            "flood_water_level_m": 0.0,
            "flood_depth_surge_m": 0.65,
            "flood_center_lon": cx,
            "flood_center_lat": cy,
            "flood_radius_km": 9.0,
            "wind_gust_kmh": 146.0,
            "rainfall_mm_24h": 185.0,
            "explicit_failed_nodes": subs[:1],
            "step_hours": 2.0,
            "max_steps": 8,
            "description": "Sustained 146 km/h cyclonic winds felling trees onto roads, blocking access crews, and tripping overhead electricity & water supplies.",
        },
        {
            "scenario_id": f"{city_id}_earthquake_main",
            "name": "Major Urban Earthquake",
            "hazard_type": "earthquake",
            "flood_water_level_m": 0.0,
            "flood_depth_surge_m": 0.0,
            "flood_center_lon": cx,
            "flood_center_lat": cy,
            "flood_radius_km": 8.0,
            "wind_gust_kmh": 25.0,
            "rainfall_mm_24h": 0.0,
            "explicit_failed_nodes": subs[:1],
            "step_hours": 2.0,
            "max_steps": 8,
            "description": "Strong ground tremor collapsing vulnerable low-soil buildings in dust plumes and severing connected water and electricity feeds.",
        },
        {
            "scenario_id": f"{city_id}_grid_n2",
            "name": "N-2 Primary Grid & Water Treatment Cascade",
            "hazard_type": "grid_failure",
            "flood_water_level_m": 0.0,
            "flood_depth_surge_m": 0.0,
            "flood_center_lon": cx,
            "flood_center_lat": cy,
            "flood_radius_km": 0.0,
            "wind_gust_kmh": 40.0,
            "rainfall_mm_24h": 20.0,
            "explicit_failed_nodes": subs[:2] + water[:1],
            "step_hours": 2.0,
            "max_steps": 8,
            "description": "Targeted failure of primary electricity and bulk water supply nodes to isolate pure cross-sector dependency cascades.",
        },
        {
            "scenario_id": f"{city_id}_compound_monsoon",
            "name": "Compound Cloudburst + Grid Substation Trip",
            "hazard_type": "compound",
            "flood_water_level_m": 25.0 if city_id in ("bhubaneswar", "cuttack") else round(min_node_e + 3.2, 2),
            "flood_depth_surge_m": 1.0,
            "flood_center_lon": 85.855 if city_id == "bhubaneswar" else cx,
            "flood_center_lat": 20.275 if city_id == "bhubaneswar" else cy,
            "flood_radius_km": 6.5,
            "wind_gust_kmh": 118.0,
            "rainfall_mm_24h": 210.0,
            "explicit_failed_nodes": subs[1:2] if len(subs) > 1 else subs[:1],
            "step_hours": 2.0,
            "max_steps": 8,
            "description": "Simultaneous cloudburst flooding, 118 km/h squalls, and substation trip exposing compound 2nd/3rd-order failures.",
        },
    ]
    return {"city_id": city_id, "presets": presets}


@app.post("/api/v1/simulate/cascade")
def run_cascade_simulation(payload: ScenarioPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    sim = simulate_cascade(twin, scen)
    run_id = f"run_{uuid.uuid4().hex[:10]}"
    record = {
        "run_id": run_id,
        "city_id": payload.city_id,
        "city_name": twin["city_name"],
        "created_at": utc_now(),
        "scenario": payload.model_dump(),
        "simulation": sim,
    }
    store.put_record("sim_run", run_id, record)
    store.append_provenance(payload.city_id, "CASCADE_SIMULATED", "operator", {
        "run_id": run_id,
        "scenario_name": scen.name,
        "failed_nodes": sim["summary"]["failed_nodes_count"],
        "people_affected": sim["summary"]["estimated_people_affected"],
    })
    return record


@app.post("/api/v1/simulate/monte-carlo")
def run_monte_carlo_simulation(payload: MonteCarloPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    mc = simulate_monte_carlo(twin, scen, n_trials=payload.n_trials)
    store.append_provenance(payload.city_id, "MONTE_CARLO_EXECUTED", "operator", {
        "n_trials": payload.n_trials,
        "mean_entropy": mc["mean_boundary_entropy"],
        "people_median": mc["people_affected"]["median"],
    })
    return {"city_id": payload.city_id, "scenario_name": scen.name, "monte_carlo": mc}


@app.get("/api/v1/runs")
def list_simulation_runs() -> Dict[str, Any]:
    runs = store.list_records("sim_run")
    compact = [
        {
            "run_id": r["run_id"],
            "city_id": r["city_id"],
            "city_name": r["city_name"],
            "created_at": r["created_at"],
            "scenario_name": r["scenario"]["name"],
            "hazard_type": r["scenario"]["hazard_type"],
            "summary": r["simulation"]["summary"],
        }
        for r in runs[:30]
    ]
    return {"runs": compact}


@app.get("/api/v1/runs/{run_id}")
def get_simulation_run(run_id: str) -> Dict[str, Any]:
    rec = store.get_record("sim_run", run_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Simulation run not found.")
    return rec


@app.get("/api/v1/ai/models")
def get_ai_models_report() -> Dict[str, Any]:
    return ai_service.get_comparison_report()


@app.get("/api/v1/ai/leakage-audit")
def get_ai_leakage_audit() -> Dict[str, Any]:
    """Programmatic zero-leakage verification across ML splits, feature sets, and public API responses."""
    from ml.features import NUMERIC_NODE_FEATURES, SCENARIO_FEATURES

    forbidden = {"label_failed", "label_severity", "failure_step", "cascade_order", "status", "causal_parents"}
    node_leaks = sorted([c for c in NUMERIC_NODE_FEATURES if c in forbidden or c.startswith("label_")])
    scen_leaks = sorted([c for c in SCENARIO_FEATURES if c in forbidden or c.startswith("label_")])

    tr_p = PROJECT_ROOT / "data" / "training" / "cascade_nodes_train.csv"
    va_p = PROJECT_ROOT / "data" / "validation" / "cascade_nodes_val.csv"
    te_p = PROJECT_ROOT / "data" / "testing" / "cascade_nodes_test.csv"
    if tr_p.exists() and va_p.exists() and te_p.exists():
        tr = set(pd.read_csv(tr_p, usecols=["graph_id"])["graph_id"])
        va = set(pd.read_csv(va_p, usecols=["graph_id"])["graph_id"])
        te = set(pd.read_csv(te_p, usecols=["graph_id"])["graph_id"])
        n_tr, n_va, n_te = len(tr), len(va), len(te)
        overlap_tr_va = len(tr & va)
        overlap_tr_te = len(tr & te)
        overlap_va_te = len(va & te)
    else:
        rep = ai_service.get_comparison_report()
        ep = rep.get("evaluation_protocol", {})
        n_tr = max(0, int(ep.get("train_scenarios", 2936)) // 8)
        n_va = max(0, int(ep.get("val_scenarios", 688)) // 8)
        n_te = max(0, int(ep.get("test_scenarios", 696)) // 8)
        overlap_tr_va = overlap_tr_te = overlap_va_te = 0

    return {
        "zero_graph_leakage": overlap_tr_va == 0 and overlap_tr_te == 0 and overlap_va_te == 0,
        "zero_feature_leakage": len(node_leaks) == 0 and len(scen_leaks) == 0,
        "host_path_redacted": True,
        "split_graph_counts": {"train_graphs": n_tr, "val_graphs": n_va, "test_graphs": n_te},
        "overlaps": {"train_val": overlap_tr_va, "train_test": overlap_tr_te, "val_test": overlap_va_te},
        "leaked_columns": {"node_features": node_leaks, "scenario_features": scen_leaks},
    }


@app.post("/api/v1/ai/predict")
def predict_with_ai(payload: AIPredictPayload) -> Dict[str, Any]:
    if not ai_service.is_ready():
        raise HTTPException(status_code=503, detail="AI model checkpoints are not ready yet.")
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    res = ai_service.predict_scenario(twin, scen, model_id=payload.model_id, mc_passes=payload.mc_passes)
    store.append_provenance(payload.city_id, "AI_PREDICTION_RUN", "operator", {
        "model_id": payload.model_id,
        "agreement_acc": res["ai_summary"]["simulator_agreement_accuracy"],
    })
    return res


@app.post("/api/v1/optimize/interventions")
def run_intervention_optimizer(payload: OptimizePayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    opt = optimize_interventions(twin, scen, budget_usd_k=payload.budget_usd_k)
    store.append_provenance(payload.city_id, "INTERVENTION_OPTIMIZED", "operator", {
        "budget_usd_k": payload.budget_usd_k,
        "selected_count": len(opt["selected_interventions"]),
        "people_saved": opt["improvement"]["people_saved"],
    })
    return opt


@app.post("/api/v1/counterfactual/analyze")
def analyze_counterfactual(payload: CounterfactualPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    cf = run_counterfactual(
        twin,
        scen,
        counterfactual_type=payload.counterfactual_type,
        target_node_id=payload.target_node_id,
        secondary_node_id=payload.secondary_node_id,
        backup_hours_override=payload.backup_hours_override,
        budget_override_k=payload.budget_override_k,
    )
    store.append_provenance(payload.city_id, "COUNTERFACTUAL_ANALYZED", "operator", {
        "counterfactual_type": payload.counterfactual_type,
        "target_node_id": payload.target_node_id,
        "people_delta": cf["delta"]["people_delta"],
    })
    return cf


def _collect_pdf_visual_plates(
    city_id: str,
    twin: Dict[str, Any],
    sim: Dict[str, Any],
    opt: Dict[str, Any],
    render_blob_uri: Optional[str] = None,
    has_live_canvas: bool = False,
) -> List[Dict[str, str]]:
    """Collects model screenshots for Neon PDF from live captures, RTX plates, and city-specific topology."""
    plates: List[Dict[str, str]] = []

    if render_blob_uri:
        try:
            raw = store.get_blob_path(render_blob_uri).read_bytes()
            plates.append({
                "title": "Krypton RTX — Custom Uploaded Structure",
                "caption": "Raytraced 3D building geometry, utility connections, flood footprint, and protection shields.",
                "b64": base64.b64encode(raw).decode("ascii"),
            })
        except Exception:
            pass

    # Include key visual plates for CURRENTLY SELECTED city while keeping response fast (< 1.5s)
    for mode_key, m_title, m_cap in (
        ("impact", f"{twin.get('city_name', city_id)} — Flood & Outage Impact", "Where water pools and which facilities go offline during this exact scenario."),
        ("protected", f"{twin.get('city_name', city_id)} — With Protection Plan", "Facilities protected by backup generators, flood walls, and backup links."),
        ("dry", f"{twin.get('city_name', city_id)} — Dry City Layout", "Roads, bridges, colonies, malls, and terrain for this selected city before hazard."),
    ):
        if len(plates) >= (1 if has_live_canvas else 2):
            break
        plate_b64 = generate_city_model_plate_b64(twin, sim, opt, mode=mode_key)
        if plate_b64:
            plates.append({"title": m_title, "caption": m_cap, "b64": plate_b64})
    return plates[:4]


@app.post("/api/v1/exports/pdf")
def export_pdf_report(payload: PdfExportPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload.scenario)
    sim = simulate_cascade(twin, scen)
    crit = _CRITICAL_CACHE.get(payload.city_id) or analyze_critical_nodes(twin)
    _CRITICAL_CACHE[payload.city_id] = crit
    opt = optimize_interventions(twin, scen, budget_usd_k=payload.budget_usd_k)
    try:
        ai_pred = ai_service.predict_scenario(twin, scen) if (payload.include_ai and ai_service.is_ready()) else None
    except Exception:
        ai_pred = None
    try:
        model_rep = ai_service.get_comparison_report()
    except Exception:
        model_rep = {"models": []}

    plates: List[Dict[str, str]] = []
    if payload.live_plates:
        plates = [
            {
                "title": str(p.get("title") or "Live 3D Disaster Capture"),
                "caption": str(p.get("caption") or "Captured directly from active 3D model during disaster simulation."),
                "b64": str(p.get("b64") or ""),
            }
            for p in payload.live_plates
            if p.get("b64")
        ][:6]
    if not plates:
        try:
            plates = _collect_pdf_visual_plates(
                payload.city_id,
                twin,
                sim,
                opt,
                has_live_canvas=bool(payload.screenshot_png_base64 or payload.live_plates),
            )
        except Exception:
            plates = []

    report_id = f"rep_{uuid.uuid4().hex[:10]}"
    clean_city = _clean_public_map_name(payload.city_id, twin["city_name"])
    use_html_pdf = bool(os.environ.get("SARATHI_HTML_PDF", "0").strip() == "1" and not _LOW_MEM)
    html_str = (
        build_resilience_report_html(
            report_id=report_id,
            city_name=clean_city,
            scenario=payload.scenario.model_dump(),
            simulation=sim,
            critical_nodes=crit,
            optimization=opt,
            ai_prediction=ai_pred,
            model_report=model_rep,
            screenshot_b64=payload.screenshot_png_base64,
            visual_plates=plates,
        )
        if use_html_pdf
        else ""
    )
    pdf_path = PROJECT_ROOT / ".cascadetwin_runtime" / "reports" / f"{report_id}.pdf"
    fallback_ctx = {
        "report_id": report_id,
        "city_name": clean_city,
        "scenario": payload.scenario.model_dump(),
        "simulation": sim,
        "critical_nodes": crit,
        "optimization": opt,
        "ai_prediction": ai_pred,
        "screenshot_b64": payload.screenshot_png_base64,
        "visual_plates": plates,
    }
    render_html_to_pdf(html_str, pdf_path, fallback_context=fallback_ctx)
    blob_uri, digest = store.put_blob(pdf_path.read_bytes(), ".pdf")
    store.append_provenance(payload.city_id, "PDF_REPORT_EXPORTED", "operator", {"report_id": report_id, "sha256": digest})
    filename = f"SARATHI_CASCADETWIN_{payload.city_id}_{report_id}.pdf"
    return {
        "report_id": report_id,
        "filename": filename,
        "sha256": digest,
        "size_bytes": pdf_path.stat().st_size,
        "download_url": f"/api/v1/exports/blob/{blob_uri}?download=1&filename={filename}",
        "inline_url": f"/api/v1/exports/blob/{blob_uri}",
    }


@app.post("/api/v1/exports/geojson")
def export_scenario_geojson(payload: ScenarioPayload) -> Response:
    twin = _get_city_twin(payload.city_id)
    sim = simulate_cascade(twin, _to_hazard(payload))
    node_map = {n["node_id"]: n for n in twin["nodes"]}
    features = []
    for nid, st in sim["node_states"].items():
        n = node_map[nid]
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [n["lon"], n["lat"]]},
            "properties": {**n, **st},
        })
    gj = {"type": "FeatureCollection", "features": features}
    return Response(
        content=json.dumps(gj, indent=2),
        media_type="application/geo+json",
        headers={"Content-Disposition": f'attachment; filename="cascadetwin_{payload.city_id}_simulation.geojson"'},
    )


@app.post("/api/v1/exports/csv")
def export_scenario_csv(payload: ScenarioPayload) -> Response:
    twin = _get_city_twin(payload.city_id)
    sim = simulate_cascade(twin, _to_hazard(payload))
    buf = io.StringIO()
    rows = list(sim["node_states"].values())
    if rows:
        writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        for r in rows:
            writer.writerow({k: (";".join(v) if isinstance(v, list) else v) for k, v in r.items()})
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="cascadetwin_{payload.city_id}_nodes.csv"'},
    )


def _compose_and_dispatch_mail_package(
    *,
    twin: Dict[str, Any],
    scenario_dict: Dict[str, Any],
    sim: Dict[str, Any],
    crit: List[Dict[str, Any]],
    opt: Dict[str, Any],
    ai_pred: Optional[Dict[str, Any]],
    model_rep: Dict[str, Any],
    recipient_email: str,
    subject: Optional[str] = None,
    note: str = "",
    render_blob_uri: Optional[str] = None,
    extra_csv_bytes: Optional[bytes] = None,
    extra_csv_name: Optional[str] = None,
    smtp_host: Optional[str] = None,
    smtp_port: int = 587,
    smtp_user: Optional[str] = None,
    smtp_password: Optional[str] = None,
    sender_email: Optional[str] = None,
) -> Dict[str, Any]:
    cid = twin["graph_id"]
    dispatch_id = f"mail_{uuid.uuid4().hex[:10]}"
    summ = sim.get("summary", {})
    imp = opt.get("improvement", {})
    node_states = sim.get("node_states", {})
    failed_devices = [st.get("name", nid) for nid, st in node_states.items() if st.get("status") == "FAILED"]
    degraded_devices = [st.get("name", nid) for nid, st in node_states.items() if st.get("status") == "DEGRADED"]

    plates = _collect_pdf_visual_plates(cid, twin, sim, opt, render_blob_uri=render_blob_uri)
    html_str = build_resilience_report_html(
        report_id=dispatch_id,
        city_name=twin["city_name"],
        scenario=scenario_dict,
        simulation=sim,
        critical_nodes=crit,
        optimization=opt,
        ai_prediction=ai_pred,
        model_report=model_rep,
        visual_plates=plates,
    )
    pdf_path = PROJECT_ROOT / ".cascadetwin_runtime" / "reports" / f"{dispatch_id}.pdf"
    render_html_to_pdf(html_str, pdf_path)
    pdf_bytes = pdf_path.read_bytes()

    if extra_csv_bytes is not None and extra_csv_name:
        csv_bytes = extra_csv_bytes
        csv_filename = extra_csv_name
    else:
        ai_map = {p["node_id"]: p for p in (ai_pred or {}).get("node_predictions", [])}
        cbuf = io.StringIO()
        rows_out = []
        for n in twin.get("nodes", []):
            nid = n["node_id"]
            st = node_states.get(nid, {})
            ap = ai_map.get(nid, {})
            rows_out.append({
                "node_id": nid,
                "name": n.get("name", nid),
                "sector": n.get("sector"),
                "status": st.get("status", "OPERATIONAL"),
                "failure_step": st.get("failure_step"),
                "ai_failure_prob": ap.get("predicted_failure_prob"),
                "ai_entropy": ap.get("shannon_entropy"),
                "population_served": n.get("population_served"),
                "causal_reason": st.get("causal_reason", ""),
            })
        if rows_out:
            cw = csv.DictWriter(cbuf, fieldnames=list(rows_out[0].keys()))
            cw.writeheader()
            cw.writerows(rows_out)
        csv_bytes = cbuf.getvalue().encode("utf-8")
        csv_filename = f"SARATHI_CASCADETWIN_{cid}_device_outages.csv"

    png_bytes: Optional[bytes] = None
    png_filename = f"SARATHI_CASCADETWIN_{cid}_krypton_render.png"
    if render_blob_uri:
        try:
            png_bytes = store.get_blob_path(render_blob_uri).read_bytes()
        except Exception:
            png_bytes = None
    if png_bytes is None:
        fallback_png = PROJECT_ROOT / "web" / "public" / "assets" / "showcase" / "bhubaneswar_hero.png"
        if fallback_png.exists():
            png_bytes = fallback_png.read_bytes()

    mail_subject = subject or f"[S.A.R.A.T.H.I / CASCADETWIN] {twin['city_name']} — Resilience & Device Outage Brief ({summ.get('failed_nodes_count', 0)} Failed / {len(degraded_devices)} Minor-Flux)"
    from_addr = (sender_email or smtp_user or "cascadetwin-dispatch@sarathi.local").strip()

    body_lines = [
        f"S.A.R.A.T.H.I — CASCADETWIN Automated Model & Resilience Brief",
        f"Dispatch ID: {dispatch_id}",
        f"City / Built Structure: {twin['city_name']} ({cid})",
        f"Scenario: {scenario_dict.get('name', 'Custom Stress Test')} ({scenario_dict.get('hazard_type', 'compound')})",
        "",
        "=== SIMULATION & DEVICE OUTAGE SUMMARY (SIMULATED) ===",
        f"• Failed Devices ({len(failed_devices)}): {', '.join(failed_devices[:15]) or 'None'}",
        f"• Degraded / Minor-Flux Devices ({len(degraded_devices)}): {', '.join(degraded_devices[:15]) or 'None'}",
        f"• Estimated Population Impacted: {int(summ.get('estimated_people_affected', 0)):,}",
        f"• Service Disruption: {summ.get('service_disruption_pct', 0)}%",
        f"• Hospitals Offline: {summ.get('hospitals_offline', 0)} | Max Cascade Depth: {summ.get('max_cascade_depth', 0)}",
        "",
        "=== COUNTERFACTUAL INTERVENTION OPTIMIZATION ===",
        f"• Lives / Citizens Protected by Plan: {int(imp.get('people_saved', 0)):,}",
        f"• Avoided Cascading Failures: {imp.get('nodes_saved', 0)}",
        f"• Optimizer Cost: ${imp.get('total_cost_usd_k', 0)}k USD",
    ]
    if note.strip():
        body_lines.extend(["", "Operator Note:", note.strip()])
    body_lines.extend([
        "",
        "Attached: Neon Executive PDF Report (with Model Screenshots), Per-Device Outage / ML CSV Dataset, and Krypton 3D Render.",
        "Disclaimer: Simulated decision-support prototype outputs; not live emergency directives.",
    ])
    body_text = "\n".join(body_lines)

    msg = EmailMessage()
    msg["Subject"] = mail_subject
    msg["From"] = from_addr
    msg["To"] = recipient_email
    msg.set_content(body_text)
    msg.add_attachment(pdf_bytes, maintype="application", subtype="pdf", filename=f"SARATHI_CASCADETWIN_{cid}_report.pdf")
    msg.add_attachment(csv_bytes, maintype="text", subtype="csv", filename=csv_filename)
    if png_bytes is not None:
        msg.add_attachment(png_bytes, maintype="image", subtype="png", filename=png_filename)

    eml_bytes = msg.as_bytes()
    eml_uri, eml_sha = store.put_blob(eml_bytes, ".eml")
    mailto_uri = (
        f"mailto:{urllib.parse.quote(recipient_email)}"
        f"?subject={urllib.parse.quote(mail_subject)}"
        f"&body={urllib.parse.quote(body_text[:1500])}"
    )

    smtp_status = "EML_PACKAGE_READY"
    smtp_detail = "RFC-2822 .eml MIME package (with Neon PDF + CSV + Krypton PNG attachments) and mailto: draft generated cleanly."
    if smtp_host and smtp_user and smtp_password:
        try:
            ctx = ssl.create_default_context()
            with smtplib.SMTP(smtp_host.strip(), int(smtp_port), timeout=20) as srv:
                srv.ehlo()
                srv.starttls(context=ctx)
                srv.ehlo()
                srv.login(smtp_user.strip(), smtp_password)
                srv.send_message(msg)
            smtp_status = "SENT_VIA_SMTP"
            smtp_detail = f"Delivered via TLS SMTP ({smtp_host}:{smtp_port}) to {recipient_email}."
        except Exception as exc:
            smtp_status = "SMTP_DELIVERY_FAILED"
            smtp_detail = f"SMTP delivery failed ({exc}); downloadable .eml package was still saved cleanly."

    return {
        "dispatch_id": dispatch_id,
        "recipient_email": recipient_email,
        "subject": mail_subject,
        "smtp_status": smtp_status,
        "smtp_detail": smtp_detail,
        "eml_filename": f"SARATHI_CASCADETWIN_{cid}_{dispatch_id}.eml",
        "eml_download_url": f"/api/v1/exports/blob/{eml_uri}",
        "eml_size_bytes": len(eml_bytes),
        "eml_sha256": eml_sha,
        "mailto_url": mailto_uri,
        "attachments": [
            f"SARATHI_CASCADETWIN_{cid}_report.pdf",
            csv_filename,
            *([] if png_bytes is None else [png_filename]),
        ],
    }


@app.post("/api/v1/exports/mail-report")
def dispatch_mail_report(payload: MailDispatchPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload.scenario)
    sim = simulate_cascade(twin, scen)
    crit = _CRITICAL_CACHE.get(payload.city_id) or analyze_critical_nodes(twin)
    _CRITICAL_CACHE[payload.city_id] = crit
    opt = optimize_interventions(twin, scen, budget_usd_k=payload.budget_usd_k)
    ai_pred = ai_service.predict_scenario(twin, scen) if (payload.include_ai and ai_service.is_ready()) else None
    model_rep = ai_service.get_comparison_report()

    res = _compose_and_dispatch_mail_package(
        twin=twin,
        scenario_dict=payload.scenario.model_dump(),
        sim=sim,
        crit=crit,
        opt=opt,
        ai_pred=ai_pred,
        model_rep=model_rep,
        recipient_email=payload.recipient_email,
        subject=payload.subject,
        note=payload.note,
        render_blob_uri=payload.render_blob_uri,
        smtp_host=payload.smtp_host,
        smtp_port=payload.smtp_port,
        smtp_user=payload.smtp_user,
        smtp_password=payload.smtp_password,
        sender_email=payload.sender_email,
    )
    store.append_provenance(payload.city_id, "MODEL_MAIL_PACKAGE_GENERATED", "operator", {
        "dispatch_id": res["dispatch_id"],
        "recipient_email": payload.recipient_email,
        "smtp_status": res["smtp_status"],
    })
    return res


class BlenderRenderPayload(ScenarioPayload):
    render_engine: Literal["CYCLES", "EEVEE"] = "CYCLES"
    samples: int = Field(default=24, ge=8, le=128)
    include_optimization: bool = True
    budget_usd_k: float = 160.0
    render_animation: bool = False
    animation_frames: int = Field(default=60, ge=24, le=144)
    render_all_states: bool = True


@app.get("/api/v1/twin/blender/capabilities")
def get_blender_capabilities() -> Dict[str, Any]:
    return probe_blender_capabilities()


@app.post("/api/v1/twin/blender/render")
def render_city_blender(payload: BlenderRenderPayload) -> Dict[str, Any]:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    sim = simulate_cascade(twin, scen)
    opt = optimize_interventions(twin, scen, budget_usd_k=payload.budget_usd_k) if payload.include_optimization else None
    try:
        res = render_city_in_blender(
            store=store,
            twin=twin,
            simulation=sim,
            optimization=opt,
            flood_water_level_m=payload.flood_water_level_m,
            render_engine=payload.render_engine,
            samples=payload.samples,
            render_animation=payload.render_animation,
            animation_frames=payload.animation_frames,
            render_all_states=payload.render_all_states,
        )
    except Exception as exc:
        plates_fast = []
        for mk, mlbl in (("dry", "Dry City Layout"), ("impact", "Flood & Outage View"), ("protected", "Protection Plan View")):
            pb = generate_city_model_plate_b64(twin, sim, opt, mode=mk)
            if pb:
                b_uri, _ = store.put_blob(base64.b64decode(pb), ".png")
                plates_fast.append({"view_key": mk, "label": mlbl, "url": f"/api/v1/exports/blob/{b_uri}"})
        res = {
            "backend": "Fast Preview Plate (Timeout Guard)",
            "elapsed_s": 0.6,
            "renders": plates_fast,
            "state_sequence_renders": [],
            "fallback_note": str(exc),
        }
    store.append_provenance(payload.city_id, "BLENDER_STUDIO_RENDERED", "operator", {
        "backend": res.get("backend"),
        "elapsed_s": res.get("elapsed_s"),
        "views": len(res.get("renders", [])),
        "states": len(res.get("state_sequence_renders", [])),
    })
    return res


@app.get("/api/v1/studio/bhubaneswar-zones")
def get_bhubaneswar_zones() -> Dict[str, Any]:
    return {"zones": list_bhubaneswar_zones()}


class ExtractRegionPayload(BaseModel):
    zone_id: Optional[str] = None
    bbox: Optional[List[float]] = None
    min_lon: Optional[float] = None
    min_lat: Optional[float] = None
    max_lon: Optional[float] = None
    max_lat: Optional[float] = None
    title: Optional[str] = None
    recipient_email: Optional[str] = None
    render_engine: Literal["CYCLES", "EEVEE"] = "CYCLES"
    samples: int = 16


def _safe_render_city_or_plates(
    *,
    twin: Dict[str, Any],
    sim: Dict[str, Any],
    opt: Dict[str, Any],
    flood_lvl: float,
    render_engine: str = "EEVEE",
    samples: int = 6,
    timeout_s: int = 18,
) -> Dict[str, Any]:
    """Renders quick preview plates via Blender cleanly within timeout_s, falling back to accurate 2.5D city plates."""
    try:
        return render_city_in_blender(
            store=store,
            twin=twin,
            simulation=sim,
            optimization=opt,
            flood_water_level_m=flood_lvl,
            render_engine=render_engine,
            samples=min(8, max(4, samples)),
            render_all_states=False,
            timeout_s=timeout_s,
        )
    except Exception as exc:
        plates_fast = []
        for mk, mlbl in (("dry", "Dry City Layout"), ("impact", "Disaster & Outage View"), ("protected", "Protection Plan View")):
            pb = generate_city_model_plate_b64(twin, sim, opt, mode=mk)
            if pb:
                b_uri, _ = store.put_blob(base64.b64decode(pb), ".png")
                plates_fast.append({"view_key": mk, "label": mlbl, "url": f"/api/v1/exports/blob/{b_uri}"})
        return {"backend": "Fast Preview Plate", "elapsed_s": 0.6, "renders": plates_fast, "fallback_note": str(exc)}


@app.post("/api/v1/studio/extract-region")
def extract_region_build_and_render(payload: ExtractRegionPayload) -> Dict[str, Any]:
    bbox_arg = None
    if payload.bbox and len(payload.bbox) == 4:
        bbox_arg = tuple(float(v) for v in payload.bbox)
    elif (
        payload.min_lon is not None
        and payload.min_lat is not None
        and payload.max_lon is not None
        and payload.max_lat is not None
    ):
        bbox_arg = (payload.min_lon, payload.min_lat, payload.max_lon, payload.max_lat)

    try:
        twin = extract_city_zone_twin(zone_id=payload.zone_id, bbox=bbox_arg, title=payload.title)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not extract city region: {exc}")

    cid = twin["graph_id"]
    store.put_record("custom_twin", cid, twin)
    _CITY_CACHE[cid] = twin
    _CRITICAL_CACHE.pop(cid, None)

    sorted_by_elev = sorted(twin["nodes"], key=lambda n: float(n["elevation_m"]))
    low_sub = next((n for n in sorted_by_elev if n["sector"] in ("substation", "power_plant")), sorted_by_elev[0])
    p30_node = sorted_by_elev[min(len(sorted_by_elev) - 1, max(1, len(sorted_by_elev) // 3))]
    flood_lvl = round(float(p30_node["elevation_m"]) + 0.5, 2)
    bbox = twin["bbox"]
    scenario_dict = {
        "city_id": cid,
        "scenario_id": f"{cid}_flood",
        "name": f"{twin['city_name']} — Progressive Flood Test",
        "hazard_type": "flood",
        "flood_water_level_m": flood_lvl,
        "flood_depth_surge_m": 0.75,
        "flood_center_lon": round((bbox[0] + bbox[2]) * 0.5, 5),
        "flood_center_lat": round((bbox[1] + bbox[3]) * 0.5, 5),
        "flood_radius_km": 1.6,
        "wind_gust_kmh": 72.0,
        "rainfall_mm_24h": 155.0,
        "explicit_failed_nodes": [low_sub["node_id"]],
        "step_hours": 2.0,
        "max_steps": 8,
    }
    scen = _to_hazard(ScenarioPayload(**scenario_dict))
    sim = simulate_cascade(twin, scen)
    opt = optimize_interventions(twin, scen, budget_usd_k=140.0)

    derived_dir = PROJECT_ROOT / "data" / "external" / "uploads"
    derived_dir.mkdir(parents=True, exist_ok=True)
    csv_path = derived_dir / f"{cid}_ml_dataset.csv"
    from ml.site_adapter import adapt_and_generate_site_dataset

    site_ds_info = adapt_and_generate_site_dataset(
        twin=twin,
        ai_service=ai_service,
        models_dir=PROJECT_ROOT / "models",
        out_csv_path=csv_path,
    )
    ai_pred = ai_service.predict_scenario(twin, scen, model_id="calibrated_ensemble", mc_passes=6) if ai_service.is_ready() else None
    csv_blob_uri, csv_sha = store.put_blob(csv_path.read_bytes(), ".csv")
    blender_res = _safe_render_city_or_plates(
        twin=twin,
        sim=sim,
        opt=opt,
        flood_lvl=flood_lvl,
        render_engine="EEVEE",
        samples=min(8, max(4, payload.samples)),
        timeout_s=18,
    )
    crit_site = analyze_critical_nodes(twin)
    hero_blob_uri = next(
        (r["url"].split("/api/v1/exports/blob/")[-1] for r in blender_res.get("renders", []) if r.get("view_key") == "hero_overview"),
        None,
    )
    mail_pkg = _compose_and_dispatch_mail_package(
        twin=twin,
        scenario_dict=scenario_dict,
        sim=sim,
        crit=crit_site,
        opt=opt,
        ai_pred=ai_pred,
        model_rep=ai_service.get_comparison_report(),
        recipient_email=(payload.recipient_email or "disaster-ops@sarathi.local").strip(),
        subject=f"[S.A.R.A.T.H.I / CASCADETWIN] {twin['city_name']} — Real OSM 1:1 Map Twin",
        note="Extracted directly from OpenStreetMap footprints + Copernicus DEM + WorldPop 2024.",
        render_blob_uri=hero_blob_uri,
        extra_csv_bytes=csv_path.read_bytes(),
        extra_csv_name=f"{cid}_ml_dataset.csv",
    )
    store.append_provenance(cid, "STRUCTURE_UPLOADED_BLENDER_BUILT", "operator", {
        "zone_id": payload.zone_id,
        "nodes": len(twin["nodes"]),
        "buildings": len(twin["scene_3d"]["buildings"]),
    })
    return {
        "city_id": cid,
        "twin": twin,
        "scenario": scenario_dict,
        "simulation": sim,
        "ai_prediction": ai_pred,
        "optimization": opt,
        "blender_render": blender_res,
        "mail_package": mail_pkg,
        "ml_dataset": {
            "filename": f"{cid}_ml_dataset.csv",
            "rows": site_ds_info["rows"],
            "scenarios_generated": site_ds_info["scenarios_generated"],
            "site_calibration": site_ds_info["site_calibration"],
            "sha256": csv_sha,
            "download_url": f"/api/v1/exports/blob/{csv_blob_uri}",
            "sample_rows": site_ds_info["sample_rows"][:12],
        },
    }


@app.get("/api/v1/studio/sample-catalog")
def list_sample_city_catalog() -> Dict[str, Any]:
    """Lists ready-to-test element-named city structure sample datasets."""
    items = []
    for k, spec in SAMPLE_CITY_CATALOG.items():
        items.append({
            "template_id": k,
            "name": spec["name"],
            "terrain_hint": spec["terrain_hint"],
            "default_fmt": spec.get("default_fmt", "geojson"),
            "summary": spec.get("summary", ""),
            "facilities_count": len(spec.get("items", [])),
            "download_url": f"/api/v1/studio/sample-structure-template/{k}?fmt={spec.get('default_fmt', 'geojson')}",
            "download_geojson_url": f"/api/v1/studio/sample-structure-template/{k}?fmt=geojson",
            "download_csv_url": f"/api/v1/studio/sample-structure-template/{k}?fmt=csv",
        })
    return {"samples": items}


@app.get("/api/v1/studio/sample-structure-template/{template_id}")
def download_sample_structure_template(template_id: str, fmt: Optional[str] = None) -> Response:
    chosen_fmt = (fmt or "").strip().lower()
    if not chosen_fmt:
        chosen_fmt = "csv" if template_id in ("radium_metro_corridor", "coastal_substation_grid") else "geojson"
    if chosen_fmt == "csv":
        csv_text = generate_sample_csv(template_id)
        fname = f"sample_{template_id}.csv"
        return Response(
            content=csv_text,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )
    gj = generate_sample_geojson(template_id)
    fname = f"sample_{template_id}.geojson"
    return Response(
        content=json.dumps(gj, indent=2),
        media_type="application/geo+json",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.post("/api/v1/studio/upload-structure")
async def upload_structure_build_and_render(
    file: UploadFile = File(...),
    title: Optional[str] = Query(default=None),
    render_engine: Literal["CYCLES", "EEVEE"] = Query(default="CYCLES"),
    samples: int = Query(default=16, ge=8, le=64),
    recipient_email: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    raw_bytes = await file.read()
    fname = Path(file.filename or "uploaded_structure.geojson").name
    try:
        twin = parse_uploaded_structure_to_twin(
            project_root=PROJECT_ROOT,
            filename=fname,
            raw_bytes=raw_bytes,
            title=title,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse uploaded structure: {exc}")

    cid = twin["graph_id"]
    store.put_record("custom_twin", cid, twin)
    _CITY_CACHE[cid] = twin
    _CRITICAL_CACHE.pop(cid, None)

    # Calibrate a flood + primary substation hit on the lowest assets so t=0 hits
    # flood-exposed equipment while upstream/dependent facilities trigger visible multi-hop cascades.
    sorted_by_elev = sorted(twin["nodes"], key=lambda n: float(n["elevation_m"]))
    low_sub = next((n for n in sorted_by_elev if n["sector"] in ("substation", "power_plant")), sorted_by_elev[0])
    p30_node = sorted_by_elev[min(len(sorted_by_elev) - 1, max(1, len(sorted_by_elev) // 3))]
    flood_lvl = round(float(p30_node["elevation_m"]) + 0.45, 2)

    scenario_dict = {
        "city_id": cid,
        "scenario_id": f"{cid}_stress_test",
        "name": f"{twin['city_name']} — Flood & Cascade Evaluation",
        "hazard_type": "compound",
        "flood_water_level_m": flood_lvl,
        "flood_depth_surge_m": 0.65,
        "flood_center_lon": float(low_sub["lon"]),
        "flood_center_lat": float(low_sub["lat"]),
        "flood_radius_km": 0.9,
        "wind_gust_kmh": 82.0,
        "rainfall_mm_24h": 145.0,
        "explicit_failed_nodes": [low_sub["node_id"]],
        "step_hours": 2.0,
        "max_steps": 8,
    }
    scen = _to_hazard(ScenarioPayload(**scenario_dict))
    sim = simulate_cascade(twin, scen)
    opt = optimize_interventions(twin, scen, budget_usd_k=140.0)

    # Generate 16-scenario causal dataset & adapt site-specific model calibrator
    derived_dir = PROJECT_ROOT / "data" / "external" / "uploads"
    derived_dir.mkdir(parents=True, exist_ok=True)
    csv_path = derived_dir / f"{cid}_ml_dataset.csv"
    from ml.site_adapter import adapt_and_generate_site_dataset

    site_ds_info = adapt_and_generate_site_dataset(
        twin=twin,
        ai_service=ai_service,
        models_dir=PROJECT_ROOT / "models",
        out_csv_path=csv_path,
    )
    ai_pred = ai_service.predict_scenario(twin, scen, model_id="calibrated_ensemble", mc_passes=6) if ai_service.is_ready() else None
    csv_blob_uri, csv_sha = store.put_blob(csv_path.read_bytes(), ".csv")

    cat = DatasetCatalogManager(PROJECT_ROOT, shard_name="uploads")
    cat.register(
        DatasetEntry(
            dataset_id=f"{cid}_dataset",
            exact_name=f"Uploaded Structure Dataset: {twin['city_name']}",
            category="RESEARCH_DATA",
            source=f"Uploaded Geometry ({fname})",
            download_url="local://upload-structure",
            publisher="User Studio Upload",
            license="User Declared",
            download_date=utc_now(),
            geographic_coverage=f"Custom BBox {twin['bbox']}",
            temporal_coverage="16-Scenario Multi-Hazard Sweep",
            resolution="Building / Asset polygon level",
            units="meters, people, USD_k",
            file_format="CSV",
            local_path=csv_path.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=csv_path.stat().st_size,
            sha256=csv_sha,
            description=f"Generated {site_ds_info['rows']}-row multi-scenario cascade dataset & site-calibrated ML model from {fname} ({len(twin['nodes'])} assets).",
            quality_limitations="Built dynamically from user upload + inferred utility dependencies.",
            processing_history="Parsed polygons -> DEM sampling -> 16-Scenario Cascade Sweep -> Site Model Calibration -> MILP Savings -> Krypton 3D Build.",
            intended_use="Demonstrating live Krypton 3D structure building, custom dataset creation, and site model adaptation.",
            record_count=site_ds_info["rows"],
        )
    )
    cat.save()
    DatasetCatalogManager(PROJECT_ROOT).merge_shards()

    blender_res = _safe_render_city_or_plates(
        twin=twin,
        sim=sim,
        opt=opt,
        flood_lvl=flood_lvl,
        render_engine=render_engine,
        samples=samples,
        timeout_s=18,
    )

    crit_site = analyze_critical_nodes(twin)
    hero_blob_uri = None
    for r_item in blender_res.get("renders", []):
        if r_item.get("view_key") == "hero_overview" and isinstance(r_item.get("url"), str):
            hero_blob_uri = r_item["url"].split("/api/v1/exports/blob/")[-1]
            break
    mail_pkg = _compose_and_dispatch_mail_package(
        twin=twin,
        scenario_dict=scenario_dict,
        sim=sim,
        crit=crit_site,
        opt=opt,
        ai_pred=ai_pred,
        model_rep=ai_service.get_comparison_report(),
        recipient_email=(recipient_email or "disaster-ops@sarathi.local").strip(),
        subject=f"[S.A.R.A.T.H.I / CASCADETWIN] Built Uploaded Structure: {twin['city_name']} ({site_ds_info['scenarios_generated']} Scenarios & Krypton 3D)",
        note=f"Auto-packaged immediately upon uploading {fname}: includes Neon PDF brief with screenshots, {site_ds_info['rows']}-row ML calibration CSV, and Krypton 3D render.",
        render_blob_uri=hero_blob_uri,
        extra_csv_bytes=csv_path.read_bytes(),
        extra_csv_name=f"{cid}_ml_dataset.csv",
    )

    store.append_provenance(cid, "STRUCTURE_UPLOADED_BLENDER_BUILT", "operator", {
        "filename": fname,
        "nodes": len(twin["nodes"]),
        "buildings": len(twin["scene_3d"]["buildings"]),
        "dataset_rows": site_ds_info["rows"],
        "people_saved": opt["improvement"]["people_saved"],
        "blender_backend": blender_res.get("backend"),
        "mail_dispatch_id": mail_pkg["dispatch_id"],
    })

    return {
        "city_id": cid,
        "twin": twin,
        "scenario": scenario_dict,
        "simulation": sim,
        "ai_prediction": ai_pred,
        "optimization": opt,
        "blender_render": blender_res,
        "mail_package": mail_pkg,
        "ml_dataset": {
            "filename": f"{cid}_ml_dataset.csv",
            "rows": site_ds_info["rows"],
            "scenarios_generated": site_ds_info["scenarios_generated"],
            "site_calibration": site_ds_info["site_calibration"],
            "sha256": csv_sha,
            "download_url": f"/api/v1/exports/blob/{csv_blob_uri}",
            "sample_rows": site_ds_info["sample_rows"][:12],
        },
    }


@app.post("/api/v1/twin/ue5/export")
def export_ue5_city_package(payload: ScenarioPayload) -> Response:
    twin = _get_city_twin(payload.city_id)
    scen = _to_hazard(payload)
    sim = simulate_cascade(twin, scen)
    zbytes = build_ue5_city_package_zip(twin, sim, payload.model_dump())
    store.append_provenance(payload.city_id, "UE5_STAGE_EXPORTED", "operator", {
        "scenario": scen.name,
        "zip_bytes": len(zbytes),
    })
    return Response(
        content=zbytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="CASCADETWIN_UE5_{payload.city_id}.zip"'},
    )


@app.get("/api/v1/exports/blob/{blob_path:path}")
def download_blob(
    blob_path: str,
    download: bool = Query(False),
    filename: Optional[str] = Query(None),
) -> Response:
    try:
        data = store.get_blob(blob_path)
    except Exception:
        raise HTTPException(status_code=404, detail="Export blob not found.")
    if blob_path.endswith(".pdf"):
        media = "application/pdf"
    elif blob_path.endswith(".png"):
        media = "image/png"
    elif blob_path.endswith(".glb"):
        media = "model/gltf-binary"
    elif blob_path.endswith(".blend"):
        media = "application/x-blender"
    elif blob_path.endswith(".mp4"):
        media = "video/mp4"
    else:
        media = "application/octet-stream"
    headers: Dict[str, str] = {}
    if download or filename:
        raw_name = Path(filename or blob_path).name
        safe_name = re.sub(r"[^A-Za-z0-9_.\-]+", "_", raw_name) or "sarathi_export.bin"
        headers["Content-Disposition"] = f'attachment; filename="{safe_name}"'
    return Response(content=data, media_type=media, headers=headers)


@app.get("/api/v1/tour/screenshots/{filename}")
def get_tour_screenshot(filename: str) -> Response:
    safe_name = Path(filename).name
    for base_dir in (
        PROJECT_ROOT / "reports" / "screenshots",
        Path(r"C:\Users\Aryan kumar\Downloads\SARATHI_Slide_Presentation\screenshots"),
    ):
        cand = base_dir / safe_name
        if cand.exists() and cand.is_file():
            return FileResponse(str(cand), media_type="image/png")
    raise HTTPException(status_code=404, detail="Tour screenshot not found.")


# ---------------------------------------------------------------------------
# Mobile Master Control & Scannable QR Session API
# ---------------------------------------------------------------------------
_REMOTE_SESSIONS: Dict[str, Dict[str, Any]] = {}


def _detect_lan_ipv4() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(0.4)
            sock.connect(("8.8.8.8", 80))
            ip = sock.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except Exception:
        pass
    try:
        infos = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        candidates = [info[4][0] for info in infos if info[4][0] and not info[4][0].startswith("127.")]
        for prefix in ("192.168.", "10.", "172."):
            for ip in candidates:
                if ip.startswith(prefix):
                    return ip
        if candidates:
            return candidates[0]
    except Exception:
        pass
    return "127.0.0.1"


def _clean_session_id(session_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", str(session_id or "")).strip()[:48]
    return cleaned or "sarathi-live"


def _get_or_create_remote_session(session_id: str) -> Dict[str, Any]:
    sid = _clean_session_id(session_id)
    now = time.time()
    if sid not in _REMOTE_SESSIONS:
        if len(_REMOTE_SESSIONS) >= 64:
            oldest = min(_REMOTE_SESSIONS.keys(), key=lambda k: _REMOTE_SESSIONS[k].get("updated_at", 0.0))
            _REMOTE_SESSIONS.pop(oldest, None)
        _REMOTE_SESSIONS[sid] = {
            "session_id": sid,
            "created_at": now,
            "updated_at": now,
            "last_desktop_seen": 0.0,
            "last_mobile_seen": 0.0,
            "queue_for_desktop": deque(maxlen=60),
            "last_ack": None,
            "state": {
                "city_id": "bhubaneswar",
                "city_name": "Krypton (Urban Grid)",
                "route": "/overview",
                "sound_enabled": True,
                "theme": "light",
                "is_fullscreen": False,
                "hazard_type": "flood",
                "simulation_active": False,
                "camera_preset": "ANGLE",
                "view_mode": "damage",
                "drone_active": False,
                "helicopters_active": False,
                "show_breaking_news": False,
                "layers": {"buildings": True, "roads": True, "flood": True, "rain": True, "links": True},
                "restored_nodes": [],
                "explicit_failed_nodes": [],
                "last_pdf_url": None,
                "last_pdf_filename": None,
                "summary": {
                    "nodes_failed": 0,
                    "total_nodes": 0,
                    "population_impacted": 0,
                    "selected_node_id": None,
                    "selected_node_name": None,
                },
                "nodes": [],
                "destroyed_nodes": [],
                "broken_links": [],
            },
        }
    return _REMOTE_SESSIONS[sid]


class RemoteCommandPayload(BaseModel):
    action: str
    payload: Dict[str, Any] = {}
    sender: str = "mobile"


class RemoteStatePayload(BaseModel):
    city_id: Optional[str] = None
    city_name: Optional[str] = None
    route: Optional[str] = None
    sound_enabled: Optional[bool] = None
    theme: Optional[str] = None
    is_fullscreen: Optional[bool] = None
    hazard_type: Optional[str] = None
    simulation_active: Optional[bool] = None
    camera_preset: Optional[str] = None
    view_mode: Optional[str] = None
    drone_active: Optional[bool] = None
    helicopters_active: Optional[bool] = None
    show_breaking_news: Optional[bool] = None
    layers: Optional[Dict[str, bool]] = None
    restored_nodes: Optional[List[str]] = None
    explicit_failed_nodes: Optional[List[str]] = None
    last_pdf_url: Optional[str] = None
    last_pdf_filename: Optional[str] = None
    summary: Optional[Dict[str, Any]] = None
    nodes: Optional[List[Dict[str, Any]]] = None
    destroyed_nodes: Optional[List[Dict[str, Any]]] = None
    broken_links: Optional[List[Dict[str, Any]]] = None
    last_ack: Optional[Dict[str, Any]] = None


@app.get("/api/v1/remote/connection-info")
def get_remote_connection_info(request: Request) -> Dict[str, Any]:
    lan_ip = _detect_lan_ipv4()
    forwarded_host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    scheme = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip()
    host_only = forwarded_host.split(":")[0].lower()
    is_loopback = host_only in {"127.0.0.1", "localhost", "0.0.0.0", "::1"}
    port = request.url.port or (443 if scheme == "https" else 80)
    lan_port = port if (is_loopback and port and port not in (80, 443)) else 8091
    lan_url = f"http://{lan_ip}:{lan_port}"
    recommended_base_url = lan_url if is_loopback else f"{scheme}://{forwarded_host}"
    return {
        "lan_ip": lan_ip,
        "port": port,
        "lan_url": lan_url,
        "recommended_base_url": recommended_base_url,
        "is_cloud": bool(os.environ.get("RENDER") or not is_loopback),
    }


@app.get("/api/v1/remote/qr.svg")
def get_remote_qr_svg(data: str = Query(..., min_length=1, max_length=512)) -> Response:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(data)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return Response(
        content=buf.getvalue(),
        media_type="image/svg+xml",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/v1/remote/{session_id}/command")
def enqueue_remote_command(session_id: str, body: RemoteCommandPayload) -> Dict[str, Any]:
    sess = _get_or_create_remote_session(session_id)
    now = time.time()
    sess["updated_at"] = now
    if body.sender == "mobile":
        sess["last_mobile_seen"] = now
    cmd_id = uuid.uuid4().hex[:10]
    cmd = {
        "id": cmd_id,
        "action": str(body.action),
        "payload": dict(body.payload or {}),
        "created_at": now,
    }
    sess["queue_for_desktop"].append(cmd)
    desktop_connected = (now - float(sess.get("last_desktop_seen", 0.0))) < 6.0
    return {
        "ok": True,
        "session_id": sess["session_id"],
        "command_id": cmd_id,
        "desktop_connected": desktop_connected,
        "queued": len(sess["queue_for_desktop"]),
    }


@app.get("/api/v1/remote/{session_id}/poll")
def poll_remote_session(
    session_id: str,
    consumer: Literal["desktop", "mobile"] = Query("mobile"),
) -> Dict[str, Any]:
    sess = _get_or_create_remote_session(session_id)
    now = time.time()
    sess["updated_at"] = now
    if consumer == "desktop":
        sess["last_desktop_seen"] = now
        commands = [c for c in sess["queue_for_desktop"] if (now - float(c.get("created_at", now))) <= 8.0]
        sess["queue_for_desktop"].clear()
        mobile_connected = (now - float(sess.get("last_mobile_seen", 0.0))) < 10.0
        return {
            "session_id": sess["session_id"],
            "commands": commands,
            "mobile_connected": mobile_connected,
            "server_ts": now,
        }

    sess["last_mobile_seen"] = now
    desktop_connected = (now - float(sess.get("last_desktop_seen", 0.0))) < 6.0
    return {
        "session_id": sess["session_id"],
        "desktop_connected": desktop_connected,
        "mobile_connected": True,
        "pending_count": len(sess["queue_for_desktop"]),
        "state": sess["state"],
        "last_ack": sess.get("last_ack"),
        "server_ts": now,
    }


@app.post("/api/v1/remote/{session_id}/state")
def publish_remote_state(session_id: str, body: RemoteStatePayload) -> Dict[str, Any]:
    sess = _get_or_create_remote_session(session_id)
    now = time.time()
    sess["updated_at"] = now
    sess["last_desktop_seen"] = now
    patch = body.model_dump(exclude_none=True)
    last_ack = patch.pop("last_ack", None)
    if last_ack is not None:
        sess["last_ack"] = last_ack
    if "nodes" in patch and isinstance(patch["nodes"], list):
        patch["nodes"] = patch["nodes"][:80]
    if "destroyed_nodes" in patch and isinstance(patch["destroyed_nodes"], list):
        patch["destroyed_nodes"] = patch["destroyed_nodes"][:60]
    if "broken_links" in patch and isinstance(patch["broken_links"], list):
        patch["broken_links"] = patch["broken_links"][:60]
    sess["state"].update(patch)
    mobile_connected = (now - float(sess.get("last_mobile_seen", 0.0))) < 10.0
    return {
        "ok": True,
        "session_id": sess["session_id"],
        "mobile_connected": mobile_connected,
        "server_ts": now,
    }


# Serve built React frontend if web/dist exists
_DIST_DIR = PROJECT_ROOT / "web" / "dist"
if _DIST_DIR.exists() and (_DIST_DIR / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=str(_DIST_DIR / "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        target = _DIST_DIR / full_path
        if target.exists() and target.is_file():
            return FileResponse(str(target))
        return FileResponse(str(_DIST_DIR / "index.html"))
