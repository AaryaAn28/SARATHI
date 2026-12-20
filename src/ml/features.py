"""Lightweight Pure-NumPy/Pandas Pre-Simulation Feature Engineering (Zero PyTorch Import Overhead)."""

from __future__ import annotations

from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

from simulation.cascade_engine import SECTORS

NUMERIC_NODE_FEATURES = [
    "elevation_m",
    "flood_susceptibility",
    "flood_wall_m",
    "flood_tolerance_m",
    "wind_tolerance_kmh",
    "backup_power_hours",
    "redundancy_level",
    "population_served",
    "criticality_weight",
    "vulnerability_index",
    "in_degree",
    "out_degree",
    "betweenness",
    "pagerank",
    "power_parent_count",
    "water_parent_count",
    "has_redundant_power",
    "upstream_avg_flood_susc",
    "upstream_min_elevation_m",
    "graph_node_count",
    "graph_edge_count",
    "scenario_rainfall_mm",
    "scenario_wind_kmh",
    "scenario_flood_surge_m",
    "scenario_t0_failure_ratio",
    "direct_inundation_m",
    "direct_wind_excess_kmh",
    "is_direct_t0_failure",
    "min_hop_dist_to_t0",
    "t0_parents_1hop",
    "t0_ancestors_2hop",
    "t0_power_parents_frac",
    "t0_water_parents_frac",
]

SCENARIO_FEATURES = [
    "total_nodes",
    "total_edges",
    "total_population",
    "mean_elevation_m",
    "mean_backup_hours",
    "mean_redundancy",
    "scenario_rainfall_mm",
    "scenario_wind_kmh",
    "scenario_flood_surge_m",
    "t0_failures_count",
    "t0_failure_ratio",
    "t0_substation_failures",
    "t0_water_failures",
    "t0_population_direct",
]

ENGINEERED_SCENARIO_EXTRA = [
    "exp_failed_nodes_gnn",
    "exp_failed_nodes_xgb",
    "exp_cascade_nodes_gnn",
    "exp_people_sum_gnn",
    "exp_people_dedup_gnn",
    "exp_disruption_pct_gnn",
    "exp_hospitals_risk_gnn",
    "exp_substations_risk_gnn",
    "exp_water_risk_gnn",
    "exp_telecom_risk_gnn",
    "exp_uncertainty_flux",
    "borderline_flux_frac",
    "mean_hydro_headroom_scen",
    "reach_2hop_pop_frac",
    "zero_backup_exposed_frac",
    "prob_gnn_p75",
    "prob_gnn_p90",
    "exp_people_bin50_gnn",
    "exp_crit_weighted_gnn",
    "exp_pow_wat_pop_gnn",
    "exp_topo5_pop_frac",
]

CRITICAL_SECTORS = {"hospital", "water_treatment", "water_pump", "substation", "power_plant"}


def _safe_col(df: pd.DataFrame, name: str, default: float = 0.0) -> np.ndarray:
    if name in df.columns:
        return df[name].astype(np.float32).values
    return np.full(len(df), default, dtype=np.float32)


def _to_logits(p: np.ndarray, eps: float = 1e-6) -> np.ndarray:
    pc = np.clip(p, eps, 1.0 - eps)
    return np.log(pc / (1.0 - pc))


def prepare_node_feature_matrix(df: pd.DataFrame) -> Tuple[np.ndarray, List[str]]:
    """Extracts base + strictly non-leaking engineered pre-simulation structural & minor-flux interactions."""
    base_num = df[NUMERIC_NODE_FEATURES].astype(np.float32).values
    col_names = list(NUMERIC_NODE_FEATURES)

    backup_h = df["backup_power_hours"].astype(np.float32).values
    t0_pow = df["t0_power_parents_frac"].astype(np.float32).values
    t0_wat = df["t0_water_parents_frac"].astype(np.float32).values
    t0_tel = _safe_col(df, "t0_telecom_parents_frac")
    t0_drn = _safe_col(df, "t0_drainage_parents_frac")
    t0_trn = _safe_col(df, "t0_transport_parents_frac")
    hop = df["min_hop_dist_to_t0"].astype(np.float32).values
    anc2 = df["t0_ancestors_2hop"].astype(np.float32).values
    red = df["redundancy_level"].astype(np.float32).values
    elev = df["elevation_m"].astype(np.float32).values
    up_elev = df["upstream_min_elevation_m"].astype(np.float32).values
    inund = df["direct_inundation_m"].astype(np.float32).values
    wall_tol = (df["flood_wall_m"] + df["flood_tolerance_m"]).astype(np.float32).values
    wind_exc = df["direct_wind_excess_kmh"].astype(np.float32).values
    rain = df["scenario_rainfall_mm"].astype(np.float32).values
    pop = df["population_served"].astype(np.float32).values
    crit = df["criticality_weight"].astype(np.float32).values
    in_deg = df["in_degree"].astype(np.float32).values
    out_deg = df["out_degree"].astype(np.float32).values
    hydro_hd = df["flood_tolerance_m"].astype(np.float32).values - inund
    eff_wind = df["scenario_wind_kmh"].astype(np.float32).values * (0.85 + 0.25 * (1.0 - red))
    wind_hd = df["wind_tolerance_kmh"].astype(np.float32).values - eff_wind
    mean_in_w = _safe_col(df, "mean_in_edge_weight", default=0.85)
    spatial_1km = _safe_col(df, "spatial_density_1km")
    topo5 = _safe_col(df, "topo_risk_5hop")
    spof_r = _safe_col(df, "spof_power_reach")
    scen_dur = _safe_col(df, "scenario_duration_h", default=16.0)

    eng = np.column_stack([
        np.exp(-0.65 * np.clip(hop, 0.0, 12.0)),
        t0_pow * (backup_h <= 0.5).astype(np.float32),
        t0_wat * (1.0 - red),
        anc2 / np.maximum(1.0, in_deg),
        (elev - up_elev) * 0.1,
        inund - wall_tol,
        np.maximum(0.0, inund) * df["flood_susceptibility"].astype(np.float32).values,
        np.log1p(np.maximum(0.0, pop)) * crit,
        np.log1p(np.maximum(0.0, wind_exc)),
        (t0_pow + t0_wat) * (1.0 - df["has_redundant_power"].astype(np.float32).values * 0.45),
        out_deg / np.maximum(1.0, in_deg + out_deg),
        t0_tel,
        t0_drn,
        t0_trn,
        hydro_hd,
        wind_hd,
        mean_in_w,
        spatial_1km,
        (t0_pow + t0_wat + 0.55 * (t0_tel + t0_drn + t0_trn)) * (1.0 - 0.5 * red),
        ((hydro_hd >= 0.0) & (hydro_hd < 0.35)).astype(np.float32) + ((wind_hd >= 0.0) & (wind_hd < 18.0)).astype(np.float32),
        (t0_pow > 0).astype(np.float32) / np.maximum(1.0, backup_h * 0.25 + 1.0),
        t0_drn * np.maximum(0.0, (rain - 70.0) / 140.0) + np.maximum(0.0, inund) * np.maximum(0.0, (rain - 85.0) / 140.0),
        topo5,
        spof_r,
        topo5 * np.maximum(0.0, scen_dur - backup_h) / np.maximum(1.0, scen_dur),
    ]).astype(np.float32)

    col_names.extend([
        "eng_hop_decay_reach",
        "eng_power_risk_no_backup",
        "eng_water_risk_unprotected",
        "eng_anc2_in_ratio",
        "eng_elev_diff_upstream",
        "eng_inundation_over_wall",
        "eng_flood_depth_susc",
        "eng_log_pop_crit",
        "eng_log_wind_excess",
        "eng_utility_cut_pressure",
        "eng_hub_outflow_ratio",
        "eng_t0_telecom_frac",
        "eng_t0_drainage_frac",
        "eng_t0_transport_frac",
        "eng_hydro_headroom_m",
        "eng_wind_headroom_kmh",
        "eng_mean_in_edge_weight",
        "eng_spatial_density_1km",
        "eng_compound_flux_stress",
        "eng_minor_flux_borderline",
        "eng_backup_burn_pressure",
        "eng_drain_rain_coupling",
        "eng_topo_risk_5hop",
        "eng_spof_power_reach",
        "eng_backup_exhaustion_risk",
    ])

    parts = [base_num, eng]
    for sec in SECTORS:
        parts.append((df["sector"] == sec).astype(np.float32).values[:, None])
        col_names.append(f"sector_{sec}")
    for hz in ("flood", "cyclone", "grid_failure", "compound", "custom_outage"):
        parts.append((df["hazard_type"] == hz).astype(np.float32).values[:, None])
        col_names.append(f"hazard_{hz}")

    X = np.hstack(parts).astype(np.float32)
    X = np.nan_to_num(X, nan=0.0, posinf=0.0, neginf=0.0)
    return X, col_names


def build_enriched_scenario_features(
    df_nodes: pd.DataFrame,
    df_scenarios: pd.DataFrame,
    p_gnn: np.ndarray,
    p_xgb: np.ndarray,
) -> Tuple[np.ndarray, List[str]]:
    """Aggregates GNN & XGBoost node-level predicted risk + topology reachability for scenario regression."""
    tmp = df_nodes[
        [
            "graph_id",
            "scenario_id",
            "sector",
            "population_served",
            "criticality_weight",
            "vulnerability_index",
            "is_direct_t0_failure",
            "min_hop_dist_to_t0",
            "backup_power_hours",
            "flood_tolerance_m",
            "direct_inundation_m",
        ]
    ].copy()
    tmp["p_gnn"] = p_gnn
    tmp["p_xgb"] = p_xgb
    tmp["is_hosp"] = (tmp["sector"] == "hospital").astype(np.float32)
    tmp["is_sub"] = tmp["sector"].isin(["substation", "power_plant"]).astype(np.float32)
    tmp["is_water"] = tmp["sector"].isin(["water_treatment", "water_pump"]).astype(np.float32)
    tmp["is_tel"] = tmp["sector"].isin(["telecom_tower", "bridge", "road_hub"]).astype(np.float32)
    tmp["hydro_hm"] = tmp["flood_tolerance_m"] - tmp["direct_inundation_m"]
    tmp["pop_gnn"] = tmp["p_gnn"] * tmp["population_served"]
    tmp["crit_gnn"] = tmp["p_gnn"] * tmp["criticality_weight"]
    tmp["casc_gnn"] = tmp["p_gnn"] * (1.0 - tmp["is_direct_t0_failure"])
    tmp["reach2_pop"] = (tmp["min_hop_dist_to_t0"] <= 2).astype(np.float32) * tmp["population_served"]
    tmp["zero_bkp_exp"] = ((tmp["backup_power_hours"] <= 0.5) & (tmp["min_hop_dist_to_t0"] <= 2)).astype(np.float32)
    tmp["topo5_val"] = _safe_col(df_nodes, "topo_risk_5hop")
    tmp["pop_bin50"] = (tmp["p_gnn"] >= 0.5).astype(np.float32) * tmp["population_served"]
    tmp["pow_wat_pop"] = (tmp["is_sub"] + tmp["is_water"]) * tmp["p_gnn"] * tmp["population_served"]

    agg_map: Dict[Tuple[str, str], Dict[str, float]] = {}
    for (gid, sid), grp in tmp.groupby(["graph_id", "scenario_id"], sort=False):
        tot_pop = float(grp["population_served"].sum()) or 1.0
        tot_crit = float(grp["criticality_weight"].sum()) or 1.0
        raw_pop_sum = float(grp["pop_gnn"].sum())
        dedup_pop = min(tot_pop * 0.92, raw_pop_sum * 0.72)
        p_arr = grp["p_gnn"].values
        agg_map[(gid, sid)] = {
            "exp_failed_nodes_gnn": float(p_arr.sum()),
            "exp_failed_nodes_xgb": float(grp["p_xgb"].sum()),
            "exp_cascade_nodes_gnn": float(grp["casc_gnn"].sum()),
            "exp_people_sum_gnn": raw_pop_sum,
            "exp_people_dedup_gnn": dedup_pop,
            "exp_disruption_pct_gnn": float(100.0 * grp["crit_gnn"].sum() / tot_crit),
            "exp_hospitals_risk_gnn": float((p_arr * grp["is_hosp"].values).sum()),
            "exp_substations_risk_gnn": float((p_arr * grp["is_sub"].values).sum()),
            "exp_water_risk_gnn": float((p_arr * grp["is_water"].values).sum()),
            "exp_telecom_risk_gnn": float((p_arr * grp["is_tel"].values).sum()),
            "exp_uncertainty_flux": float((p_arr * (1.0 - p_arr)).mean()),
            "borderline_flux_frac": float(((p_arr >= 0.25) & (p_arr <= 0.75)).mean()),
            "mean_hydro_headroom_scen": float(grp["hydro_hm"].mean()),
            "reach_2hop_pop_frac": float(grp["reach2_pop"].sum() / tot_pop),
            "zero_backup_exposed_frac": float(grp["zero_bkp_exp"].mean()),
            "prob_gnn_p75": float(np.percentile(p_arr, 75)),
            "prob_gnn_p90": float(np.percentile(p_arr, 90)),
            "exp_people_bin50_gnn": float(grp["pop_bin50"].sum()),
            "exp_crit_weighted_gnn": float((p_arr * grp["criticality_weight"].values).mean()),
            "exp_pow_wat_pop_gnn": float(grp["pow_wat_pop"].sum()),
            "exp_topo5_pop_frac": float((grp["topo5_val"].values * grp["population_served"].values).sum() / tot_pop),
        }

    base_mat = df_scenarios[SCENARIO_FEATURES].astype(np.float32).values
    extra_rows = []
    for _, srow in df_scenarios.iterrows():
        key = (srow["graph_id"], srow["scenario_id"])
        rec = agg_map.get(key, {})
        extra_rows.append([float(rec.get(col, 0.0)) for col in ENGINEERED_SCENARIO_EXTRA])
    extra_mat = np.array(extra_rows, dtype=np.float32)

    X = np.hstack([base_mat, extra_mat]).astype(np.float32)
    X = np.nan_to_num(X, nan=0.0, posinf=0.0, neginf=0.0)
    return X, list(SCENARIO_FEATURES) + list(ENGINEERED_SCENARIO_EXTRA)
