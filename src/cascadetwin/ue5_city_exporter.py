"""Unreal Engine 5 (UE5) City Twin Export Packager for S.A.R.A.T.H.I — CASCADETWIN."""

from __future__ import annotations

import csv
import io
import json
import zipfile
from pathlib import Path
from typing import Any, Dict

MODELS_LIB_DIR = Path(__file__).resolve().parents[2] / "web" / "public" / "assets" / "models"


def build_terrain_obj(twin: Dict[str, Any]) -> str:
    """Exports Copernicus DEM grid to Unreal Engine centimeter coordinates (1m = 100cm)."""
    elev_grid = twin.get("scene_3d", {}).get("terrain_elevation_m") or [[20.0]]
    rows = len(elev_grid)
    cols = len(elev_grid[0])
    # 10 km span in cm -> 1,000,000 cm across city
    span_cm = 100000.0
    lines = [
        f"# S.A.R.A.T.H.I CASCADETWIN UE5 Terrain Mesh ({twin.get('city_name')})",
        "# Coordinate frame: Unreal Engine Z-up Centimeters (1/10 regional scale)",
        f"o Terrain_{twin.get('city_slug', 'city')}",
    ]
    for r in range(rows):
        y = ((1.0 - r / max(1, rows - 1)) - 0.5) * span_cm
        for c in range(cols):
            x = ((c / max(1, cols - 1)) - 0.5) * span_cm
            z = float(elev_grid[r][c]) * 100.0
            lines.append(f"v {x:.2f} {y:.2f} {z:.2f}")
    for r in range(rows - 1):
        for c in range(cols - 1):
            a = r * cols + c + 1
            b = a + 1
            d = (r + 1) * cols + c + 1
            e = d + 1
            lines.append(f"f {a} {b} {e} {d}")
    return "\n".join(lines) + "\n"


def build_ue5_city_package_zip(
    twin: Dict[str, Any],
    simulation: Dict[str, Any],
    scenario: Dict[str, Any],
) -> bytes:
    """Creates a UE5-ready zip package with terrain OBJ, sculpted GLBs, DataTables, and stage manifest."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        city_id = twin.get("city_slug", "city")
        zf.writestr(f"Terrain/{city_id}_copernicus_dem_cm.obj", build_terrain_obj(twin))

        if MODELS_LIB_DIR.exists():
            for glb in MODELS_LIB_DIR.glob("*.glb"):
                zf.write(glb, arcname=f"Assets_GLB/{glb.name}")

        # Nodes DataTable CSV (UE5 DataTable importable)
        nodes_csv = io.StringIO()
        node_states = simulation.get("node_states", {})
        writer = csv.DictWriter(
            nodes_csv,
            fieldnames=["Name", "DisplayName", "Sector", "Lon", "Lat", "ElevationM", "Status", "FailureStep", "PopulationServed", "Provenance"],
        )
        writer.writeheader()
        for n in twin.get("nodes", []):
            st = node_states.get(n["node_id"], {})
            writer.writerow({
                "Name": n["node_id"],
                "DisplayName": n["name"],
                "Sector": n["sector"],
                "Lon": n["lon"],
                "Lat": n["lat"],
                "ElevationM": n["elevation_m"],
                "Status": st.get("status", "OPERATIONAL"),
                "FailureStep": st.get("failure_step") if st.get("failure_step") is not None else -1,
                "PopulationServed": n["population_served"],
                "Provenance": n["provenance"],
            })
        zf.writestr(f"DataTables/{city_id}_assets_telemetry.csv", nodes_csv.getvalue())

        # Edges DataTable CSV
        edges_csv = io.StringIO()
        ew = csv.DictWriter(edges_csv, fieldnames=["Name", "Source", "Target", "DependencyType", "Weight", "IsRedundant"])
        ew.writeheader()
        for e in twin.get("edges", []):
            ew.writerow({
                "Name": e["edge_id"],
                "Source": e["source"],
                "Target": e["target"],
                "DependencyType": e["dependency_type"],
                "Weight": e["weight"],
                "IsRedundant": e["is_redundant_path"],
            })
        zf.writestr(f"DataTables/{city_id}_dependency_edges.csv", edges_csv.getvalue())

        manifest = {
            "platform": "S.A.R.A.T.H.I — CASCADETWIN UE5 Stage Package",
            "coordinate_frame": "UE5_CENTIMETERS_Z_UP",
            "city_id": city_id,
            "city_name": twin.get("city_name"),
            "bbox": twin.get("bbox"),
            "scenario": scenario,
            "simulation_summary": simulation.get("summary"),
            "assets_count": len(twin.get("nodes", [])),
            "buildings_count": len(twin.get("scene_3d", {}).get("buildings", [])),
            "disclaimer": "Simulated resilience telemetry + public open GIS terrain/OSM data.",
        }
        zf.writestr("ue5_stage_manifest.json", json.dumps(manifest, indent=2))
        zf.writestr(
            "README_UE5_IMPORT.md",
            (
                f"# Unreal Engine 5 Import Guide — {twin.get('city_name')}\n\n"
                "1. Drag `Terrain/` `.obj` and `Assets_GLB/*.glb` directly into your Unreal Engine 5 Content Browser (Interchange / glTF Importer enabled).\n"
                "2. Import `DataTables/*_assets_telemetry.csv` and `*_dependency_edges.csv` as UE5 DataTables.\n"
                "3. Use `ue5_stage_manifest.json` bounding box coordinates to align with Cesium for Unreal or place Niagara water ribbons for the active flood elevation.\n"
            ),
        )
    return buf.getvalue()
