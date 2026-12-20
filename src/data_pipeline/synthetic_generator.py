"""Synthetic Multi-Sector Infrastructure Graph & Ground-Truth Cascade Dataset Generator.

Generates 540 diverse city infrastructure graphs across 5 urban archetypes, simulates 8 disaster
scenarios per graph (4,320 scenarios, ~245k+ node-scenario observations, including minor-flux
borderline stress regimes and coupled outages), computes strictly non-leaking pre-simulation
graph + hazard-margin features, and writes isolated train/val/test partitions grouped strictly
by city graph ID.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Tuple

import networkx as nx
import numpy as np
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from data_pipeline.catalog import DatasetCatalogManager, DatasetEntry, sha256_file, utc_date_iso
from simulation.cascade_engine import (
    SECTORS,
    SECTOR_CRITICALITY_DEFAULT,
    HazardScenario,
    build_nx_graph,
    simulate_cascade,
)

ARCHETYPES = (
    "coastal_delta_metro",
    "river_basin_hub",
    "inland_industrial_grid",
    "polycentric_smart_corridor",
    "monsoon_vulnerable_town",
)


def _dist_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    return math.hypot((lon2 - lon1) * 104.0, (lat2 - lat1) * 111.0)


def generate_synthetic_city_graph(
    city_idx: int,
    archetype: str,
    rng: np.random.Generator,
) -> Dict[str, Any]:
    """Constructs a physically plausible multi-layer city infrastructure graph."""
    base_lon = 85.0 + float(rng.uniform(-4.0, 4.0))
    base_lat = 20.0 + float(rng.uniform(-4.0, 4.0))

    # Scale node counts by archetype
    scale = float(rng.uniform(0.85, 1.35))
    sector_counts = {
        "power_plant": max(2, int(round(2 * scale))),
        "substation": max(4, int(round(7 * scale))),
        "water_treatment": max(2, int(round(3 * scale))),
        "water_pump": max(4, int(round(6 * scale))),
        "wastewater_drainage": max(3, int(round(5 * scale))),
        "road_hub": max(5, int(round(8 * scale))),
        "bridge": max(2, int(round(4 * scale))),
        "telecom_tower": max(4, int(round(7 * scale))),
        "hospital": max(3, int(round(5 * scale))),
        "fire_station": max(2, int(round(4 * scale))),
        "fuel_logistics": max(2, int(round(3 * scale))),
    }

    is_coastal = archetype in ("coastal_delta_metro", "monsoon_vulnerable_town")
    is_smart = archetype == "polycentric_smart_corridor"
    nodes: List[Dict[str, Any]] = []
    by_sector: Dict[str, List[Dict[str, Any]]] = {s: [] for s in SECTORS}

    # City elevation gradient + river channel depression
    river_lat = base_lat + float(rng.uniform(-0.03, 0.03))
    total_pop = float(rng.integers(350_000, 1_800_000))

    for sec, count in sector_counts.items():
        for i in range(count):
            lon = base_lon + float(rng.normal(0.0, 0.055))
            lat = base_lat + float(rng.normal(0.0, 0.055))
            river_dist = abs(lat - river_lat)
            if sec == "bridge":
                lat = river_lat + float(rng.normal(0.0, 0.004))
                river_dist = abs(lat - river_lat)

            base_elev = 14.0 if is_coastal else 34.0
            elev = max(3.0, base_elev + river_dist * 240.0 + float(rng.normal(0.0, 6.0)))
            if sec in ("water_pump", "wastewater_drainage", "bridge"):
                elev = max(2.5, elev - 5.5)

            flood_susc = float(np.clip(1.0 - (elev - 4.0) / 48.0 + (0.25 if river_dist < 0.015 else 0.0), 0.05, 0.96))
            flood_wall = float(rng.uniform(0.6, 1.8) if is_smart else rng.uniform(0.15, 0.95))
            if sec in ("hospital", "power_plant"):
                flood_wall += 0.5

            backup_h = 0.0
            if sec == "hospital":
                backup_h = float(rng.choice([4.0, 6.0, 8.0, 12.0, 24.0], p=[0.15, 0.30, 0.25, 0.20, 0.10]))
            elif sec in ("telecom_tower", "fire_station"):
                backup_h = float(rng.choice([2.0, 4.0, 6.0, 8.0], p=[0.25, 0.35, 0.25, 0.15]))
            elif sec in ("water_treatment", "substation"):
                backup_h = float(rng.choice([0.0, 2.0, 4.0], p=[0.45, 0.35, 0.20]))
            elif sec == "water_pump":
                backup_h = float(rng.choice([0.0, 2.0], p=[0.75, 0.25]))

            wind_tol = float(rng.uniform(140.0, 195.0) if sec in ("hospital", "power_plant", "water_treatment") else rng.uniform(95.0, 155.0))
            if sec == "telecom_tower":
                wind_tol = float(rng.uniform(92.0, 145.0))

            pop_served = 0.0
            if sec == "substation":
                pop_served = total_pop / count * float(rng.uniform(0.7, 1.3))
            elif sec in ("water_pump", "telecom_tower"):
                pop_served = total_pop / count * float(rng.uniform(0.6, 1.25))
            elif sec == "hospital":
                pop_served = total_pop / count * float(rng.uniform(0.4, 0.9))
            elif sec in ("power_plant", "water_treatment"):
                pop_served = total_pop / count * float(rng.uniform(0.8, 1.2))
            else:
                pop_served = float(rng.uniform(12_000, 65_000))

            nid = f"c{city_idx:03d}_{sec[:4]}_{i:02d}"
            node_rec = {
                "node_id": nid,
                "name": f"{sec.replace('_', ' ').title()} #{i+1}",
                "sector": sec,
                "lon": round(lon, 6),
                "lat": round(lat, 6),
                "elevation_m": round(elev, 2),
                "flood_susceptibility": round(flood_susc, 3),
                "flood_wall_m": round(flood_wall, 2),
                "flood_tolerance_m": round(float(rng.uniform(0.30, 0.65)), 2),
                "wind_tolerance_kmh": round(wind_tol, 1),
                "backup_power_hours": round(backup_h, 1),
                "redundancy_level": round(float(rng.uniform(0.45, 0.85) if is_smart else rng.uniform(0.10, 0.55)), 2),
                "population_served": round(pop_served, 0),
                "criticality_weight": round(SECTOR_CRITICALITY_DEFAULT[sec] * float(rng.uniform(0.85, 1.2)), 2),
                "vulnerability_index": round(float(rng.uniform(0.8, 1.55)), 2),
                "provenance": "SYNTHETIC_CITY_NODE",
            }
            nodes.append(node_rec)
            by_sector[sec].append(node_rec)

    # Wire physically realistic cross-sector dependencies (nearest spatial + optional redundant parent)
    edges: List[Dict[str, Any]] = []
    edge_counter = 0

    def connect_nearest(
        src_list: List[Dict[str, Any]],
        tgt: Dict[str, Any],
        dep_type: str,
        k: int = 1,
        weight: float = 0.9,
        redundant_if_multi: bool = True,
    ) -> None:
        nonlocal edge_counter
        if not src_list:
            return
        ranked = sorted(
            src_list,
            key=lambda s: _dist_km(s["lon"], s["lat"], tgt["lon"], tgt["lat"]),
        )
        chosen = ranked[: min(k, len(ranked))]
        for s in chosen:
            if s["node_id"] == tgt["node_id"]:
                continue
            edge_counter += 1
            edges.append({
                "edge_id": f"e{city_idx:03d}_{edge_counter:04d}",
                "source": s["node_id"],
                "target": tgt["node_id"],
                "dependency_type": dep_type,
                "weight": round(weight / max(1, len(chosen) * 0.7) if len(chosen) > 1 else weight, 3),
                "is_redundant_path": redundant_if_multi and len(chosen) > 1,
                "provenance": "SYNTHETIC_GENERATED_LINK",
            })

    # Power Plant -> Substation (some substations have redundant plant feeds)
    for sub in by_sector["substation"]:
        k = 2 if (is_smart or rng.random() < 0.38) else 1
        connect_nearest(by_sector["power_plant"], sub, "POWER_SUPPLY", k=k, weight=0.95)

    # Substation -> Water Treatment, Water Pumps, Telecom, Hospitals, Fire, Fuel, Drainage
    for sec, dep_w, p_red in [
        ("water_treatment", 0.95, 0.45),
        ("water_pump", 0.95, 0.20),
        ("telecom_tower", 0.90, 0.30),
        ("hospital", 0.95, 0.50),
        ("fire_station", 0.85, 0.30),
        ("fuel_logistics", 0.85, 0.25),
        ("wastewater_drainage", 0.90, 0.20),
    ]:
        for tgt in by_sector[sec]:
            k = 2 if (is_smart or rng.random() < p_red) else 1
            connect_nearest(by_sector["substation"], tgt, "POWER_SUPPLY", k=k, weight=dep_w)

    # Water Treatment -> Water Pumps -> Hospitals / Fire Stations / Power Plants (cooling!)
    for wp in by_sector["water_pump"]:
        connect_nearest(by_sector["water_treatment"], wp, "WATER_SUPPLY", k=1, weight=0.92)
    for h in by_sector["hospital"]:
        connect_nearest(by_sector["water_pump"], h, "WATER_SUPPLY", k=2 if rng.random() < 0.35 else 1, weight=0.90)
        connect_nearest(by_sector["fuel_logistics"], h, "FUEL_BACKUP", k=1, weight=0.80)
        connect_nearest(by_sector["road_hub"] + by_sector["bridge"], h, "TRANSPORT_ACCESS", k=2 if rng.random() < 0.4 else 1, weight=0.85)
    for fs in by_sector["fire_station"]:
        connect_nearest(by_sector["water_pump"], fs, "WATER_SUPPLY", k=1, weight=0.85)
        connect_nearest(by_sector["telecom_tower"], fs, "TELECOM_CONTROL", k=1, weight=0.80)
    for pp_node in by_sector["power_plant"]:
        connect_nearest(by_sector["water_treatment"], pp_node, "WATER_SUPPLY", k=1, weight=0.75)

    # Drainage Protection -> low-lying substations, hospitals, road hubs
    for tgt in by_sector["substation"] + by_sector["road_hub"] + by_sector["hospital"]:
        if tgt["flood_susceptibility"] > 0.48:
            connect_nearest(by_sector["wastewater_drainage"], tgt, "DRAINAGE_PROTECTION", k=1, weight=0.82)

    # Telecom control -> Substations & Water Treatment (SCADA)
    for tgt in by_sector["substation"] + by_sector["water_treatment"]:
        if rng.random() < 0.55:
            connect_nearest(by_sector["telecom_tower"], tgt, "TELECOM_CONTROL", k=1, weight=0.78)

    # Bridge -> Road Hub transport access & Fuel Logistics
    for rh in by_sector["road_hub"]:
        if rng.random() < 0.55:
            connect_nearest(by_sector["bridge"], rh, "TRANSPORT_ACCESS", k=1, weight=0.85)
    for fl in by_sector["fuel_logistics"]:
        connect_nearest(by_sector["road_hub"], fl, "TRANSPORT_ACCESS", k=1, weight=0.82)

    return {
        "graph_id": f"synth_city_{city_idx:03d}",
        "archetype": archetype,
        "city_center": [round(base_lon, 5), round(base_lat, 5)],
        "total_population": round(total_pop, 0),
        "provenance": "SYNTHETIC_DATA",
        "nodes": nodes,
        "edges": edges,
    }


def build_scenarios_for_city(graph_dict: Dict[str, Any], rng: np.random.Generator) -> List[HazardScenario]:
    nodes = graph_dict["nodes"]
    gid = graph_dict["graph_id"]
    lons = [n["lon"] for n in nodes]
    lats = [n["lat"] for n in nodes]
    elevs = [n["elevation_m"] for n in nodes]
    cx, cy = float(np.mean(lons)), float(np.mean(lats))
    p15_elev = float(np.percentile(elevs, 15))
    p25_elev = float(np.percentile(elevs, 25))
    p45_elev = float(np.percentile(elevs, 45))

    subs = [n["node_id"] for n in nodes if n["sector"] in ("substation", "power_plant")]
    water = [n["node_id"] for n in nodes if n["sector"] in ("water_treatment", "water_pump")]
    telecoms = [n["node_id"] for n in nodes if n["sector"] in ("telecom_tower", "bridge", "fuel_logistics")]
    all_ids = [n["node_id"] for n in nodes]

    scenarios = [
        # 1. Localized urban flood
        HazardScenario(
            scenario_id=f"{gid}_flood_mod",
            name="Localized Monsoon Flood",
            hazard_type="flood",
            flood_water_level_m=p25_elev + float(rng.uniform(0.8, 1.8)),
            flood_depth_surge_m=float(rng.uniform(0.8, 1.6)),
            flood_center=(cx + float(rng.uniform(-0.04, 0.04)), cy + float(rng.uniform(-0.04, 0.04))),
            flood_radius_km=float(rng.uniform(4.5, 9.0)),
            rainfall_mm_24h=float(rng.uniform(140.0, 240.0)),
            wind_gust_kmh=float(rng.uniform(45.0, 75.0)),
        ),
        # 2. Severe basin flood
        HazardScenario(
            scenario_id=f"{gid}_flood_sev",
            name="Severe River Basin Flood",
            hazard_type="flood",
            flood_water_level_m=p45_elev + float(rng.uniform(1.2, 2.8)),
            flood_depth_surge_m=float(rng.uniform(1.5, 2.9)),
            flood_center=(cx, cy),
            flood_radius_km=float(rng.uniform(9.0, 16.0)),
            rainfall_mm_24h=float(rng.uniform(210.0, 360.0)),
            wind_gust_kmh=float(rng.uniform(60.0, 95.0)),
        ),
        # 3. Cyclone storm (high winds + moderate rainfall)
        HazardScenario(
            scenario_id=f"{gid}_cyclone",
            name="Severe Cyclone Gust & Surge",
            hazard_type="cyclone",
            flood_depth_surge_m=float(rng.uniform(0.5, 1.5)),
            flood_center=(cx, cy),
            flood_radius_km=14.0,
            rainfall_mm_24h=float(rng.uniform(160.0, 310.0)),
            wind_gust_kmh=float(rng.uniform(118.0, 175.0)),
        ),
        # 4. Grid Substation Contingency (targeted N-k power failure)
        HazardScenario(
            scenario_id=f"{gid}_grid",
            name="Multi-Substation Grid Failure",
            hazard_type="grid_failure",
            explicit_failed_nodes=list(rng.choice(subs, size=min(len(subs), int(rng.integers(1, 4))), replace=False)),
            rainfall_mm_24h=25.0,
            wind_gust_kmh=40.0,
        ),
        # 5. Compound Flood + Water/Grid Disruption
        HazardScenario(
            scenario_id=f"{gid}_compound",
            name="Compound Flood + Infrastructure Outage",
            hazard_type="compound",
            flood_water_level_m=p25_elev + float(rng.uniform(1.0, 2.2)),
            flood_depth_surge_m=float(rng.uniform(1.1, 2.2)),
            flood_center=(cx + float(rng.uniform(-0.03, 0.03)), cy + float(rng.uniform(-0.03, 0.03))),
            flood_radius_km=float(rng.uniform(6.0, 12.0)),
            rainfall_mm_24h=float(rng.uniform(180.0, 290.0)),
            wind_gust_kmh=float(rng.uniform(95.0, 145.0)),
            explicit_failed_nodes=list(rng.choice(subs + water, size=min(len(subs + water), int(rng.integers(1, 3))), replace=False)),
        ),
        # 6. Targeted Critical Node Stress
        HazardScenario(
            scenario_id=f"{gid}_targeted",
            name="Random Multi-Node Disruption",
            hazard_type="custom_outage",
            explicit_failed_nodes=list(rng.choice(all_ids, size=min(len(all_ids), int(rng.integers(2, 5))), replace=False)),
            rainfall_mm_24h=float(rng.uniform(15.0, 110.0)),
            wind_gust_kmh=float(rng.uniform(35.0, 105.0)),
        ),
        # 7. Borderline Minor-Flux Storm & Surge (teaches discrimination around minor threshold shifts)
        HazardScenario(
            scenario_id=f"{gid}_minor_flux",
            name="Borderline Minor-Flux Storm & Surge",
            hazard_type="flood",
            flood_water_level_m=p15_elev + float(rng.uniform(0.15, 0.75)),
            flood_depth_surge_m=float(rng.uniform(0.25, 0.85)),
            flood_center=(cx + float(rng.uniform(-0.05, 0.05)), cy + float(rng.uniform(-0.05, 0.05))),
            flood_radius_km=float(rng.uniform(3.5, 7.5)),
            rainfall_mm_24h=float(rng.uniform(85.0, 155.0)),
            wind_gust_kmh=float(rng.uniform(72.0, 118.0)),
        ),
        # 8. Substation + Telecom/Bridge Coupled Outage
        HazardScenario(
            scenario_id=f"{gid}_sub_telecom",
            name="Substation + Telecom & Transport Coupled Outage",
            hazard_type="compound",
            explicit_failed_nodes=(
                list(rng.choice(subs, size=1, replace=False))
                + (list(rng.choice(telecoms, size=1, replace=False)) if telecoms else [])
            ),
            flood_depth_surge_m=float(rng.uniform(0.1, 0.6)),
            flood_center=(cx, cy),
            flood_radius_km=float(rng.uniform(4.0, 8.5)),
            rainfall_mm_24h=float(rng.uniform(55.0, 130.0)),
            wind_gust_kmh=float(rng.uniform(55.0, 98.0)),
        ),
    ]
    return scenarios


def extract_pre_simulation_features(
    graph_dict: Dict[str, Any],
    scenario: HazardScenario,
    sim_result: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Extracts strictly non-leaking pre-simulation node features paired with ground-truth
    simulation labels. Only t=0 hazard exposure and static topological distances are used as inputs!
    """
    from simulation.cascade_engine import _evaluate_initial_hazard

    nodes = graph_dict["nodes"]
    edges = graph_dict["edges"]
    node_map = {n["node_id"]: n for n in nodes}

    g = build_nx_graph(graph_dict)
    dg = nx.DiGraph()
    for n in nodes:
        dg.add_node(n["node_id"])
    for u, v in g.edges():
        dg.add_edge(u, v)

    betweenness = nx.betweenness_centrality(dg)
    pagerank = nx.pagerank(dg, alpha=0.85)

    # Pre-sim incoming edge stats
    incoming_by_tgt: Dict[str, List[Dict[str, Any]]] = {n["node_id"]: [] for n in nodes}
    for e in edges:
        if e["target"] in incoming_by_tgt and e["source"] in node_map:
            incoming_by_tgt[e["target"]].append(e)

    # t=0 direct exposure (strictly pre-cascade, computed directly from hazard trigger!)
    t0_failed: set[str] = set()
    t0_inundation: Dict[str, float] = {}
    for n in nodes:
        nid = n["node_id"]
        failed, _, depth_m = _evaluate_initial_hazard(n, scenario)
        t0_inundation[nid] = depth_m
        if failed:
            t0_failed.add(nid)

    t0_ratio = len(t0_failed) / max(1, len(nodes))

    # Shortest directed topological hop distance from any t=0 failed node
    min_hop_from_t0: Dict[str, int] = {n["node_id"]: 99 for n in nodes}
    for src in t0_failed:
        lengths = nx.single_source_shortest_path_length(dg, src, cutoff=6)
        for tgt, dist in lengths.items():
            if dist < min_hop_from_t0[tgt]:
                min_hop_from_t0[tgt] = dist

    # Leak-free 5-hop topological message-passing cascade-risk prior (purely from graph topology & t=0 exposure)
    scen_duration_h = float(getattr(scenario, "step_hours", 2.0) * getattr(scenario, "max_steps", 8))
    topo_r: Dict[str, float] = {nid: (1.0 if nid in t0_failed else 0.0) for nid in node_map}
    spof_reach: Dict[str, float] = {nid: (1.0 if nid in t0_failed else 0.0) for nid in node_map}
    for _hop_i in range(5):
        next_r = dict(topo_r)
        next_spof = dict(spof_reach)
        for nid, inc_list in incoming_by_tgt.items():
            if nid in t0_failed or not inc_list:
                continue
            nd = node_map[nid]
            bkp_h = float(nd.get("backup_power_hours", 0.0))
            red_lvl = float(nd.get("redundancy_level", 0.2))
            burn_mult = 1.0 if scen_duration_h > (bkp_h + 0.5) else 0.28
            pow_e = [e for e in inc_list if e.get("dependency_type") == "POWER_SUPPLY"]
            wat_e = [e for e in inc_list if e.get("dependency_type") == "WATER_SUPPLY"]
            pow_all_down = all(topo_r.get(e["source"], 0.0) >= 0.55 for e in pow_e) if pow_e else False
            stress = 0.0
            spof_hit = 0.0
            for e in inc_list:
                src_r = topo_r.get(e["source"], 0.0)
                if src_r <= 0.05:
                    continue
                dt = e.get("dependency_type", "POWER_SUPPLY")
                ew = float(e.get("weight", 0.85))
                if dt == "POWER_SUPPLY":
                    eff = (1.0 if (pow_all_down or len(pow_e) == 1) else 0.35) * burn_mult
                elif dt == "WATER_SUPPLY":
                    wat_all_down = all(topo_r.get(we["source"], 0.0) >= 0.55 for we in wat_e) if wat_e else False
                    nfpa_buf = 0.25 if (nd.get("sector") == "hospital" and scen_duration_h <= 6.0) else 1.0
                    eff = (1.0 if (wat_all_down or len(wat_e) == 1) else 0.4) * nfpa_buf
                else:
                    eff = 0.65 * (1.0 - 0.35 * red_lvl)
                if e.get("is_redundant_path"):
                    eff *= 0.45
                contrib = src_r * ew * eff
                stress = max(stress, contrib)
                if not e.get("is_redundant_path"):
                    spof_hit += spof_reach.get(e["source"], 0.0) * ew
            next_r[nid] = min(1.0, max(topo_r[nid], stress))
            next_spof[nid] = min(5.0, max(spof_reach[nid], spof_hit))
        topo_r = next_r
        spof_reach = next_spof

    node_rows: List[Dict[str, Any]] = []
    node_states = sim_result["node_states"]
    hydro_headrooms_live: List[float] = []
    borderline_cnt = 0

    for n in nodes:
        nid = n["node_id"]
        inc = incoming_by_tgt[nid]
        pow_inc = [e for e in inc if e.get("dependency_type") == "POWER_SUPPLY"]
        wat_inc = [e for e in inc if e.get("dependency_type") == "WATER_SUPPLY"]
        tel_inc = [e for e in inc if e.get("dependency_type") == "TELECOM_CONTROL"]
        drn_inc = [e for e in inc if e.get("dependency_type") == "DRAINAGE_PROTECTION"]
        trn_inc = [e for e in inc if e.get("dependency_type") == "TRANSPORT_ACCESS"]
        parents = [e["source"] for e in inc]

        t0_parents_1hop = sum(1 for p in parents if p in t0_failed)
        t0_pow_frac = sum(1 for e in pow_inc if e["source"] in t0_failed) / max(1, len(pow_inc)) if pow_inc else 0.0
        t0_wat_frac = sum(1 for e in wat_inc if e["source"] in t0_failed) / max(1, len(wat_inc)) if wat_inc else 0.0
        t0_tel_frac = sum(1 for e in tel_inc if e["source"] in t0_failed) / max(1, len(tel_inc)) if tel_inc else 0.0
        t0_drn_frac = sum(1 for e in drn_inc if e["source"] in t0_failed) / max(1, len(drn_inc)) if drn_inc else 0.0
        t0_trn_frac = sum(1 for e in trn_inc if e["source"] in t0_failed) / max(1, len(trn_inc)) if trn_inc else 0.0

        # Pre-sim safety headrooms & local neighborhood density (minor-flux sensitivity markers)
        hydro_headroom = round(float(n["flood_tolerance_m"]) - float(t0_inundation[nid]), 4)
        eff_wind = float(scenario.wind_gust_kmh) * (0.85 + 0.25 * (1.0 - float(n.get("redundancy_level", 0.3))))
        wind_headroom = round(float(n["wind_tolerance_kmh"]) - eff_wind, 2)
        mean_in_w = float(np.mean([float(e.get("weight", 0.85)) for e in inc])) if inc else 0.0
        n_lon, n_lat = float(n.get("lon", 0.0)), float(n.get("lat", 0.0))
        spatial_1km = sum(
            1
            for m in nodes
            if m["node_id"] != nid and _dist_km(n_lon, n_lat, float(m.get("lon", 0.0)), float(m.get("lat", 0.0))) <= 1.25
        )
        hydro_headrooms_live.append(hydro_headroom)
        if nid not in t0_failed and (0.0 <= hydro_headroom < 0.35 or 0.0 <= wind_headroom < 18.0 or (t0_parents_1hop > 0 and float(n["backup_power_hours"]) <= 12.0)):
            borderline_cnt += 1

        # 2-hop ancestor t0 count
        anc_2hop = set(parents)
        for p in parents:
            for e2 in incoming_by_tgt.get(p, []):
                anc_2hop.add(e2["source"])
        t0_anc_2hop = sum(1 for a in anc_2hop if a in t0_failed)

        up_flood = float(np.mean([node_map[p]["flood_susceptibility"] for p in parents])) if parents else float(n["flood_susceptibility"])
        up_elev = float(np.min([node_map[p]["elevation_m"] for p in parents])) if parents else float(n["elevation_m"])

        st = node_states[nid]
        will_fail = 1 if st["status"] == "FAILED" else 0
        f_step = int(st["failure_step"]) if st["failure_step"] is not None else -1
        cascade_only_fail = 1 if (will_fail == 1 and nid not in t0_failed) else 0

        row = {
            "graph_id": graph_dict["graph_id"],
            "archetype": graph_dict.get("archetype", "urban_corridor"),
            "scenario_id": scenario.scenario_id,
            "hazard_type": scenario.hazard_type,
            "node_id": nid,
            "sector": n["sector"],
            # Static node features
            "elevation_m": float(n["elevation_m"]),
            "flood_susceptibility": float(n["flood_susceptibility"]),
            "flood_wall_m": float(n["flood_wall_m"]),
            "flood_tolerance_m": float(n["flood_tolerance_m"]),
            "wind_tolerance_kmh": float(n["wind_tolerance_kmh"]),
            "backup_power_hours": float(n["backup_power_hours"]),
            "redundancy_level": float(n["redundancy_level"]),
            "population_served": float(n["population_served"]),
            "criticality_weight": float(n["criticality_weight"]),
            "vulnerability_index": float(n["vulnerability_index"]),
            # Static topology features
            "in_degree": int(dg.in_degree(nid)),
            "out_degree": int(dg.out_degree(nid)),
            "betweenness": round(float(betweenness.get(nid, 0.0)), 6),
            "pagerank": round(float(pagerank.get(nid, 0.0)), 6),
            "power_parent_count": len(pow_inc),
            "water_parent_count": len(wat_inc),
            "has_redundant_power": int(len(pow_inc) > 1),
            "upstream_avg_flood_susc": round(up_flood, 4),
            "upstream_min_elevation_m": round(up_elev, 2),
            "graph_node_count": len(nodes),
            "graph_edge_count": len(edges),
            # Pre-sim hazard exposure & topological proximity to t=0 failures
            "scenario_rainfall_mm": float(scenario.rainfall_mm_24h),
            "scenario_wind_kmh": float(scenario.wind_gust_kmh),
            "scenario_flood_surge_m": float(scenario.flood_depth_surge_m),
            "scenario_t0_failure_ratio": round(t0_ratio, 4),
            "direct_inundation_m": float(t0_inundation[nid]),
            "direct_wind_excess_kmh": round(max(0.0, scenario.wind_gust_kmh - float(n["wind_tolerance_kmh"])), 2),
            "is_direct_t0_failure": int(nid in t0_failed),
            "min_hop_dist_to_t0": int(min_hop_from_t0[nid]),
            "t0_parents_1hop": t0_parents_1hop,
            "t0_ancestors_2hop": t0_anc_2hop,
            "t0_power_parents_frac": round(t0_pow_frac, 4),
            "t0_water_parents_frac": round(t0_wat_frac, 4),
            # New non-leaking minor-flux & cross-sector topological margin features
            "t0_telecom_parents_frac": round(t0_tel_frac, 4),
            "t0_drainage_parents_frac": round(t0_drn_frac, 4),
            "t0_transport_parents_frac": round(t0_trn_frac, 4),
            "hydro_headroom_m": hydro_headroom,
            "wind_headroom_kmh": wind_headroom,
            "mean_in_edge_weight": round(mean_in_w, 4),
            "spatial_density_1km": int(spatial_1km),
            "topo_risk_5hop": round(float(topo_r[nid]), 4),
            "spof_power_reach": round(float(spof_reach[nid]), 4),
            "scenario_duration_h": round(scen_duration_h, 2),
            # Ground-truth simulation labels
            "label_will_fail": will_fail,
            "label_cascade_fail": cascade_only_fail,
            "label_failure_step": f_step,
        }
        node_rows.append(row)

    summ = sim_result["summary"]
    scen_row = {
        "graph_id": graph_dict["graph_id"],
        "archetype": graph_dict.get("archetype", "urban_corridor"),
        "scenario_id": scenario.scenario_id,
        "hazard_type": scenario.hazard_type,
        "total_nodes": len(nodes),
        "total_edges": len(edges),
        "total_population": float(graph_dict.get("total_population", 1_000_000)),
        "mean_elevation_m": round(float(np.mean([n["elevation_m"] for n in nodes])), 2),
        "mean_backup_hours": round(float(np.mean([n["backup_power_hours"] for n in nodes])), 2),
        "mean_redundancy": round(float(np.mean([n["redundancy_level"] for n in nodes])), 3),
        "scenario_rainfall_mm": float(scenario.rainfall_mm_24h),
        "scenario_wind_kmh": float(scenario.wind_gust_kmh),
        "scenario_flood_surge_m": float(scenario.flood_depth_surge_m),
        "t0_failures_count": len(t0_failed),
        "t0_failure_ratio": round(t0_ratio, 4),
        "t0_substation_failures": sum(1 for nid in t0_failed if node_map[nid]["sector"] in ("substation", "power_plant")),
        "t0_water_failures": sum(1 for nid in t0_failed if node_map[nid]["sector"] in ("water_treatment", "water_pump")),
        "t0_population_direct": float(sum(node_map[nid]["population_served"] for nid in t0_failed)),
        "mean_hydro_headroom_m": round(float(np.mean(hydro_headrooms_live)), 4),
        "borderline_node_count": int(borderline_cnt),
        # Ground-truth simulation labels
        "label_total_failed": summ["failed_nodes_count"],
        "label_cascading_failures": summ["cascading_failures"],
        "label_people_affected": summ["estimated_people_affected"],
        "label_service_disruption_pct": summ["service_disruption_pct"],
        "label_hospitals_offline": summ["hospitals_offline"],
        "label_max_cascade_depth": summ["max_cascade_depth"],
        "label_resilience_debt": summ["resilience_debt_index"],
    }
    return node_rows, scen_row


def generate_full_synthetic_ecosystem(n_cities: int = 540, seed: int = 2026) -> Dict[str, Any]:
    """Generates isolated train/val/test synthetic city graphs & cascade simulation datasets."""
    rng = np.random.default_rng(seed)
    synth_dir = PROJECT_ROOT / "data" / "synthetic"
    train_dir = PROJECT_ROOT / "data" / "training"
    val_dir = PROJECT_ROOT / "data" / "validation"
    test_dir = PROJECT_ROOT / "data" / "testing"
    for d in (synth_dir, train_dir, val_dir, test_dir):
        d.mkdir(parents=True, exist_ok=True)

    # Split strictly by city graph ID (~68% train / ~16% val / ~16% locked test)
    n_train = int(round(n_cities * 0.68))  # 367
    n_val = int(round(n_cities * 0.16))    # 86
    # remaining = test (87)

    graphs_jsonl = synth_dir / "synthetic_city_graphs.jsonl"
    splits_rows: Dict[str, List[Dict[str, Any]]] = {"train": [], "val": [], "test": []}
    scen_splits: Dict[str, List[Dict[str, Any]]] = {"train": [], "val": [], "test": []}
    graph_split_map: Dict[str, str] = {}

    with graphs_jsonl.open("w", encoding="utf-8") as gf:
        for idx in range(n_cities):
            arch = ARCHETYPES[idx % len(ARCHETYPES)]
            city_graph = generate_synthetic_city_graph(idx, arch, rng)
            split = "train" if idx < n_train else ("val" if idx < n_train + n_val else "test")
            city_graph["split"] = split
            graph_split_map[city_graph["graph_id"]] = split
            gf.write(json.dumps(city_graph) + "\n")

            for scen in build_scenarios_for_city(city_graph, rng):
                sim = simulate_cascade(city_graph, scen)
                n_rows, s_row = extract_pre_simulation_features(city_graph, scen, sim)
                splits_rows[split].extend(n_rows)
                scen_splits[split].append(s_row)

            if (idx + 1) % 60 == 0:
                print(f"[SYNTH] Generated {idx + 1}/{n_cities} city graphs...", flush=True)

    split_paths = {
        "train": (train_dir / "cascade_nodes_train.csv", train_dir / "cascade_scenarios_train.csv"),
        "val": (val_dir / "cascade_nodes_val.csv", val_dir / "cascade_scenarios_val.csv"),
        "test": (test_dir / "cascade_nodes_test.csv", test_dir / "cascade_scenarios_test.csv"),
    }

    stats: Dict[str, Any] = {"n_cities": n_cities, "splits": {}}
    for sp, (n_path, s_path) in split_paths.items():
        df_n = pd.DataFrame(splits_rows[sp])
        df_s = pd.DataFrame(scen_splits[sp])
        df_n.to_csv(n_path, index=False)
        df_s.to_csv(s_path, index=False)
        stats["splits"][sp] = {
            "graphs": len(set(df_n["graph_id"])),
            "scenarios": len(df_s),
            "node_examples": len(df_n),
            "positive_fail_rate": round(float(df_n["label_will_fail"].mean()), 4),
            "cascade_only_rate": round(float(df_n["label_cascade_fail"].mean()), 4),
        }

    # Verify zero graph leakage across splits
    tr_g = set(pd.read_csv(split_paths["train"][0], usecols=["graph_id"])["graph_id"])
    va_g = set(pd.read_csv(split_paths["val"][0], usecols=["graph_id"])["graph_id"])
    te_g = set(pd.read_csv(split_paths["test"][0], usecols=["graph_id"])["graph_id"])
    assert len(tr_g & va_g) == 0 and len(tr_g & te_g) == 0 and len(va_g & te_g) == 0, "Graph leakage detected!"
    stats["zero_graph_leakage_verified"] = True

    (synth_dir / "synthetic_generation_summary.json").write_text(json.dumps(stats, indent=2), encoding="utf-8")
    print("[SYNTH DONE]", json.dumps(stats, indent=2))

    # Register in dataset catalog
    catalog = DatasetCatalogManager(PROJECT_ROOT, shard_name="synthetic")
    dl_date = utc_date_iso()
    catalog.register(
        DatasetEntry(
            dataset_id="synthetic_city_graphs_420",
            exact_name=f"CASCADETWIN Synthetic Multi-Sector City Graphs ({n_cities} Topologies)",
            category="SYNTHETIC_DATA",
            source="CASCADETWIN Synthetic Infrastructure Generator",
            download_url="local://src/data_pipeline/synthetic_generator.py",
            publisher="S.A.R.A.T.H.I / CASCADETWIN Engineering",
            license="Project Internal (MIT-equivalent)",
            download_date=dl_date,
            geographic_coverage="Synthetic multi-archetype city configurations (5 urban topologies)",
            temporal_coverage="8 synthetic multi-step scenarios per city (incl. minor-flux & coupled outages)",
            resolution="Node & typed cross-sector edge level (11 sectors, 6 dependency types)",
            units="elevation (m), backup (h), population, criticality weight, hydro/wind headroom",
            file_format="JSONL",
            local_path=graphs_jsonl.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=graphs_jsonl.stat().st_size,
            sha256=sha256_file(graphs_jsonl),
            description=f"{n_cities} diverse synthetic city graphs with explicit power, water, drainage, transport, telecom, healthcare, emergency, and fuel layers plus borderline minor-flux stress regimes.",
            quality_limitations="Synthetic network topologies; strictly isolated by city ID across train/validation/test partitions.",
            processing_history="Generated deterministically with seed=2026 across 5 urban resilience archetypes.",
            intended_use="Training and evaluating ML/GNN failure propagation and impact prediction models on unseen graph topologies.",
            record_count=n_cities,
            extra_metadata=stats,
        )
    )
    for sp, (n_path, s_path) in split_paths.items():
        catalog.register(
            DatasetEntry(
                dataset_id=f"simulation_labels_{sp}",
                exact_name=f"Cascade Simulation Ground-Truth Dataset ({sp.upper()} Split)",
                category="SIMULATION_GENERATED_LABELS",
                source="CASCADETWIN Deterministic Cascade Engine",
                download_url="local://src/simulation/cascade_engine.py",
                publisher="S.A.R.A.T.H.I / CASCADETWIN",
                license="Project Internal",
                download_date=dl_date,
                geographic_coverage=f"Isolated {sp} city graphs ({stats['splits'][sp]['graphs']} cities)",
                temporal_coverage="8 hazard scenarios per city (8 simulation steps)",
                resolution="Node-scenario & scenario-aggregate",
                units="binary failure, step index, population impacted, disruption %",
                file_format="CSV",
                local_path=n_path.relative_to(PROJECT_ROOT).as_posix(),
                file_size_bytes=n_path.stat().st_size,
                sha256=sha256_file(n_path),
                description=f"{stats['splits'][sp]['node_examples']:,} labeled node-scenario instances across {stats['splits'][sp]['scenarios']} scenarios with strictly pre-simulation input features.",
                quality_limitations="Labels reflect causal simulator rules; zero graph overlap with other splits verified.",
                processing_history="Simulated via simulate_cascade() and feature-extracted with leak-free t=0 hazard + topological features.",
                intended_use=f"Supervised ML/GNN {sp} partition.",
                record_count=stats["splits"][sp]["node_examples"],
            )
        )
    catalog.save()
    return stats


if __name__ == "__main__":
    generate_full_synthetic_ecosystem()
