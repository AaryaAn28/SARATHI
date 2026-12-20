"""Custom Uploaded Structure -> Twin Graph, ML Feature Dataset & Blender Build Pipeline."""

from __future__ import annotations

import csv
import io
import json
import math
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from cascadetwin.runtime import utc_now


def haversine_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp * 0.5) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl * 0.5) ** 2
    return r * 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _infer_sector(props: Dict[str, Any]) -> str:
    txt = " ".join(
        str(props.get(k, "")).lower()
        for k in ("sector", "amenity", "building", "power", "man_made", "name", "type", "kind")
    )
    if "hospital" in txt or "clinic" in txt or "med" in txt:
        return "hospital"
    if "substation" in txt or "transformer" in txt:
        return "substation"
    if "power" in txt or "plant" in txt or "solar" in txt or "gen" in txt:
        return "power_plant"
    if "water_treat" in txt or "clarifier" in txt or "wtp" in txt:
        return "water_treatment"
    if "pump" in txt or "tank" in txt or "reservoir" in txt:
        return "water_pump"
    if "drain" in txt or "sluice" in txt or "sewer" in txt or "wastewater" in txt:
        return "wastewater_drainage"
    if "telecom" in txt or "tower" in txt or "mast" in txt or "cell" in txt:
        return "telecom_tower"
    if "fire" in txt or "rescue" in txt:
        return "fire_station"
    if "bridge" in txt:
        return "bridge"
    if "fuel" in txt or "depot" in txt or "petrol" in txt:
        return "fuel_logistics"
    return "road_hub"


def _sample_copernicus_grid(project_root: Path, bbox: Tuple[float, float, float, float], grid_size: int = 36) -> Tuple[List[List[float]], str]:
    dem_path = project_root / "data" / "raw" / "elevation" / "copernicus_dem_glo30_bhubaneswar_raw.tif"
    min_lon, min_lat, max_lon, max_lat = bbox
    if dem_path.exists():
        try:
            import rasterio
            with rasterio.open(dem_path) as src:
                b = src.bounds
                if b.left <= min_lon <= b.right and b.bottom <= min_lat <= b.top:
                    lons = np.linspace(min_lon, max_lon, grid_size)
                    lats = np.linspace(max_lat, min_lat, grid_size)
                    pts = [(float(x), float(y)) for y in lats for x in lons]
                    vals = [float(v[0]) for v in src.sample(pts)]
                    arr = np.array(vals, dtype=np.float32).reshape((grid_size, grid_size))
                    arr = np.where((arr < -20) | (arr > 5000) | np.isnan(arr), 24.0, arr)
                    return [[round(float(x), 2) for x in row] for row in arr], "Copernicus DEM GLO-30 (Real Local Sample)"
        except Exception:
            pass
    # Smooth alluvial basin elevation fallback matching uploaded structures
    grid = []
    for r in range(grid_size):
        row = []
        y = r / max(1, grid_size - 1)
        for c in range(grid_size):
            x = c / max(1, grid_size - 1)
            elev = 21.0 + 16.0 * (1.0 - x) + 4.5 * math.sin(y * math.pi) + 1.8 * math.cos(x * 3.0)
            row.append(round(elev, 2))
        grid.append(row)
    return grid, "Uploaded Site Terrain Datum (Synthetic Slope Fallback)"


def parse_uploaded_structure_to_twin(
    *,
    project_root: Path,
    filename: str,
    raw_bytes: bytes,
    title: Optional[str] = None,
) -> Dict[str, Any]:
    """Converts uploaded GeoJSON or CSV structures into a full Digital Twin + 3D buildings + dependency graph."""
    ext = Path(filename).suffix.lower()
    buildings_3d: List[Dict[str, Any]] = []
    roads_3d: List[Dict[str, Any]] = []
    waterways_3d: List[Dict[str, Any]] = []
    nodes: List[Dict[str, Any]] = []
    all_lons: List[float] = []
    all_lats: List[float] = []

    if ext in (".geojson", ".json"):
        obj = json.loads(raw_bytes.decode("utf-8", errors="ignore"))
        feats = obj.get("features", []) if isinstance(obj, dict) else []
        for idx, ft in enumerate(feats):
            geom = ft.get("geometry") or {}
            props = ft.get("properties") or {}
            gtype = geom.get("type", "")
            coords = geom.get("coordinates") or []
            name = str(props.get("name") or props.get("title") or f"Structure {idx + 1}")
            btype = str(props.get("building") or "commercial")
            height_m = float(props.get("height_m") or props.get("height") or (float(props.get("levels", 3)) * 4.2))
            sector = _infer_sector(props)

            if gtype == "Polygon" and coords:
                ring = [(float(p[0]), float(p[1])) for p in coords[0]]
                if len(ring) >= 3:
                    cx = sum(p[0] for p in ring) / len(ring)
                    cy = sum(p[1] for p in ring) / len(ring)
                    all_lons.extend(p[0] for p in ring)
                    all_lats.extend(p[1] for p in ring)
                    buildings_3d.append({
                        "name": name,
                        "building": btype,
                        "amenity": "hospital" if sector == "hospital" else str(props.get("amenity") or ""),
                        "height_m": height_m,
                        "ground_elev_m": float(props.get("elevation_m", 28.0)),
                        "polygon": [[round(p[0], 6), round(p[1], 6)] for p in ring],
                    })
                    nodes.append({
                        "node_id": f"up_n_{idx}",
                        "name": name,
                        "sector": sector,
                        "lon": round(cx, 6),
                        "lat": round(cy, 6),
                        "elevation_m": float(props.get("elevation_m", 28.0)),
                        "flood_wall_m": float(props.get("flood_wall_m", 0.6)),
                        "flood_tolerance_m": 0.45,
                        "wind_tolerance_kmh": float(props.get("wind_tolerance_kmh", 145.0)),
                        "backup_power_hours": float(props.get("backup_power_hours", 8.0 if sector == "hospital" else 2.0)),
                        "redundancy_level": float(props.get("redundancy_level", 0.45)),
                        "population_served": int(props.get("population_served", 28000 if sector in ("substation", "hospital", "water_treatment") else 12000)),
                        "criticality_weight": 3.8 if sector == "hospital" else 3.2 if sector in ("substation", "water_treatment") else 1.8,
                        "vulnerability_index": 1.15,
                        "provenance": "USER_UPLOADED_STRUCTURE",
                        "osm_id": None,
                    })
            elif gtype == "Point" and len(coords) >= 2:
                lon, lat = float(coords[0]), float(coords[1])
                all_lons.append(lon)
                all_lats.append(lat)
                # Also synthesize a realistic footprint around point assets so buildings/plants render in 3D!
                d = 0.00045
                buildings_3d.append({
                    "name": name,
                    "building": btype,
                    "amenity": "hospital" if sector == "hospital" else str(props.get("amenity") or ""),
                    "height_m": height_m,
                    "ground_elev_m": float(props.get("elevation_m", 28.0)),
                    "polygon": [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d]],
                })
                nodes.append({
                    "node_id": f"up_n_{idx}",
                    "name": name,
                    "sector": sector,
                    "lon": round(lon, 6),
                    "lat": round(lat, 6),
                    "elevation_m": float(props.get("elevation_m", 28.0)),
                    "flood_wall_m": float(props.get("flood_wall_m", 0.6)),
                    "flood_tolerance_m": 0.45,
                    "wind_tolerance_kmh": float(props.get("wind_tolerance_kmh", 145.0)),
                    "backup_power_hours": float(props.get("backup_power_hours", 8.0 if sector == "hospital" else 2.0)),
                    "redundancy_level": float(props.get("redundancy_level", 0.45)),
                    "population_served": int(props.get("population_served", 24000)),
                    "criticality_weight": 3.8 if sector == "hospital" else 2.4,
                    "vulnerability_index": 1.15,
                    "provenance": "USER_UPLOADED_STRUCTURE",
                    "osm_id": None,
                })
            elif gtype == "LineString" and len(coords) >= 2:
                pts = [[round(float(p[0]), 6), round(float(p[1]), 6)] for p in coords]
                all_lons.extend(p[0] for p in pts)
                all_lats.extend(p[1] for p in pts)
                if props.get("waterway") or "river" in name.lower() or "canal" in name.lower():
                    waterways_3d.append({"name": name, "kind": str(props.get("waterway") or "river"), "coords": pts})
                else:
                    roads_3d.append({"name": name, "highway": str(props.get("highway") or "primary"), "railway": "", "bridge": str(props.get("bridge") or ""), "coords": pts})
    elif ext == ".csv":
        df = pd.read_csv(io.BytesIO(raw_bytes))
        for idx, row in df.iterrows():
            lon = float(row.get("lon", row.get("longitude", 85.85)))
            lat = float(row.get("lat", row.get("latitude", 20.28)))
            all_lons.append(lon)
            all_lats.append(lat)
            sec = _infer_sector(row.to_dict())
            name = str(row.get("name", f"Asset {idx + 1}"))
            h_m = float(row.get("height_m", 18.0))
            btype = str(row.get("asset_type") or row.get("building") or ("commercial" if sec in ("substation", "power_plant") else "yes"))
            d = 0.00055 if sec in ("hospital", "power_plant") else 0.00045
            buildings_3d.append({
                "name": name,
                "building": btype,
                "amenity": "hospital" if sec == "hospital" else "",
                "height_m": h_m,
                "ground_elev_m": float(row.get("elevation_m", 28.0)),
                "polygon": [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d]],
            })
            nodes.append({
                "node_id": f"up_csv_{idx}",
                "name": name,
                "sector": sec,
                "lon": round(lon, 6),
                "lat": round(lat, 6),
                "elevation_m": float(row.get("elevation_m", 28.0)),
                "flood_wall_m": float(row.get("flood_wall_m", 0.6)),
                "flood_tolerance_m": 0.45,
                "wind_tolerance_kmh": float(row.get("wind_tolerance_kmh", 145.0)),
                "backup_power_hours": float(row.get("backup_power_hours", 4.0)),
                "redundancy_level": float(row.get("redundancy_level", 0.4)),
                "population_served": int(row.get("population_served", 22000)),
                "criticality_weight": 3.6 if sec == "hospital" else 2.6,
                "vulnerability_index": 1.15,
                "provenance": "USER_UPLOADED_STRUCTURE",
                "osm_id": None,
            })

    if not nodes:
        raise ValueError("Uploaded file contains no valid Polygon/Point structures or lon/lat CSV rows.")

    pad_lon = max(0.020, (max(all_lons) - min(all_lons)) * 0.35)
    pad_lat = max(0.020, (max(all_lats) - min(all_lats)) * 0.35)
    bbox = [
        round(min(all_lons) - pad_lon, 5),
        round(min(all_lats) - pad_lat, 5),
        round(max(all_lons) + pad_lon, 5),
        round(max(all_lats) + pad_lat, 5),
    ]
    grid_size = 72
    elev_grid, terrain_src = _sample_copernicus_grid(project_root, tuple(bbox), grid_size=grid_size)
    pop_grid = [[180.0] * grid_size for _ in range(grid_size)]
    landcover_grid = None

    terrain_context = None
    # Enrich uploaded sites inside Bhubaneswar/Odisha map coverage with exact surrounding Google Maps / OSM context!
    in_bhub = (bbox[2] >= 85.72 and bbox[0] <= 85.93 and bbox[3] >= 20.18 and bbox[1] <= 20.38)
    if in_bhub and (project_root / "data" / "raw" / "osm" / "osm_bhubaneswar_buildings_raw.geojson").exists():
        try:
            from shapely.geometry import Polygon as ShpPoly
            from cascadetwin.city_twin_builder import _extract_city_scene_layers

            dem_p = project_root / "data" / "raw" / "elevation" / "copernicus_dem_glo30_bhubaneswar_raw.tif"
            pop_p = project_root / "data" / "processed" / "worldpop_bhubaneswar_2024_100m.tif"
            wc_p = project_root / "data" / "processed" / "esa_worldcover_10m_bhubaneswar.tif"
            osm_ctx = _extract_city_scene_layers(
                "bhubaneswar",
                tuple(bbox),
                dem_p,
                pop_p,
                wc_p,
                max_buildings=2200,
                max_roads=1800,
                grid_n=72,
            )
            elev_grid = osm_ctx["terrain_elevation_m"]
            pop_grid = osm_ctx["population_density_grid"]
            landcover_grid = osm_ctx["landcover_grid"]
            terrain_context = osm_ctx.get("terrain_context")
            grid_size = len(elev_grid)
            terrain_src = "Copernicus DEM GLO-30 + OpenStreetMap Corridor Extract"
            if len(roads_3d) < 12 and osm_ctx["roads"]:
                roads_3d = roads_3d + osm_ctx["roads"]
            if len(waterways_3d) < 5 and osm_ctx["waterways"]:
                waterways_3d = waterways_3d + osm_ctx["waterways"]
            extra_loops = osm_ctx.get("traffic_loops") or []
            extra_bridges = osm_ctx.get("bridges") or []
            extra_colonies = osm_ctx.get("colonies") or []
            extra_malls = osm_ctx.get("malls") or []
            try:
                user_polys = [ShpPoly(b["polygon"]) for b in buildings_3d if len(b["polygon"]) >= 3]
                for ob in osm_ctx["buildings"]:
                    try:
                        op = ShpPoly(ob["polygon"])
                        if any(op.intersects(up) for up in user_polys):
                            continue
                    except Exception:
                        pass
                    buildings_3d.append(ob)
            except Exception:
                pass
        except Exception:
            extra_loops, extra_bridges, extra_colonies, extra_malls = [], [], [], []
    else:
        extra_loops, extra_bridges, extra_colonies, extra_malls = [], [], [], []

    for b in buildings_3d:
        b.setdefault("height_source", "ESTIMATED_FOOTPRINT_AREA")
        b.setdefault("roof_type", "parapet_flat")
        b.setdefault("floors", max(1, int(round(float(b.get("height_m", 10.0)) / 3.4))))

    # Resample each node & building ground elevation directly from the terrain grid + assign normalized susceptibility
    min_e = min(v for r in elev_grid for v in r)
    max_e = max(v for r in elev_grid for v in r)
    e_span = max(4.0, max_e - min_e)

    def _grid_elev(lon: float, lat: float) -> float:
        fx = min(1.0, max(0.0, (lon - bbox[0]) / max(1e-5, bbox[2] - bbox[0])))
        fy = min(1.0, max(0.0, (bbox[3] - lat) / max(1e-5, bbox[3] - bbox[1])))
        rr = min(grid_size - 1, max(0, round(fy * (grid_size - 1))))
        cc = min(grid_size - 1, max(0, round(fx * (grid_size - 1))))
        return float(elev_grid[rr][cc])

    for b in buildings_3d:
        cx = sum(p[0] for p in b["polygon"]) / len(b["polygon"])
        cy = sum(p[1] for p in b["polygon"]) / len(b["polygon"])
        b["ground_elev_m"] = round(_grid_elev(cx, cy), 2)

    for n in nodes:
        ge = _grid_elev(n["lon"], n["lat"])
        n["elevation_m"] = round(ge, 2)
        n["flood_susceptibility"] = round(max(0.05, min(0.98, 1.0 - (ge - min_e) / e_span)), 3)

    # Connect realistic cross-sector dependencies automatically
    edges: List[Dict[str, Any]] = []
    subs = [n for n in nodes if n["sector"] in ("substation", "power_plant")]
    wat = [n for n in nodes if n["sector"] in ("water_treatment", "water_pump")]
    tel = [n for n in nodes if n["sector"] == "telecom_tower"]

    # Ensure at least one power substation node anchors downstream dependencies
    if not subs and nodes:
        nodes[0]["sector"] = "substation"
        nodes[0]["criticality_weight"] = 3.5
        subs = [nodes[0]]

    def _link(src: Dict[str, Any], tgt: Dict[str, Any], dtype: str, red: bool = False):
        if src["node_id"] == tgt["node_id"]:
            return
        edges.append({
            "edge_id": f"up_e_{len(edges)}",
            "source": src["node_id"],
            "target": tgt["node_id"],
            "dependency_type": dtype,
            "weight": 0.90,
            "is_redundant_path": red,
            "provenance": "AUTO_INFERRED_FROM_UPLOAD",
        })

    for n in nodes:
        if n["sector"] not in ("substation", "power_plant"):
            nearest_sub = min(subs, key=lambda s: haversine_km(n["lon"], n["lat"], s["lon"], s["lat"]))
            _link(nearest_sub, n, "POWER_SUPPLY", red=False)
        if wat and n["sector"] in ("hospital", "fire_station", "power_plant", "road_hub"):
            nearest_w = min(wat, key=lambda w: haversine_km(n["lon"], n["lat"], w["lon"], w["lat"]))
            _link(nearest_w, n, "WATER_SUPPLY", red=False)
        if tel and n["sector"] in ("hospital", "fire_station", "substation"):
            nearest_t = min(tel, key=lambda t: haversine_km(n["lon"], n["lat"], t["lon"], t["lat"]))
            _link(nearest_t, n, "TELECOM_CONTROL", red=True)

    # Classify every building, commercial mall, residential colony, bridge & traffic corridor directly from uploaded dataset
    for idx_b, b in enumerate(buildings_3d):
        nm_low = str(b.get("name") or "").lower()
        b_tag = str(b.get("building") or "").lower()
        am_tag = str(b.get("amenity") or "").lower()
        is_mall = any(k in nm_low or k in b_tag or k in am_tag for k in ("mall", "galleria", "plaza", "retail", "shopping", "market", "commercial"))
        is_colony = any(k in nm_low or k in b_tag for k in ("colony", "housing", "residential", "residency", "apartment", "quarter", "commons", "homes"))
        is_hosp = "hospital" in nm_low or "medical" in nm_low or am_tag == "hospital"
        b_pts = b.get("polygon") or []
        cx_b = sum(p[0] for p in b_pts) / len(b_pts) if b_pts else (bbox[0] + bbox[2]) * 0.5
        cy_b = sum(p[1] for p in b_pts) / len(b_pts) if b_pts else (bbox[1] + bbox[3]) * 0.5
        if is_hosp:
            b["building_role"] = "hospital"
            b["roof_type"] = "courtyard_hall"
        elif is_mall:
            b["building_role"] = "mall"
            b["roof_type"] = "mall_atrium"
            if not any(m.get("name") == b.get("name") for m in extra_malls):
                extra_malls.append({"name": b.get("name", f"Commercial Hub {idx_b + 1}"), "lon": round(cx_b, 6), "lat": round(cy_b, 6), "floors": b.get("floors", 5), "area_m2": 3200.0})
        elif is_colony:
            b["building_role"] = "colony"
            b["roof_type"] = "pitched_terrace" if float(b.get("height_m", 14.0)) < 20.0 else "stepped_setback"
            if not any(c.get("name") == b.get("name") for c in extra_colonies):
                extra_colonies.append({"name": b.get("name", f"Residential Quarter {idx_b + 1}"), "lon": round(cx_b, 6), "lat": round(cy_b, 6), "elevation_m": b.get("ground_elev_m", 18.0), "terrain_type": "city", "structures_count": 1})
        elif any(k in nm_low for k in ("substation", "power", "water", "pump", "drainage", "sluice", "clarifier", "filtration", "plant")):
            b["building_role"] = "utility"
            b["roof_type"] = "sawtooth_shed"
        else:
            b.setdefault("building_role", "civic" if b_tag == "civic" else "urban")

    for rd in roads_3d:
        rnm = str(rd.get("name") or "").lower()
        if str(rd.get("bridge") or "").lower() == "yes" or any(k in rnm for k in ("bridge", "viaduct", "causeway", "crossing")):
            rd["bridge"] = "yes"
            if not any(br.get("name") == rd.get("name") for br in extra_bridges):
                pts = rd.get("coords") or []
                if len(pts) >= 2:
                    extra_bridges.append({"name": rd.get("name", "Bridge Crossing"), "coords": pts, "span_m": 180.0})

    # Also ensure at least one road artery connects cluster so 3D view renders roads cleanly
    if not roads_3d and len(nodes) >= 2:
        roads_3d.append({
            "name": "Uploaded Corridor Spine",
            "highway": "primary",
            "railway": "",
            "bridge": "",
            "coords": [[n["lon"], n["lat"]] for n in nodes[: min(8, len(nodes))]],
        })

    if not extra_loops and len(nodes) >= 4:
        ring = [[n["lon"], n["lat"]] for n in sorted(nodes[: min(10, len(nodes))], key=lambda x: math.atan2(x["lat"] - sum(k["lat"] for k in nodes)/len(nodes), x["lon"] - sum(k["lon"] for k in nodes)/len(nodes)))]
        ring.append(ring[0])
        extra_loops.append(ring)

    slug = f"uploaded_{uuid.uuid4().hex[:8]}"
    total_pop = max(85000, sum(int(n["population_served"] * 0.65) for n in nodes))
    clean_title = title or Path(filename).stem.replace("_", " ").title()

    from cascadetwin.city_twin_builder import bbox_territory_metrics

    t_metrics = bbox_territory_metrics(tuple(bbox))
    return {
        "graph_id": slug,
        "city_slug": slug,
        "city_name": f"Uploaded: {clean_title}",
        "is_real_geography": False,
        "bbox": bbox,
        "territory_km": t_metrics,
        "total_population": total_pop,
        "provenance_summary": {
            "real_osm_anchored_nodes": 0,
            "synthetic_inferred_nodes": len(nodes),
            "synthetic_heuristic_links": len(edges),
            "uploaded_filename": filename,
            "uploaded_at": utc_now(),
            "terrain_source": terrain_src,
            "population_source": "Uploaded asset capacity allocation",
            "landcover_source": "Uploaded spatial boundary",
            "disclaimer": "Constructed dynamically from uploaded site geometry + Krypton 3D Engine + Hydrogen Cascade Physics + AI inference.",
        },
        "nodes": nodes,
        "edges": edges,
        "scene_3d": {
            "bbox": bbox,
            "territory_km": t_metrics,
            "terrain_type": "city",
            "grid_size": grid_size,
            "terrain_elevation_m": elev_grid,
            "population_density_grid": pop_grid,
            "landcover_grid": landcover_grid,
            "terrain_context": terrain_context,
            "buildings": buildings_3d,
            "roads": roads_3d,
            "bridges": extra_bridges,
            "waterways": waterways_3d,
            "traffic_loops": extra_loops,
            "colonies": extra_colonies,
            "malls": extra_malls,
            "counts": {
                "buildings_3d": len(buildings_3d),
                "roads_3d": len(roads_3d),
                "bridges_3d": len(extra_bridges),
                "waterways_3d": len(waterways_3d),
                "colonies": len(extra_colonies),
                "colonies_count": len(extra_colonies),
                "malls": len(extra_malls),
                "malls_count": len(extra_malls),
                "traffic_loops": len(extra_loops),
            },
        },
    }


SAMPLE_CITY_CATALOG: Dict[str, Dict[str, Any]] = {
    "boron_coastal_harbor": {
        "template_id": "boron_coastal_harbor",
        "name": "Boron Harbor City",
        "terrain_hint": "Coastal Plains & Seaport Canal",
        "default_fmt": "geojson",
        "center": (85.848, 20.278),
        "summary": "12 coastal hospitals, desal pumps, port substations, bridges, and harbor floodways.",
        "items": [
            ("Boron Harbor Medical Center", "hospital", "hospital", 0.0, 0.0, 0.0011, 0.0010, 28.0, 92000),
            ("Harbor North 132kV Substation", "substation", "industrial", -0.0046, 0.0030, 0.0008, 0.0008, 12.0, 118000),
            ("Seaport South Substation", "substation", "industrial", 0.0048, -0.0028, 0.0008, 0.0008, 12.0, 102000),
            ("Tidal Desalination Intake Pump", "water_pump", "industrial", 0.0064, 0.0015, 0.0008, 0.0007, 14.0, 88000),
            ("Harbor Water Filtration Plant", "water_treatment", "industrial", -0.0024, 0.0052, 0.0010, 0.0009, 16.0, 134000),
            ("East Breakwater Sluice Pump", "wastewater_drainage", "industrial", 0.0072, -0.0046, 0.0008, 0.0007, 11.0, 62000),
            ("Coastal Fiber & 5G Relay Mast", "telecom_tower", "commercial", -0.0055, -0.0018, 0.0004, 0.0004, 42.0, 74000),
            ("Port Fire & Marine Rescue Bay", "fire_station", "civic", 0.0022, -0.0056, 0.0009, 0.0008, 15.0, 54000),
            ("Waterfront Commercial Galleria", "road_hub", "commercial", -0.0014, -0.0034, 0.0011, 0.0009, 44.0, 41000),
            ("Harbor Multimodal Transit Hub", "road_hub", "civic", 0.0015, 0.0034, 0.0010, 0.0008, 26.0, 46000),
            ("Seaside Residential Quarter A", "road_hub", "residential", -0.0058, 0.0058, 0.0010, 0.0008, 24.0, 31000),
            ("Bayview Residential Quarter B", "road_hub", "residential", 0.0034, 0.0062, 0.0010, 0.0008, 24.0, 29000),
        ],
        "canal_name": "Harbor Shipping Canal",
    },
    "cobalt_mountain_grid": {
        "template_id": "cobalt_mountain_grid",
        "name": "Cobalt Ridge City",
        "terrain_hint": "Highland Ridges & Valley Gorges",
        "default_fmt": "geojson",
        "center": (85.832, 20.295),
        "summary": "12 terraced mountain hospitals, hydro substations, gorge reservoirs, and ridge roads.",
        "items": [
            ("Cobalt Ridge Trauma Hospital", "hospital", "hospital", 0.0004, -0.0006, 0.0011, 0.0010, 26.0, 78000),
            ("Alpine Hydro Main Substation", "substation", "industrial", -0.0052, 0.0044, 0.0008, 0.0008, 13.0, 108000),
            ("Lower Valley 132kV Transformer", "substation", "industrial", 0.0046, -0.0042, 0.0008, 0.0008, 12.0, 94000),
            ("Highland Spring Water Reservoir", "water_treatment", "industrial", -0.0036, -0.0048, 0.0010, 0.0008, 18.0, 112000),
            ("Gorge Pressure Booster Pump", "water_pump", "industrial", 0.0056, 0.0032, 0.0007, 0.0007, 14.0, 76000),
            ("Storm Runoff Basin Gate", "wastewater_drainage", "industrial", 0.0068, -0.0015, 0.0008, 0.0007, 10.0, 52000),
            ("Summit Emergency Telemetry Tower", "telecom_tower", "commercial", -0.0062, 0.0012, 0.0004, 0.0004, 46.0, 68000),
            ("Mountain Search & Fire Depot", "fire_station", "civic", -0.0018, 0.0054, 0.0009, 0.0007, 16.0, 48000),
            ("Cobalt Ridge Commercial Plaza", "road_hub", "commercial", 0.0020, 0.0046, 0.0010, 0.0009, 36.0, 34000),
            ("Terrace Rail & Viaduct Station", "road_hub", "civic", 0.0028, -0.0022, 0.0010, 0.0008, 22.0, 42000),
            ("Upper Crest Homes Block", "road_hub", "residential", -0.0056, -0.0024, 0.0010, 0.0008, 20.0, 27000),
            ("Foothill Apartments Colony", "road_hub", "residential", 0.0052, 0.0058, 0.0010, 0.0008, 22.0, 30000),
        ],
        "canal_name": "Cobalt Gorge Stream",
    },
    "radium_metro_corridor": {
        "template_id": "radium_metro_corridor",
        "name": "Radium Metro Corridor",
        "terrain_hint": "Dense Urban Transit & Grid (.csv)",
        "default_fmt": "csv",
        "center": (85.845, 20.282),
        "summary": "12 dense urban metro hubs, hospitals, power substations, water towers & stormwater pumps in CSV format.",
        "items": [
            ("Radium Central Medical Campus", "hospital", "hospital", 0.0, 0.0, 0.0011, 0.0010, 30.0, 96000),
            ("Metro North 220kV Substation", "substation", "industrial", 0.0045, -0.0025, 0.0008, 0.0008, 12.0, 124000),
            ("Downtown Elevated Water Tower", "water_pump", "industrial", -0.0042, 0.0032, 0.0007, 0.0007, 26.0, 95000),
            ("Metro Filtration & Pump Hub", "water_treatment", "industrial", 0.0062, 0.0042, 0.0010, 0.0009, 15.0, 136000),
            ("Grand Galleria Commercial Tower", "road_hub", "commercial", -0.0022, -0.0038, 0.0010, 0.0009, 48.0, 42000),
            ("Central Civic & School Complex", "road_hub", "civic", 0.0018, 0.0048, 0.0011, 0.0009, 22.0, 36000),
            ("Core Fiber & 5G Switching Mast", "telecom_tower", "commercial", -0.0058, -0.0015, 0.0004, 0.0004, 42.0, 79000),
            ("Central Fire & Rescue Headquarters", "fire_station", "civic", 0.0028, -0.0055, 0.0008, 0.0007, 15.0, 56000),
            ("Residency Commons North", "road_hub", "residential", -0.0052, 0.0062, 0.0010, 0.0008, 24.0, 32000),
            ("Residency Commons South", "road_hub", "residential", 0.0058, -0.0052, 0.0010, 0.0008, 24.0, 31000),
            ("Radium Multimodal Transit Hub", "road_hub", "commercial", -0.0012, 0.0022, 0.0009, 0.0007, 34.0, 49000),
            ("Stormwater Flood Relief Pump", "wastewater_drainage", "industrial", 0.0072, -0.0012, 0.0008, 0.0007, 11.0, 61000),
        ],
        "canal_name": "Metro Flood Relief Canal",
    },
    "iridium_industrial_delta": {
        "template_id": "iridium_industrial_delta",
        "name": "Iridium Industrial Delta",
        "terrain_hint": "River Delta Power & Logistics Zone",
        "default_fmt": "geojson",
        "center": (85.862, 20.268),
        "summary": "12 industrial delta generators, substations, emergency trauma bays & drainage gates.",
        "items": [
            ("Iridium Thermal Power Unit", "power_plant", "commercial", 0.0, 0.0, 0.0012, 0.0010, 34.0, 128000),
            ("Delta Primary Grid Substation", "substation", "industrial", -0.004, -0.003, 0.0008, 0.0008, 12.0, 99000),
            ("East Industrial Substation", "substation", "industrial", 0.005, 0.003, 0.0008, 0.0008, 12.0, 86000),
            ("Sluice Flood Drainage Station", "wastewater_drainage", "industrial", 0.003, -0.005, 0.0007, 0.0007, 10.0, 64000),
            ("Industrial Water Clarifier Plant", "water_treatment", "industrial", -0.003, 0.004, 0.0009, 0.0009, 14.0, 79000),
            ("Trauma Emergency Medical Hub", "hospital", "hospital", -0.006, 0.002, 0.0010, 0.0009, 24.0, 68000),
            ("5G Grid Telemetry Tower", "telecom_tower", "commercial", 0.001, 0.006, 0.0004, 0.0004, 38.0, 52000),
            ("Hazardous Response Fire Bay", "fire_station", "civic", -0.005, -0.006, 0.0008, 0.0007, 14.0, 44000),
            ("Logistics Tech Tower Alpha", "road_hub", "commercial", 0.004, 0.006, 0.0009, 0.0008, 42.0, 28000),
            ("Delta Workforce Housing Block", "road_hub", "residential", -0.007, 0.005, 0.0010, 0.0008, 22.0, 34000),
            ("Delta Water Booster Station", "water_pump", "industrial", 0.0062, -0.0018, 0.0008, 0.0007, 13.0, 71000),
            ("Cargo Corridor Bridge Hub", "road_hub", "civic", -0.0015, -0.0045, 0.0009, 0.0008, 20.0, 37000),
        ],
        "canal_name": "Delta Shipping Canal",
    },
}


def _resolve_sample_spec(template_id: str) -> Dict[str, Any]:
    alias = {
        "hospital_campus": "radium_metro_corridor",
        "coastal_substation_grid": "boron_coastal_harbor",
        "industrial_flood_park": "iridium_industrial_delta",
    }.get(template_id, template_id)
    return SAMPLE_CITY_CATALOG.get(alias, SAMPLE_CITY_CATALOG["boron_coastal_harbor"])


def generate_sample_geojson(template_id: str) -> Dict[str, Any]:
    """Builds realistic downloadable GeoJSON structure files for instant upload demonstration."""
    spec = _resolve_sample_spec(template_id)
    center_lon, center_lat = spec["center"]
    items = spec["items"]

    features = []
    for name, sector, btype, dlon, dlat, w, h, elev_h, pop in items:
        lon = center_lon + dlon
        lat = center_lat + dlat
        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [round(lon - w, 6), round(lat - h, 6)],
                    [round(lon + w, 6), round(lat - h, 6)],
                    [round(lon + w, 6), round(lat + h, 6)],
                    [round(lon - w, 6), round(lat + h, 6)],
                    [round(lon - w, 6), round(lat - h, 6)],
                ]],
            },
            "properties": {
                "name": name,
                "sector": sector,
                "building": btype,
                "amenity": "hospital" if sector == "hospital" else "",
                "height_m": elev_h,
                "population_served": pop,
            },
        })

    # Arterial roads, bridge span & river/harbor canal
    features.append({
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [round(center_lon - 0.009, 6), round(center_lat, 6)],
                [round(center_lon, 6), round(center_lat, 6)],
                [round(center_lon + 0.009, 6), round(center_lat, 6)],
            ],
        },
        "properties": {"name": "Main Arterial Highway", "highway": "primary"},
    })
    features.append({
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [round(center_lon, 6), round(center_lat - 0.008, 6)],
                [round(center_lon, 6), round(center_lat + 0.008, 6)],
            ],
        },
        "properties": {"name": "Cross Civic Avenue", "highway": "secondary"},
    })
    features.append({
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [round(center_lon + 0.0055, 6), round(center_lat - 0.0005, 6)],
                [round(center_lon + 0.0095, 6), round(center_lat + 0.0005, 6)],
            ],
        },
        "properties": {"name": "Canal Crossing Bridge", "highway": "primary", "bridge": "yes"},
    })
    features.append({
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [round(center_lon + 0.007, 6), round(center_lat - 0.008, 6)],
                [round(center_lon + 0.008, 6), round(center_lat, 6)],
                [round(center_lon + 0.0075, 6), round(center_lat + 0.008, 6)],
            ],
        },
        "properties": {"name": spec["canal_name"], "waterway": "river"},
    })
    return {"type": "FeatureCollection", "features": features}


def generate_sample_csv(template_id: str) -> str:
    """Builds a downloadable structured CSV dataset compatible with Upload & Build 3D Studio."""
    spec = _resolve_sample_spec(template_id)
    center_lon, center_lat = spec["center"]
    lines = ["name,sector,asset_type,lon,lat,height_m,elevation_m,population_served,flood_wall_m,wind_tolerance_kmh,backup_power_hours,redundancy_level"]
    for idx, (name, sector, btype, dlon, dlat, _w, _h, elev_h, pop) in enumerate(spec["items"]):
        lon = round(center_lon + dlon, 6)
        lat = round(center_lat + dlat, 6)
        elev_m = round(14.0 + (idx % 5) * 4.5, 1)
        fwall = 0.8 if sector in ("hospital", "power_plant") else 0.55
        wind_tol = 165.0 if sector in ("hospital", "telecom_tower", "power_plant") else 138.0
        bkp = 10.0 if sector == "hospital" else (6.0 if sector == "fire_station" else 3.0)
        red = 0.65 if sector == "hospital" else 0.42
        safe_name = name.replace(",", " ")
        lines.append(f"{safe_name},{sector},{btype},{lon},{lat},{elev_h},{elev_m},{pop},{fwall},{wind_tol},{bkp},{red}")
    return "\n".join(lines) + "\n"
