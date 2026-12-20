"""Deterministic Multi-Layer Infrastructure Cascade Simulator & Monte Carlo Uncertainty Engine."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Dict, List, Literal, Optional, Set, Tuple

import networkx as nx
import numpy as np

SECTORS = (
    "power_plant",
    "substation",
    "water_treatment",
    "water_pump",
    "wastewater_drainage",
    "road_hub",
    "bridge",
    "telecom_tower",
    "hospital",
    "fire_station",
    "fuel_logistics",
)

SECTOR_CRITICALITY_DEFAULT: Dict[str, float] = {
    "hospital": 4.0,
    "water_treatment": 3.2,
    "power_plant": 3.2,
    "substation": 2.8,
    "water_pump": 2.6,
    "fire_station": 2.5,
    "telecom_tower": 2.2,
    "wastewater_drainage": 2.0,
    "bridge": 2.0,
    "fuel_logistics": 1.8,
    "road_hub": 1.5,
}

DEPENDENCY_TYPES = (
    "POWER_SUPPLY",
    "WATER_SUPPLY",
    "DRAINAGE_PROTECTION",
    "TRANSPORT_ACCESS",
    "TELECOM_CONTROL",
    "FUEL_BACKUP",
)


@dataclass
class HazardScenario:
    scenario_id: str
    name: str
    hazard_type: Literal["flood", "cyclone", "coastal_tsunami", "grid_failure", "compound", "earthquake", "custom_outage"]
    flood_water_level_m: float = 0.0  # absolute elevation threshold or flood stage above baseline
    flood_depth_surge_m: float = 0.0  # surge applied over low-lying susceptible nodes
    flood_center: Optional[Tuple[float, float]] = None  # (lon, lat)
    flood_radius_km: float = 0.0
    wind_gust_kmh: float = 40.0
    rainfall_mm_24h: float = 20.0
    explicit_failed_nodes: List[str] = field(default_factory=list)
    restored_nodes: List[str] = field(default_factory=list)
    step_hours: float = 2.0
    max_steps: int = 8


@dataclass
class InterventionAction:
    action_id: str
    target_node_id: str
    action_type: Literal[
        "DEPLOY_MOBILE_GENERATOR",
        "INSTALL_FLOOD_BARRIER",
        "ADD_REDUNDANT_FEEDER",
        "PREPOSITION_FUEL_CREW",
        "STRENGTHEN_STRUCTURE",
        "RESTORE_NODE_EARLY",
    ]
    cost_usd_k: float
    title: str
    description: str
    extra_backup_hours: float = 0.0
    extra_flood_wall_m: float = 0.0
    extra_wind_kmh: float = 0.0
    bypass_power_source: bool = False
    early_restore_step: Optional[int] = None


def shannon_binary_entropy(p: float) -> float:
    p_c = min(max(float(p), 1e-6), 1.0 - 1e-6)
    return float(-p_c * math.log2(p_c) - (1.0 - p_c) * math.log2(1.0 - p_c))


def _haversine_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def build_nx_graph(graph_dict: Dict[str, Any]) -> nx.MultiDiGraph:
    """Builds a directed NetworkX MultiDiGraph from canonical JSON graph schema."""
    g = nx.MultiDiGraph()
    for node in graph_dict.get("nodes", []):
        nid = node["node_id"]
        g.add_node(nid, **node)
    for edge in graph_dict.get("edges", []):
        g.add_edge(edge["source"], edge["target"], key=edge.get("edge_id", f"{edge['source']}->{edge['target']}"), **edge)
    return g


def apply_interventions_to_graph(
    graph_dict: Dict[str, Any], actions: List[InterventionAction]
) -> Tuple[Dict[str, Any], Set[str]]:
    """Returns a deep-copied modified graph + set of early-restored nodes."""
    nodes_copy = [dict(n) for n in graph_dict.get("nodes", [])]
    edges_copy = [dict(e) for e in graph_dict.get("edges", [])]
    node_map = {n["node_id"]: n for n in nodes_copy}
    early_restored: Set[str] = set()

    for act in actions:
        n = node_map.get(act.target_node_id)
        if not n:
            continue
        if act.extra_backup_hours > 0:
            n["backup_power_hours"] = float(n.get("backup_power_hours", 0.0)) + act.extra_backup_hours
        if act.extra_flood_wall_m > 0:
            n["flood_wall_m"] = float(n.get("flood_wall_m", 0.0)) + act.extra_flood_wall_m
        if act.extra_wind_kmh > 0:
            n["wind_tolerance_kmh"] = float(n.get("wind_tolerance_kmh", 110.0)) + act.extra_wind_kmh
            n["tree_cleared_corridor"] = True
        if act.action_type == "SEISMIC_RETROFIT":
            n["has_seismic_brace"] = True
        if act.bypass_power_source:
            n["has_independent_bypass"] = True
        if act.early_restore_step is not None:
            early_restored.add(act.target_node_id)
            n["early_restore_step"] = int(act.early_restore_step)

    return {
        **{k: v for k, v in graph_dict.items() if k not in ("nodes", "edges")},
        "nodes": nodes_copy,
        "edges": edges_copy,
    }, early_restored


def _evaluate_initial_hazard(
    node: Dict[str, Any],
    scenario: HazardScenario,
    rng: Optional[np.random.Generator] = None,
    stochastic: bool = False,
) -> Tuple[bool, str, float]:
    """Determines whether a node fails directly at t=0 due to physical hazard exposure."""
    nid = node["node_id"]
    if nid in scenario.restored_nodes:
        return False, "Manually restored online via emergency bypass", 0.0
    if nid in scenario.explicit_failed_nodes:
        return True, "Direct manual / target outage trigger", 1.0

    elev = float(node.get("elevation_m", 25.0))
    flood_wall = float(node.get("flood_wall_m", 0.3))
    flood_susc = float(node.get("flood_susceptibility", 0.25))
    flood_tol = float(node.get("flood_tolerance_m", 0.45))
    wind_tol = float(node.get("wind_tolerance_kmh", 115.0))

    noise_f = float(rng.normal(0.0, 0.12)) if (stochastic and rng is not None) else 0.0
    noise_w = float(rng.normal(0.0, 10.0)) if (stochastic and rng is not None) else 0.0

    # Spatial flood exposure
    in_flood_zone = True
    spatial_factor = 1.0
    if scenario.flood_center is not None and scenario.flood_radius_km > 0:
        dist = _haversine_km(
            scenario.flood_center[0],
            scenario.flood_center[1],
            float(node.get("lon", 85.82)),
            float(node.get("lat", 20.29)),
        )
        if dist > scenario.flood_radius_km:
            in_flood_zone = False
            spatial_factor = 0.0
        else:
            spatial_factor = max(0.25, 1.0 - (dist / (scenario.flood_radius_km * 1.15)))

    local_inundation = 0.0
    is_wet_hazard = scenario.hazard_type in ("flood", "cyclone", "tsunami", "coastal_tsunami", "compound")
    if is_wet_hazard and in_flood_zone and (scenario.flood_depth_surge_m > 0 or scenario.flood_water_level_m > 0 or scenario.rainfall_mm_24h > 120):
        # Rainfall pooling + river flood stage vs elevation + flood wall
        rain_runoff_m = max(0.0, (scenario.rainfall_mm_24h - 85.0) / 140.0) * (0.4 + 0.9 * flood_susc)
        stage_m = max(0.0, scenario.flood_water_level_m - elev)
        surge_m = scenario.flood_depth_surge_m * (0.35 + 0.85 * flood_susc) * spatial_factor
        gross_water = max(stage_m, surge_m) + rain_runoff_m + noise_f
        local_inundation = max(0.0, gross_water - flood_wall)

    if local_inundation > flood_tol:
        msg = (
            f"Coastal tsunami wave surged inland ({local_inundation:.2f}m above {flood_wall:.1f}m seawall protection)"
            if scenario.hazard_type in ("tsunami", "coastal_tsunami")
            else f"Direct flood inundation ({local_inundation:.2f}m above {flood_wall:.1f}m protection)"
        )
        return (
            True,
            msg,
            round(local_inundation, 3),
        )

    # Severe wind gust & cyclone treefall fragilities (cyclones / storms)
    effective_wind = scenario.wind_gust_kmh * (0.88 + 0.25 * (1.0 - float(node.get("redundancy_level", 0.3)))) + noise_w
    sec = str(node.get("sector", ""))
    if scenario.hazard_type == "cyclone" and sec in ("road_hub", "bridge") and not node.get("tree_cleared_corridor") and effective_wind >= min(wind_tol, 112.0):
        return (
            True,
            f"Cyclone wind gusts ({effective_wind:.0f} km/h) blew trees onto this road, blocking passage for water and electricity repair crews",
            round(local_inundation, 3),
        )
    if effective_wind > wind_tol:
        return (
            True,
            f"Extreme cyclone gusts ({effective_wind:.0f} km/h > {wind_tol:.0f} km/h limit) damaged outdoor equipment and overhead lines",
            round(local_inundation, 3),
        )

    # Earthquake ground shaking & soil-amplified building subsidence/collapse
    if scenario.hazard_type == "earthquake":
        redund = float(node.get("redundancy_level", 0.35))
        quake_noise = float(rng.normal(0.0, 0.06)) if (stochastic and rng is not None) else 0.0
        seismic_stress = 0.50 + 0.34 * flood_susc + 0.24 * (1.0 - redund) + quake_noise
        seismic_res = 0.72 + 0.14 * min(1.5, flood_wall) + (0.06 if elev > 30.0 else 0.0) + (0.48 if node.get("has_seismic_brace") else 0.0)
        if seismic_stress > seismic_res:
            return (
                True,
                "Earthquake shaking caused ground sinking and partial building collapse, snapping attached power and water pipes",
                0.0,
            )

    return False, "", round(local_inundation, 3)


_PLAIN_DEP_LABELS = {
    "POWER_SUPPLY": "electricity",
    "WATER_SUPPLY": "water supply",
    "DRAINAGE_PROTECTION": "storm drainage",
    "TRANSPORT_ACCESS": "road access",
    "TELECOM_CONTROL": "communication link",
    "FUEL_BACKUP": "backup fuel supply",
}


def _plain_dep_name(dtype: str) -> str:
    return _PLAIN_DEP_LABELS.get(dtype, dtype.replace("_", " ").lower())


def _infer_disruption_channel(
    sector: str,
    status_val: str,
    inundation_m: float,
    reason: str,
) -> str:
    if status_val == "OPERATIONAL":
        return "operational"
    low_r = reason.lower()
    if "earthquake" in low_r or "collapse" in low_r or "sinking" in low_r:
        return "earthquake_collapse"
    if "flood" in low_r or inundation_m > 0.35:
        if sector == "wastewater_drainage":
            return "drainage_overflow"
        return "surface_flood"
    if "tree" in low_r or "blocked the road" in low_r:
        return "transport_blocked"
    if "wind" in low_r or "cyclone" in low_r:
        return "cyclone_wind"
    if "drainage" in low_r or sector == "wastewater_drainage":
        return "drainage_overflow"
    if "water_supply" in low_r or sector in ("water_treatment", "water_pump"):
        return "water_supply_loss"
    if "transport" in low_r or sector in ("road_hub", "bridge"):
        return "transport_blocked"
    if "telecom" in low_r or sector == "telecom_tower":
        return "telecom_loss"
    if "power" in low_r or "manual" in low_r or sector in ("power_plant", "substation"):
        return "power_blackout"
    return "multi_sector_backup_strain" if status_val == "DEGRADED" else "power_blackout"


def compute_spatial_flood_field(
    graph_dict: Dict[str, Any],
    scenario: HazardScenario,
    node_states: Dict[str, Any],
    interventions: Optional[List[InterventionAction]] = None,
    out_n: int = 48,
) -> Dict[str, Any]:
    """
    Computes an authoritative spatial water surface elevation & flood depth grid directly
    from terrain elevation, hazard center/radius attenuation, rain pooling, drainage pump outages,
    and active flood barriers (never uniform flat inundation!). Also identifies flooded OSM road indices.
    """
    scene = graph_dict.get("scene_3d") or {}
    elev_grid = scene.get("terrain_elevation_m")
    bbox = scene.get("bbox") or graph_dict.get("bbox")
    if not elev_grid or not bbox or len(elev_grid) < 2:
        return {"grid_size": 0, "water_surface_m": [], "depth_m": [], "flooded_area_pct": 0.0, "max_depth_m": 0.0, "flooded_road_indices": [], "flooded_roads_count": 0}

    min_lon, min_lat, max_lon, max_lat = [float(v) for v in bbox]
    arr = np.array(elev_grid, dtype=np.float32)
    rows, cols = arr.shape
    r_idx = np.linspace(0, rows - 1, out_n).round().astype(int)
    c_idx = np.linspace(0, cols - 1, out_n).round().astype(int)
    sub_e = arr[np.ix_(r_idx, c_idx)]

    lons = np.linspace(min_lon, max_lon, out_n)
    lats = np.linspace(max_lat, min_lat, out_n)
    lon_g, lat_g = np.meshgrid(lons, lats)

    has_flood_driver = scenario.hazard_type != "earthquake" and (
        scenario.hazard_type in ("tsunami", "coastal_tsunami")
        or scenario.flood_depth_surge_m > 0.05
        or scenario.flood_water_level_m > 0.0
        or scenario.rainfall_mm_24h > 115.0
    )
    if not has_flood_driver:
        zero_g = np.zeros_like(sub_e)
        return {
            "grid_size": out_n,
            "water_surface_m": np.round(sub_e - 0.6, 2).tolist(),
            "depth_m": zero_g.tolist(),
            "flooded_area_pct": 0.0,
            "max_depth_m": 0.0,
            "flooded_road_indices": [],
            "flooded_roads_count": 0,
        }

    if scenario.flood_center is not None and scenario.flood_radius_km > 0:
        c_lon, c_lat = float(scenario.flood_center[0]), float(scenario.flood_center[1])
        cos_l = max(0.25, math.cos(math.radians(c_lat)))
        d_km = np.hypot((lon_g - c_lon) * 111.32 * cos_l, (lat_g - c_lat) * 110.57)
        rad = max(0.5, float(scenario.flood_radius_km))
        spatial_fac = np.where(d_km > rad * 1.15, 0.0, np.clip(1.0 - (d_km / (rad * 1.2)), 0.0, 1.0))
    else:
        spatial_fac = np.ones_like(sub_e)

    min_e = float(np.min(arr))
    max_e = float(np.max(arr))
    e_span = max(8.0, max_e - min_e)
    susc = np.clip(1.0 - (sub_e - min_e) / max(18.0, e_span * 0.55), 0.02, 0.98)
    rain_runoff = max(0.0, (scenario.rainfall_mm_24h - 90.0) / 145.0) * (susc ** 2.2) * (0.12 + 0.88 * spatial_fac)
    stage_depth = np.maximum(0.0, float(scenario.flood_water_level_m) - sub_e) * (0.08 + 0.92 * spatial_fac)
    surge_depth = float(scenario.flood_depth_surge_m) * (susc ** 1.4) * spatial_fac

    depth = np.maximum(stage_depth, surge_depth) + rain_runoff

    node_map = {n["node_id"]: n for n in graph_dict.get("nodes", [])}
    for nid, st in node_states.items():
        n = node_map.get(nid)
        if n and n["sector"] == "wastewater_drainage" and st.get("status") == "FAILED":
            d_n = np.hypot((lon_g - float(n["lon"])) * 104.0, (lat_g - float(n["lat"])) * 111.0)
            depth += np.clip(1.0 - d_n / 1.15, 0.0, 1.0) * 0.55

    for act in interventions or []:
        if act.action_type in ("INSTALL_FLOOD_BARRIER", "RESTORE_NODE_EARLY"):
            n = node_map.get(act.target_node_id)
            if n:
                d_b = np.hypot((lon_g - float(n["lon"])) * 104.0, (lat_g - float(n["lat"])) * 111.0)
                mask = np.clip(1.0 - d_b / 0.55, 0.0, 1.0)
                depth = np.maximum(0.0, depth - mask * max(1.4, act.extra_flood_wall_m or 1.6))

    # Clamp upland ridges strictly dry; only pool >= 0.24m water in lowlands & failed drainage basins
    depth = np.where((depth >= 0.24) & ((sub_e <= float(scenario.flood_water_level_m) + 1.5) | (susc > 0.45) | (spatial_fac > 0.45)), depth, 0.0)
    water_surface = np.where(depth > 0.0, sub_e + depth, sub_e - 0.85)

    flooded_roads: List[int] = []
    roads = scene.get("roads") or []
    dlon = max(1e-5, max_lon - min_lon)
    dlat = max(1e-5, max_lat - min_lat)
    if roads:
        mids_lon = np.empty(len(roads), dtype=np.float32)
        mids_lat = np.empty(len(roads), dtype=np.float32)
        is_brg = np.zeros(len(roads), dtype=bool)
        valid_mask = np.zeros(len(roads), dtype=bool)
        for idx_r, rd in enumerate(roads):
            coords = rd.get("coords") or []
            if coords:
                mid = coords[len(coords) // 2]
                mids_lon[idx_r] = float(mid[0])
                mids_lat[idx_r] = float(mid[1])
                is_brg[idx_r] = rd.get("bridge") == "yes"
                valid_mask[idx_r] = True
        rr = np.clip(np.round(((max_lat - mids_lat) / dlat) * (out_n - 1)).astype(np.int32), 0, out_n - 1)
        cc = np.clip(np.round(((mids_lon - min_lon) / dlon) * (out_n - 1)).astype(np.int32), 0, out_n - 1)
        thresh = np.where(is_brg, 0.85, 0.30)
        flooded_idxs = np.flatnonzero(valid_mask & (depth[rr, cc] >= thresh))
        flooded_roads = flooded_idxs.tolist()

    flooded_pct = round(float(np.mean(depth > 0.15) * 100.0), 2)
    return {
        "grid_size": out_n,
        "water_surface_m": np.round(water_surface, 2).tolist(),
        "depth_m": np.round(depth, 2).tolist(),
        "flooded_area_pct": flooded_pct,
        "max_depth_m": round(float(np.max(depth)), 2),
        "flooded_road_indices": flooded_roads[:1500],
        "flooded_roads_count": len(flooded_roads),
    }


def _build_eight_state_and_recovery(
    nodes: List[Dict[str, Any]],
    node_states: Dict[str, Any],
    summary: Dict[str, Any],
    scenario: HazardScenario,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Builds the synchronized 8-state disaster progression & chronological recovery timeline."""
    failed_sorted = sorted(
        [st for st in node_states.values() if st["status"] == "FAILED"],
        key=lambda s: (s["failure_step"] if s["failure_step"] is not None else 99, -float(s["criticality_weight"])),
    )
    sec_prio = {
        "power_plant": 0, "substation": 1, "water_treatment": 2, "water_pump": 3,
        "hospital": 4, "fire_station": 5, "wastewater_drainage": 6, "telecom_tower": 7,
        "bridge": 8, "fuel_logistics": 9, "road_hub": 10,
    }
    rec_ordered = sorted(failed_sorted, key=lambda s: (sec_prio.get(s["sector"], 9), -float(s["criticality_weight"])))
    recovery_timeline: List[Dict[str, Any]] = []
    n_tot = max(1, len(rec_ordered))
    for idx, st in enumerate(rec_ordered):
        wave = 1 if idx < math.ceil(n_tot * 0.35) else (2 if idx < math.ceil(n_tot * 0.72) else 3)
        recovery_timeline.append({
            "wave": wave,
            "recovery_hour": round((scenario.max_steps * scenario.step_hours) + wave * 4.0, 1),
            "node_id": st["node_id"],
            "name": st["name"],
            "sector": st["sector"],
            "priority_action": (
                "Re-energize upstream grid bus" if st["sector"] in ("power_plant", "substation")
                else "Pump dewatering & sanitize intake" if st["sector"] in ("water_treatment", "water_pump", "wastewater_drainage")
                else "Restore backup power & trauma access" if st["sector"] in ("hospital", "fire_station")
                else "Clear flood debris & re-open link"
            ),
        })

    max_depth = max(1, int(summary.get("max_cascade_depth", 2)))
    mid_step = max(1, max_depth // 2)
    eight_states = [
        {"state_id": 1, "key": "state_01_normal", "label": "1. Normal City", "step_filter": -1, "flood_factor": 0.0, "desc": "Dry geography, clean river flow, moving traffic, and all infrastructure assets operational."},
        {"state_id": 2, "key": "state_02_approaching", "label": "2. Hazard Approaching", "step_filter": -1, "flood_factor": 0.16, "desc": f"Hazard developing ({scenario.rainfall_mm_24h:.0f}mm rain / {scenario.wind_gust_kmh:.0f} km/h wind); river stage rising."},
        {"state_id": 3, "key": "state_03_initial_impact", "label": "3. Initial Impact", "step_filter": 0, "flood_factor": 0.52, "desc": f"Direct hazard impact hits {summary['direct_failures_t0']} exposed assets at t=0h; lowland roads begin flooding."},
        {"state_id": 4, "key": "state_04_cascading", "label": "4. Cascading Failures", "step_filter": mid_step, "flood_factor": 0.84, "desc": f"Chronological cascades propagate through dependent power, water, and hospital networks (up to Step {mid_step})."},
        {"state_id": 5, "key": "state_05_maximum_impact", "label": "5. Maximum Impact", "step_filter": "all", "flood_factor": 1.0, "desc": f"Peak unprotected state: {summary['failed_nodes_count']} facilities offline, {summary['estimated_people_affected']:,} residents impacted."},
        {"state_id": 6, "key": "state_06_protection_activation", "label": "6. Protection Activation", "step_filter": "all", "flood_factor": 0.85, "desc": "Optimizer-selected barriers, mobile generators, and redundant tie-feeders activate physically at priority assets.", "mode": "after_opt"},
        {"state_id": 7, "key": "state_07_post_intervention", "label": "7. Post-Intervention", "step_filter": "all", "flood_factor": 0.72, "desc": "Baseline-vs-Protected comparison demonstrating avoided downstream failures and shielded hospitals.", "mode": "after_opt"},
        {"state_id": 8, "key": "state_08_recovery", "label": "8. Recovery", "step_filter": "recovery", "flood_factor": 0.20, "desc": "Floodwaters recede into drainage channels while prioritized repair waves bring utilities back to cyan/emerald operation.", "mode": "recovery"},
    ]
    return eight_states, recovery_timeline


def simulate_cascade(
    graph_dict: Dict[str, Any],
    scenario: HazardScenario,
    interventions: Optional[List[InterventionAction]] = None,
    stochastic: bool = False,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Authoritative deterministic (or stochastic MC trial) causal cascade engine.
    Propagates failures across typed dependency layers with redundancy & backup power delays.
    """
    rng = np.random.default_rng(seed) if stochastic else None
    effective_graph, early_restored = apply_interventions_to_graph(graph_dict, interventions or [])
    nodes = effective_graph.get("nodes", [])
    edges = effective_graph.get("edges", [])
    node_map = {n["node_id"]: n for n in nodes}

    # Build incoming dependency map: target -> dep_type -> list of edges
    incoming: Dict[str, Dict[str, List[Dict[str, Any]]]] = {nid: {} for nid in node_map}
    for e in edges:
        tgt = e["target"]
        if tgt in incoming and e["source"] in node_map:
            dtype = e.get("dependency_type", "POWER_SUPPLY")
            incoming[tgt].setdefault(dtype, []).append(e)

    status: Dict[str, str] = {nid: "OPERATIONAL" for nid in node_map}
    failure_step: Dict[str, Optional[int]] = {nid: None for nid in node_map}
    cascade_order: Dict[str, int] = {nid: -1 for nid in node_map}
    causal_reason: Dict[str, str] = {nid: "" for nid in node_map}
    causal_parents: Dict[str, List[str]] = {nid: [] for nid in node_map}
    inundation_depth: Dict[str, float] = {nid: 0.0 for nid in node_map}
    timeline_events: List[Dict[str, Any]] = []

    # Step 0: Direct hazard impact
    step0_failed = []
    for nid, n in node_map.items():
        if nid in scenario.restored_nodes:
            inundation_depth[nid] = 0.0
            status[nid] = "OPERATIONAL"
            causal_reason[nid] = "Manually restored online via emergency bypass"
            timeline_events.append({
                "step": 0,
                "hour": 0.0,
                "node_id": nid,
                "name": node_map[nid].get("name", nid),
                "sector": node_map[nid]["sector"],
                "event": "INTERVENTION_RESTORED",
                "causal_parents": [],
                "reason": causal_reason[nid],
            })
            continue
        failed, reason, depth_m = _evaluate_initial_hazard(n, scenario, rng=rng, stochastic=stochastic)
        inundation_depth[nid] = depth_m
        if failed and not (nid in early_restored and int(n.get("early_restore_step", 99)) == 0):
            status[nid] = "FAILED"
            failure_step[nid] = 0
            cascade_order[nid] = 0
            causal_reason[nid] = reason
            step0_failed.append(nid)
            timeline_events.append({
                "step": 0,
                "hour": 0.0,
                "node_id": nid,
                "name": n.get("name", nid),
                "sector": n["sector"],
                "event": "DIRECT_HAZARD_FAILURE",
                "causal_parents": [],
                "reason": reason,
            })

    # Iterative causal propagation t = 1..max_steps
    for step in range(1, scenario.max_steps + 1):
        elapsed_h = step * scenario.step_hours
        newly_failed: List[Tuple[str, str, List[str], int]] = []

        # Early restoration actions can recover a node at its scheduled step
        for nid in list(early_restored):
            r_step = int(node_map[nid].get("early_restore_step", 99))
            if step == r_step and status[nid] != "OPERATIONAL":
                status[nid] = "OPERATIONAL"
                causal_reason[nid] = f"Restored at step {step} via intervention"
                timeline_events.append({
                    "step": step,
                    "hour": elapsed_h,
                    "node_id": nid,
                    "name": node_map[nid].get("name", nid),
                    "sector": node_map[nid]["sector"],
                    "event": "INTERVENTION_RESTORED",
                    "causal_parents": [],
                    "reason": causal_reason[nid],
                })

        pending_timer_countdown = False
        for nid, n in node_map.items():
            if status[nid] == "FAILED" or nid in scenario.restored_nodes:
                continue

            dep_groups = incoming.get(nid, {})
            if not dep_groups:
                continue

            failed_trigger_reasons: List[str] = []
            trigger_parents: List[str] = []
            degraded_flag = False
            max_parent_order = 0

            # Evaluate each dependency category (POWER, WATER, DRAINAGE, TRANSPORT, TELECOM, FUEL)
            for dtype, elist in dep_groups.items():
                alive_edges = [e for e in elist if status.get(e["source"]) != "FAILED"]
                dead_edges = [e for e in elist if status.get(e["source"]) == "FAILED"]
                if not dead_edges:
                    continue

                # Check if node has bypass or backup
                if dtype == "POWER_SUPPLY" and n.get("has_independent_bypass"):
                    degraded_flag = True
                    continue

                total_w = sum(float(e.get("weight", 1.0)) for e in elist)
                alive_w = sum(float(e.get("weight", 1.0)) for e in alive_edges)
                supply_ratio = alive_w / max(total_w, 1e-6)

                # Redundancy check: if all power/water links are down OR supply_ratio < 0.45 -> critical loss
                # Check if stochastic edge fragility makes partial loss fail
                stoch_penalty = 0.0
                if stochastic and rng is not None:
                    stoch_penalty = float(rng.uniform(-0.08, 0.12))

                is_redundant = any(bool(e.get("is_redundant_path", False)) for e in elist) and len(elist) > 1
                loss_threshold = 0.35 if is_redundant else 0.55

                if supply_ratio + stoch_penalty < loss_threshold:
                    # Real-world utility standards: NFPA 110 (hospital/emergency power + fuel), FCC/telecom battery (2-8h), CWC/NDMA water & drainage
                    if dtype == "POWER_SUPPLY":
                        backup_h = float(n.get("backup_power_hours", 0.0))
                        fuel_edges = dep_groups.get("FUEL_BACKUP", [])
                        fuel_ok = (len(fuel_edges) == 0) or any(status.get(fe["source"]) != "FAILED" for fe in fuel_edges)
                        # Under NFPA 110 Level 1, critical facilities run on on-site diesel until fuel exhaustion or resupply loss (~4h without resupply)
                        effective_backup_h = backup_h if fuel_ok else min(backup_h, 4.0)
                        if elapsed_h <= effective_backup_h:
                            degraded_flag = True
                            pending_timer_countdown = True
                            continue
                        b_note = f"after {effective_backup_h:.0f} hours on backup power" if effective_backup_h > 0 else "no backup power available"
                        p_names = [f"{node_map[e['source']].get('name', e['source'])}" for e in dead_edges[:2]]
                        failed_trigger_reasons.append(f"Lost electricity from {', '.join(p_names)} ({b_note})")
                    else:
                        # NDMA Urban Flooding & WTP Turbidity/Water Storage dynamics
                        if dtype == "DRAINAGE_PROTECTION" and scenario.rainfall_mm_24h < 70.0 and scenario.flood_depth_surge_m < 0.4:
                            degraded_flag = True
                            continue
                        # Hospitals typically keep internal potable/cooling reserve (~6h emergency tank buffer) under NFPA 99/CDC guidance before dry failure
                        if dtype == "WATER_SUPPLY" and n["sector"] == "hospital" and elapsed_h <= 6.0 and float(n.get("backup_power_hours", 0.0)) >= 4.0:
                            degraded_flag = True
                            pending_timer_countdown = True
                            continue
                        # Transport/Telecom single link only causes degradation unless critical coupling weight >= 0.75 or cyclone blocked roads
                        max_dead_w = max(float(e.get("weight", 0.6)) for e in dead_edges)
                        if (
                            dtype in ("TRANSPORT_ACCESS", "TELECOM_CONTROL")
                            and scenario.hazard_type not in ("cyclone", "earthquake")
                            and max_dead_w < 0.75
                            and n["sector"] not in ("hospital", "fire_station", "substation")
                        ):
                            degraded_flag = True
                            continue
                        p_names = [f"{node_map[e['source']].get('name', e['source'])}" for e in dead_edges[:2]]
                        if scenario.hazard_type == "cyclone" and dtype == "TRANSPORT_ACCESS":
                            failed_trigger_reasons.append(
                                f"Trees fallen during the cyclone blocked {', '.join(p_names)}, stopping backup fuel and repair crews from reaching this facility"
                            )
                        elif scenario.hazard_type == "earthquake" and any(
                            "collapse" in causal_reason.get(e["source"], "").lower() for e in dead_edges
                        ):
                            failed_trigger_reasons.append(
                                f"Supply link snapped when {', '.join(p_names)} collapsed during the earthquake"
                            )
                        else:
                            failed_trigger_reasons.append(f"Lost {_plain_dep_name(dtype)} from {', '.join(p_names)}")

                    for e in dead_edges:
                        src = e["source"]
                        trigger_parents.append(src)
                        max_parent_order = max(max_parent_order, max(0, cascade_order.get(src, 0)))
                elif len(dead_edges) > 0:
                    degraded_flag = True

            if failed_trigger_reasons:
                newly_failed.append((
                    nid,
                    "; ".join(failed_trigger_reasons),
                    sorted(set(trigger_parents)),
                    max_parent_order + 1,
                ))
            elif degraded_flag and status[nid] == "OPERATIONAL":
                status[nid] = "DEGRADED"

        if not newly_failed:
            # Continue if early_restored still pending OR any degraded facility is burning down a finite backup timer
            has_future_restore = any(
                int(node_map[nid].get("early_restore_step", 99)) > step for nid in early_restored
            )
            if not has_future_restore and not pending_timer_countdown:
                break

        for nid, reason, parents, c_ord in newly_failed:
            status[nid] = "FAILED"
            failure_step[nid] = step
            cascade_order[nid] = c_ord
            causal_reason[nid] = reason
            causal_parents[nid] = parents
            timeline_events.append({
                "step": step,
                "hour": elapsed_h,
                "node_id": nid,
                "name": node_map[nid].get("name", nid),
                "sector": node_map[nid]["sector"],
                "event": "CASCADE_FAILURE",
                "causal_parents": parents,
                "reason": reason,
            })

    # Compute Human & Service Impact Metrics
    sector_stats: Dict[str, Dict[str, int]] = {s: {"total": 0, "failed": 0, "degraded": 0, "operational": 0} for s in SECTORS}
    failed_nodes_list: List[str] = []
    degraded_nodes_list: List[str] = []
    weighted_impact_score = 0.0
    total_possible_weight = 0.0
    sector_pop_impact: Dict[str, float] = {}
    equity_weighted_pop = 0.0

    for nid, n in node_map.items():
        sec = n["sector"]
        if sec not in sector_stats:
            sector_stats[sec] = {"total": 0, "failed": 0, "degraded": 0, "operational": 0}
        sector_stats[sec]["total"] += 1
        st = status[nid]
        crit = float(n.get("criticality_weight", SECTOR_CRITICALITY_DEFAULT.get(sec, 1.5)))
        pop = float(n.get("population_served", 0.0))
        vuln = float(n.get("vulnerability_index", 1.0))
        total_possible_weight += crit

        if st == "FAILED":
            sector_stats[sec]["failed"] += 1
            failed_nodes_list.append(nid)
            weighted_impact_score += crit
            sector_pop_impact[sec] = sector_pop_impact.get(sec, 0.0) + pop
            equity_weighted_pop += pop * vuln
        elif st == "DEGRADED":
            sector_stats[sec]["degraded"] += 1
            degraded_nodes_list.append(nid)
            weighted_impact_score += crit * 0.35
            sector_pop_impact[sec] = sector_pop_impact.get(sec, 0.0) + pop * 0.30
            equity_weighted_pop += pop * 0.30 * vuln
        else:
            sector_stats[sec]["operational"] += 1

    # Calibrated citizen exposure model using diminishing multi-sector overlap union:
    # Avoids double-counting overlapping wards/sectors when multiple substations or pumps fail together,
    # keeping single-facility outages proportional (~6-16% of city) and peak basin floods realistic (~55-86%).
    sub_tot = max(1, sector_stats.get("substation", {}).get("total", 0))
    pwr_tot = max(1, sector_stats.get("power_plant", {}).get("total", 0))
    wat_tot = max(1, sector_stats.get("water_pump", {}).get("total", 0) + sector_stats.get("water_treatment", {}).get("total", 0))
    tel_tot = max(1, sector_stats.get("telecom_tower", {}).get("total", 0))
    hosp_tot = max(1, sector_stats.get("hospital", {}).get("total", 0))
    acc_tot = max(1, sector_stats.get("road_hub", {}).get("total", 0) + sector_stats.get("bridge", {}).get("total", 0) + sector_stats.get("wastewater_drainage", {}).get("total", 0))

    def _eff_frac(sec_key: str, denom: int) -> float:
        st_d = sector_stats.get(sec_key, {})
        return min(1.0, (st_d.get("failed", 0) + 0.30 * st_d.get("degraded", 0)) / max(1, denom))

    f_power = max(_eff_frac("substation", sub_tot), 0.75 * _eff_frac("power_plant", pwr_tot))
    f_water = min(1.0, ((sector_stats.get("water_pump", {}).get("failed", 0) + sector_stats.get("water_treatment", {}).get("failed", 0)) + 0.30 * (sector_stats.get("water_pump", {}).get("degraded", 0) + sector_stats.get("water_treatment", {}).get("degraded", 0))) / wat_tot)
    f_tel = _eff_frac("telecom_tower", tel_tot)
    f_hosp = _eff_frac("hospital", hosp_tot)
    f_acc = min(1.0, sum(sector_stats.get(k, {}).get("failed", 0) + 0.25 * sector_stats.get(k, {}).get("degraded", 0) for k in ("road_hub", "bridge", "wastewater_drainage")) / acc_tot)

    city_pop_cap = float(effective_graph.get("total_population", sum(float(n.get("population_served", 0)) for n in nodes if n["sector"] == "substation") or 1_000_000))
    union_exposure = 1.0 - (
        (1.0 - 0.56 * f_power)
        * (1.0 - 0.42 * f_water)
        * (1.0 - 0.22 * f_tel)
        * (1.0 - 0.18 * f_hosp)
        * (1.0 - 0.20 * f_acc)
    )
    # Apply gentle hazard depth/rain calibration factor when direct flood/storm is active
    direct_severity = 1.0 if not failed_nodes_list else min(1.0, 0.72 + 0.28 * (len(failed_nodes_list) / max(1, len(nodes))))
    estimated_people_affected = int(round(min(city_pop_cap * 0.90, max(0.0, city_pop_cap * union_exposure * direct_severity))))
    if not failed_nodes_list and not degraded_nodes_list:
        estimated_people_affected = 0

    max_cascade_depth = max([v for v in cascade_order.values() if v >= 0], default=0)
    service_disruption_pct = round(100.0 * weighted_impact_score / max(total_possible_weight, 1e-6), 2)
    hospitals_down = sector_stats.get("hospital", {}).get("failed", 0)
    water_down_pct = round(
        100.0
        * (sector_stats.get("water_pump", {}).get("failed", 0) + sector_stats.get("water_treatment", {}).get("failed", 0))
        / max(1, sector_stats.get("water_pump", {}).get("total", 0) + sector_stats.get("water_treatment", {}).get("total", 0)),
        1,
    )
    power_down_pct = round(
        100.0
        * (sector_stats.get("substation", {}).get("failed", 0) + sector_stats.get("power_plant", {}).get("failed", 0))
        / max(1, sector_stats.get("substation", {}).get("total", 0) + sector_stats.get("power_plant", {}).get("total", 0)),
        1,
    )

    # Resilience Debt (unmet critical demand-hours across failure duration)
    resilience_debt = round(
        sum(
            float(node_map[nid].get("criticality_weight", 1.5))
            * max(1, scenario.max_steps - int(failure_step[nid] or 0))
            * scenario.step_hours
            for nid in failed_nodes_list
        ),
        1,
    )

    node_states = {
        nid: {
            "node_id": nid,
            "name": node_map[nid].get("name", nid),
            "sector": node_map[nid]["sector"],
            "status": status[nid],
            "disruption_channel": _infer_disruption_channel(
                node_map[nid]["sector"],
                status[nid],
                inundation_depth[nid],
                causal_reason[nid],
            ),
            "failure_step": failure_step[nid],
            "cascade_order": cascade_order[nid],
            "causal_reason": causal_reason[nid],
            "causal_parents": causal_parents[nid],
            "inundation_depth_m": inundation_depth[nid],
            "population_served": float(node_map[nid].get("population_served", 0.0)),
            "criticality_weight": float(node_map[nid].get("criticality_weight", 1.5)),
        }
        for nid in node_map
    }

    collapsed_nodes_list = [
        nid for nid in failed_nodes_list
        if "collapse" in causal_reason.get(nid, "").lower()
    ]
    blocked_road_nodes_list = [
        nid for nid in failed_nodes_list
        if node_map[nid]["sector"] in ("road_hub", "bridge") or "blocked" in causal_reason.get(nid, "").lower()
    ]

    summary_out = {
        "total_nodes": len(nodes),
        "failed_nodes_count": len(failed_nodes_list),
        "degraded_nodes_count": len(degraded_nodes_list),
        "operational_nodes_count": len(nodes) - len(failed_nodes_list) - len(degraded_nodes_list),
        "direct_failures_t0": len(step0_failed),
        "cascading_failures": len(failed_nodes_list) - len(step0_failed),
        "collapsed_nodes_count": len(collapsed_nodes_list),
        "collapsed_node_ids": collapsed_nodes_list,
        "blocked_road_node_ids": blocked_road_nodes_list,
        "max_cascade_depth": max_cascade_depth,
        "estimated_people_affected": estimated_people_affected,
        "equity_weighted_impact": round(equity_weighted_pop, 1),
        "service_disruption_pct": service_disruption_pct,
        "power_outage_pct": power_down_pct,
        "water_outage_pct": water_down_pct,
        "hospitals_offline": hospitals_down,
        "resilience_debt_index": resilience_debt,
        "weighted_impact_score": round(weighted_impact_score, 2),
    }

    spatial_flood = (
        None
        if stochastic
        else compute_spatial_flood_field(effective_graph, scenario, node_states, interventions=interventions)
    )
    eight_states, recovery_timeline = _build_eight_state_and_recovery(nodes, node_states, summary_out, scenario)
    if spatial_flood:
        summary_out["flooded_area_pct"] = spatial_flood.get("flooded_area_pct", 0.0)
        summary_out["flooded_roads_count"] = spatial_flood.get("flooded_roads_count", 0)

    # Spatial Zone / Corridor Explainer ("What Is Happening Where" — grounded strictly in node coordinates, elevations & flood states)
    spatial_explanations: List[Dict[str, Any]] = []
    if not stochastic and nodes:
        elevs_all = sorted(float(n.get("elevation_m", 25.0)) for n in nodes)
        e_low_cut = elevs_all[max(0, min(len(elevs_all) - 1, int(len(elevs_all) * 0.35)))]
        e_high_cut = elevs_all[max(0, min(len(elevs_all) - 1, int(len(elevs_all) * 0.72)))]
        zone_buckets = [
            ("lowland", "Lowland Areas, Riverbanks & Drains", [n for n in nodes if float(n.get("elevation_m", 25.0)) <= e_low_cut]),
            ("mid_corridor", "City Center, Malls, Bridges & Housing Colonies", [n for n in nodes if e_low_cut < float(n.get("elevation_m", 25.0)) < e_high_cut]),
            ("upland_ridge", "High Ground, Main Power Stations & Hospitals", [n for n in nodes if float(n.get("elevation_m", 25.0)) >= e_high_cut]),
        ]
        for zkey, ztitle, znodes in zone_buckets:
            if not znodes:
                continue
            z_fail = [node_states[n["node_id"]] for n in znodes if node_states[n["node_id"]]["status"] == "FAILED"]
            z_deg = [node_states[n["node_id"]] for n in znodes if node_states[n["node_id"]]["status"] == "DEGRADED"]
            z_max_d = max((float(node_states[n["node_id"]].get("inundation_depth_m", 0.0)) for n in znodes), default=0.0)
            z_pop = sum(int(s.get("population_served", 0)) for s in z_fail)
            top_names = ", ".join(s["name"] for s in z_fail[:3]) or "All facilities operating"
            first_reason = z_fail[0]["causal_reason"] if z_fail else (z_deg[0]["causal_reason"] if z_deg else "Above the flood line with safe margin")
            spatial_explanations.append({
                "zone_key": zkey,
                "zone_title": ztitle,
                "total_assets": len(znodes),
                "failed_assets": len(z_fail),
                "degraded_assets": len(z_deg),
                "max_inundation_m": round(z_max_d, 2),
                "affected_population_sum": z_pop,
                "top_impacted": top_names,
                "what_happening": (
                    f"{len(z_fail)} of {len(znodes)} facilities offline (water up to {z_max_d:.1f} m; {len(z_deg)} running on backup). Main cause: {first_reason}."
                    if (z_fail or z_deg)
                    else f"All {len(znodes)} facilities are dry and working normally."
                ),
            })

    return {
        "scenario_id": scenario.scenario_id,
        "scenario_name": scenario.name,
        "hazard_type": scenario.hazard_type,
        "is_simulated": True,
        "summary": summary_out,
        "sector_breakdown": {k: v for k, v in sector_stats.items() if v["total"] > 0},
        "node_states": node_states,
        "timeline": timeline_events,
        "spatial_flood": spatial_flood,
        "eight_state_sequence": eight_states,
        "recovery_timeline": recovery_timeline,
        "spatial_explanations": spatial_explanations,
    }


def simulate_monte_carlo(
    graph_dict: Dict[str, Any],
    scenario: HazardScenario,
    n_trials: int = 50,
    interventions: Optional[List[InterventionAction]] = None,
    seed: int = 123,
) -> Dict[str, Any]:
    """Runs N stochastic cascade trials to quantify node failure probabilities & Shannon uncertainty entropy."""
    rng = np.random.default_rng(seed)
    nodes = graph_dict.get("nodes", [])
    fail_counts = {n["node_id"]: 0 for n in nodes}
    people_arr: List[int] = []
    disruption_arr: List[float] = []
    hosp_arr: List[int] = []

    for i in range(n_trials):
        perturbed = HazardScenario(
            scenario_id=scenario.scenario_id,
            name=scenario.name,
            hazard_type=scenario.hazard_type,
            flood_water_level_m=scenario.flood_water_level_m + float(rng.normal(0.0, 0.25)) if scenario.flood_water_level_m > 0 else 0.0,
            flood_depth_surge_m=max(0.0, scenario.flood_depth_surge_m * float(rng.uniform(0.82, 1.18))),
            flood_center=scenario.flood_center,
            flood_radius_km=scenario.flood_radius_km,
            wind_gust_kmh=max(0.0, scenario.wind_gust_kmh * float(rng.uniform(0.88, 1.14))),
            rainfall_mm_24h=max(0.0, scenario.rainfall_mm_24h * float(rng.uniform(0.85, 1.18))),
            explicit_failed_nodes=list(scenario.explicit_failed_nodes),
            step_hours=scenario.step_hours,
            max_steps=scenario.max_steps,
        )
        res = simulate_cascade(graph_dict, perturbed, interventions=interventions, stochastic=True, seed=seed + i)
        for nid, st in res["node_states"].items():
            if st["status"] == "FAILED":
                fail_counts[nid] += 1
        people_arr.append(res["summary"]["estimated_people_affected"])
        disruption_arr.append(res["summary"]["service_disruption_pct"])
        hosp_arr.append(res["summary"]["hospitals_offline"])

    node_uncertainty = {}
    entropies = []
    for n in nodes:
        nid = n["node_id"]
        p = fail_counts[nid] / max(1, n_trials)
        ent = shannon_binary_entropy(p) if 0.0 < p < 1.0 else 0.0
        entropies.append(ent)
        tier = "HIGH_RISK" if p >= 0.70 else ("UNCERTAIN_BOUNDARY" if p >= 0.25 else "LOW_RISK")
        node_uncertainty[nid] = {
            "node_id": nid,
            "name": n.get("name", nid),
            "sector": n["sector"],
            "failure_probability": round(p, 4),
            "shannon_entropy": round(ent, 4),
            "uncertainty_tier": tier,
        }

    return {
        "n_trials": n_trials,
        "people_affected": {
            "mean": round(float(np.mean(people_arr)), 1),
            "std": round(float(np.std(people_arr)), 1),
            "p10": round(float(np.percentile(people_arr, 10)), 1),
            "median": round(float(np.percentile(people_arr, 50)), 1),
            "p90": round(float(np.percentile(people_arr, 90)), 1),
        },
        "service_disruption_pct": {
            "mean": round(float(np.mean(disruption_arr)), 2),
            "p10": round(float(np.percentile(disruption_arr, 10)), 2),
            "p90": round(float(np.percentile(disruption_arr, 90)), 2),
        },
        "hospitals_offline_mean": round(float(np.mean(hosp_arr)), 2),
        "mean_boundary_entropy": round(float(np.mean(entropies)), 4),
        "node_uncertainty": node_uncertainty,
    }
