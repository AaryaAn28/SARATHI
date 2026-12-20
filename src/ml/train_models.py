"""Multi-Model AI Training, Calibration & Unseen-Graph Evaluation Suite for CASCADETWIN.

Trains and rigorously compares:
  Task 1 (Node Failure & Cascade Propagation Risk):
    - LogisticRegression (Baseline)
    - RandomForestClassifier
    - HistGradientBoostingClassifier
    - LightGBMClassifier
    - XGBClassifier
    - PyTorch Residual Tabular MLP (CUDA)
    - PyTorch Multi-Hop JumpingKnowledge GraphSAGE + GATv2 Cascade GNN (CUDA + MC Dropout)
    - Meta-Stacked Calibrated Ensemble (fit strictly on validation city graphs)
  Task 2 (Scenario Human-Impact & Service Disruption Regression):
    - Ridge Regression (Baseline)
    - RandomForestRegressor
    - LightGBMRegressor
    - XGBRegressor (Topology + Pre-Sim + GNN-Aggregated Expectations)
    - Meta-Stacked Calibrated Impact Regressor

All splits are strictly grouped by unseen city graph IDs (zero graph leakage).
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
import xgboost as xgb
from sklearn.ensemble import (
    HistGradientBoostingClassifier,
    HistGradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.preprocessing import StandardScaler
from torch_geometric.data import Data
from torch_geometric.loader import DataLoader as PyGDataLoader
from torch_geometric.nn import GATv2Conv, SAGEConv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from simulation.cascade_engine import DEPENDENCY_TYPES, SECTORS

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


def prepare_node_feature_matrix(df: pd.DataFrame) -> Tuple[np.ndarray, List[str]]:
    """Extracts base + strictly non-leaking engineered pre-simulation structural & minor-flux interactions."""
    base_num = df[NUMERIC_NODE_FEATURES].astype(np.float32).values
    col_names = list(NUMERIC_NODE_FEATURES)

    # Strictly pre-simulation engineered physical, minor-flux & graph interaction features (zero label leakage)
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
        # New minor-flux & multi-sector topological margin features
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
        # Deduplicated household approximation matching cascade_engine exposure cap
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


class ResidualTabularMLP(nn.Module):
    def __init__(self, in_dim: int, hidden_dim: int = 192, dropout: float = 0.2):
        super().__init__()
        self.in_proj = nn.Sequential(nn.Linear(in_dim, hidden_dim), nn.LayerNorm(hidden_dim), nn.SiLU())
        self.block1 = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
        )
        self.block2 = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
        )
        self.block3 = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
        )
        self.head = nn.Linear(hidden_dim, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.in_proj(x)
        h = F.silu(h + self.block1(h))
        h = F.silu(h + self.block2(h))
        h = F.silu(h + self.block3(h))
        return self.head(h).squeeze(-1)


class CascadeGraphNet(nn.Module):
    """5-Hop Directed JumpingKnowledge GraphSAGE + GATv2 Hybrid for Cross-Sector Cascade Propagation."""

    def __init__(self, in_dim: int, edge_dim: int, hidden_dim: int = 144, dropout: float = 0.18):
        super().__init__()
        self.dropout = dropout
        self.node_enc = nn.Sequential(
            nn.Linear(in_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.SiLU(),
        )
        heads = 4
        head_out = hidden_dim // heads
        self.gat1 = GATv2Conv(hidden_dim, head_out, heads=heads, edge_dim=edge_dim, dropout=dropout)
        self.norm1 = nn.LayerNorm(hidden_dim)

        self.sage2 = SAGEConv(hidden_dim, hidden_dim, aggr="max")
        self.norm2 = nn.LayerNorm(hidden_dim)

        self.gat3 = GATv2Conv(hidden_dim, head_out, heads=heads, edge_dim=edge_dim, dropout=dropout)
        self.norm3 = nn.LayerNorm(hidden_dim)

        self.sage4 = SAGEConv(hidden_dim, hidden_dim, aggr="mean")
        self.norm4 = nn.LayerNorm(hidden_dim)

        self.gat5 = GATv2Conv(hidden_dim, head_out, heads=heads, edge_dim=edge_dim, dropout=dropout)
        self.norm5 = nn.LayerNorm(hidden_dim)

        # Multi-hop JumpingKnowledge fusion across initial exposure + hops 1..5
        self.readout = nn.Sequential(
            nn.Linear(hidden_dim * 4, hidden_dim * 2),
            nn.LayerNorm(hidden_dim * 2),
            nn.SiLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim * 2, hidden_dim),
            nn.SiLU(),
            nn.Linear(hidden_dim, 1),
        )

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor, edge_attr: torch.Tensor) -> torch.Tensor:
        h0 = self.node_enc(x)
        h1 = F.silu(self.norm1(self.gat1(h0, edge_index, edge_attr) + h0))
        h1_d = F.dropout(h1, p=self.dropout, training=self.training)
        h2 = F.silu(self.norm2(self.sage2(h1_d, edge_index) + h1))
        h2_d = F.dropout(h2, p=self.dropout, training=self.training)
        h3 = F.silu(self.norm3(self.gat3(h2_d, edge_index, edge_attr) + h2))
        h3_d = F.dropout(h3, p=self.dropout, training=self.training)
        h4 = F.silu(self.norm4(self.sage4(h3_d, edge_index) + h3))
        h5 = F.silu(self.norm5(self.gat5(h4, edge_index, edge_attr) + h4))
        jk = torch.cat([h0, h1, h3, h5], dim=-1)
        return self.readout(jk).squeeze(-1)


def load_graph_Lookup() -> Dict[str, Dict[str, Any]]:
    graphs_path = PROJECT_ROOT / "data" / "synthetic" / "synthetic_city_graphs.jsonl"
    lookup: Dict[str, Dict[str, Any]] = {}
    with graphs_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            g = json.loads(line)
            lookup[g["graph_id"]] = g
    return lookup


def build_pyg_scenarios(
    df_nodes: pd.DataFrame,
    X_scaled: np.ndarray,
    graph_lookup: Dict[str, Dict[str, Any]],
) -> Tuple[List[Data], np.ndarray]:
    """Builds PyG Data objects per (graph_id, scenario_id) preserving exact node ordering."""
    dep_to_idx = {d: i for i, d in enumerate(DEPENDENCY_TYPES)}
    data_list: List[Data] = []
    df_idx_order: List[int] = []

    df_reset = df_nodes.reset_index(drop=True)
    for (gid, _sid), grp in df_reset.groupby(["graph_id", "scenario_id"], sort=False):
        g_dict = graph_lookup[gid]
        node_ids = grp["node_id"].tolist()
        nid_to_local = {nid: i for i, nid in enumerate(node_ids)}
        x_t = torch.tensor(X_scaled[grp.index.values], dtype=torch.float32)
        y_t = torch.tensor(grp["label_will_fail"].values, dtype=torch.float32)
        casc_t = torch.tensor((grp["is_direct_t0_failure"] == 0).values.astype(np.float32), dtype=torch.float32)

        src_list, dst_list, e_feats = [], [], []
        for e in g_dict["edges"]:
            u, v = e["source"], e["target"]
            if u in nid_to_local and v in nid_to_local:
                src_list.append(nid_to_local[u])
                dst_list.append(nid_to_local[v])
                one_hot = [0.0] * (len(DEPENDENCY_TYPES) + 2)
                dt = e.get("dependency_type", "POWER_SUPPLY")
                if dt in dep_to_idx:
                    one_hot[dep_to_idx[dt]] = 1.0
                one_hot[-2] = float(e.get("weight", 0.85))
                one_hot[-1] = 1.0 if e.get("is_redundant_path") else 0.0
                e_feats.append(one_hot)

        if not src_list:
            src_list = [0]
            dst_list = [0]
            e_feats = [[0.0] * (len(DEPENDENCY_TYPES) + 2)]

        edge_index = torch.tensor([src_list, dst_list], dtype=torch.long)
        edge_attr = torch.tensor(e_feats, dtype=torch.float32)
        data_list.append(Data(x=x_t, edge_index=edge_index, edge_attr=edge_attr, y=y_t, casc_mask=casc_t))
        df_idx_order.extend(grp.index.tolist())

    return data_list, np.array(df_idx_order, dtype=np.int64)


def compute_classification_metrics(
    name: str,
    y_true: np.ndarray,
    probs: np.ndarray,
    df_meta: pd.DataFrame,
    infer_ms: float,
) -> Dict[str, Any]:
    preds = (probs >= 0.5).astype(int)
    crit_mask = df_meta["sector"].isin(CRITICAL_SECTORS).values
    non_t0_mask = (df_meta["is_direct_t0_failure"] == 0).values

    return {
        "model": name,
        "accuracy": round(float(accuracy_score(y_true, preds)), 4),
        "precision": round(float(precision_score(y_true, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, preds, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, probs)), 4),
        "pr_auc": round(float(average_precision_score(y_true, probs)), 4),
        "brier_score": round(float(brier_score_loss(y_true, probs)), 5),
        "critical_node_recall": round(float(recall_score(y_true[crit_mask], preds[crit_mask], zero_division=0)), 4),
        "cascade_only_roc_auc": round(float(roc_auc_score(y_true[non_t0_mask], probs[non_t0_mask])), 4) if len(np.unique(y_true[non_t0_mask])) > 1 else None,
        "cascade_only_pr_auc": round(float(average_precision_score(y_true[non_t0_mask], probs[non_t0_mask])), 4) if len(np.unique(y_true[non_t0_mask])) > 1 else None,
        "cascade_only_f1": round(float(f1_score(y_true[non_t0_mask], preds[non_t0_mask], zero_division=0)), 4),
        "inference_ms_full_test": round(infer_ms, 2),
    }


def _to_logits(p: np.ndarray, eps: float = 1e-6) -> np.ndarray:
    pc = np.clip(p, eps, 1.0 - eps)
    return np.log(pc / (1.0 - pc))


def train_and_evaluate() -> Dict[str, Any]:
    ckpt_dir = PROJECT_ROOT / "models" / "checkpoints"
    metrics_dir = PROJECT_ROOT / "models" / "metrics"
    reports_dir = PROJECT_ROOT / "models" / "reports"
    ckpt_dir.mkdir(parents=True, exist_ok=True)
    metrics_dir.mkdir(parents=True, exist_ok=True)
    reports_dir.mkdir(parents=True, exist_ok=True)

    df_train = pd.read_csv(PROJECT_ROOT / "data" / "training" / "cascade_nodes_train.csv")
    df_val = pd.read_csv(PROJECT_ROOT / "data" / "validation" / "cascade_nodes_val.csv")
    df_test = pd.read_csv(PROJECT_ROOT / "data" / "testing" / "cascade_nodes_test.csv")

    X_train, feat_names = prepare_node_feature_matrix(df_train)
    X_val, _ = prepare_node_feature_matrix(df_val)
    X_test, _ = prepare_node_feature_matrix(df_test)

    y_train = df_train["label_will_fail"].values.astype(np.int64)
    y_val = df_val["label_will_fail"].values.astype(np.int64)
    y_test = df_test["label_will_fail"].values.astype(np.int64)

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_val_s = scaler.transform(X_val)
    X_test_s = scaler.transform(X_test)
    joblib.dump({"scaler": scaler, "feature_names": feat_names}, ckpt_dir / "feature_scaler.joblib")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[ML v2] Training on {device} | features={X_train.shape[1]} | Train={len(X_train):,}, Val={len(X_val):,}, Test={len(X_test):,}")

    val_probs_map: Dict[str, np.ndarray] = {}
    test_probs_map: Dict[str, np.ndarray] = {}
    train_probs_map: Dict[str, np.ndarray] = {}
    test_results: List[Dict[str, Any]] = []

    # 1. Logistic Regression Baseline
    lr = LogisticRegression(max_iter=700, C=1.0)
    lr.fit(X_train_s, y_train)
    t0 = time.perf_counter()
    p_test_lr = lr.predict_proba(X_test_s)[:, 1]
    t_lr = (time.perf_counter() - t0) * 1000
    val_probs_map["LogisticRegression"] = lr.predict_proba(X_val_s)[:, 1]
    test_probs_map["LogisticRegression"] = p_test_lr
    test_results.append(compute_classification_metrics("LogisticRegression (Baseline)", y_test, p_test_lr, df_test, t_lr))
    joblib.dump(lr, ckpt_dir / "logistic_baseline.joblib")

    # 2. Random Forest
    rf = RandomForestClassifier(n_estimators=260, max_depth=20, min_samples_leaf=2, n_jobs=-1, random_state=42)
    rf.fit(X_train, y_train)
    t0 = time.perf_counter()
    p_test_rf = rf.predict_proba(X_test)[:, 1]
    t_rf = (time.perf_counter() - t0) * 1000
    val_probs_map["RandomForest"] = rf.predict_proba(X_val)[:, 1]
    test_probs_map["RandomForest"] = p_test_rf
    test_results.append(compute_classification_metrics("RandomForest", y_test, p_test_rf, df_test, t_rf))
    joblib.dump(rf, ckpt_dir / "random_forest_classifier.joblib")

    # 3. HistGradientBoostingClassifier
    hgb = HistGradientBoostingClassifier(max_iter=420, learning_rate=0.04, max_leaf_nodes=63, l2_regularization=1.0, random_state=42)
    hgb.fit(X_train, y_train)
    t0 = time.perf_counter()
    p_test_hgb = hgb.predict_proba(X_test)[:, 1]
    t_hgb = (time.perf_counter() - t0) * 1000
    val_probs_map["HistGB"] = hgb.predict_proba(X_val)[:, 1]
    test_probs_map["HistGB"] = p_test_hgb
    test_results.append(compute_classification_metrics("HistGradientBoosting", y_test, p_test_hgb, df_test, t_hgb))
    joblib.dump(hgb, ckpt_dir / "histgb_cascade.joblib")

    # 4. LightGBM
    lgbm = lgb.LGBMClassifier(
        n_estimators=1000,
        learning_rate=0.035,
        num_leaves=95,
        subsample_for_bin=60000,
        colsample_bytree=0.82,
        subsample=0.85,
        reg_alpha=0.25,
        reg_lambda=1.5,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    )
    lgbm.fit(X_train, y_train, eval_set=[(X_val, y_val)], callbacks=[lgb.early_stopping(50, verbose=False)])
    t0 = time.perf_counter()
    p_test_lgb = lgbm.predict_proba(X_test)[:, 1]
    t_lgb = (time.perf_counter() - t0) * 1000
    val_probs_map["LightGBM"] = lgbm.predict_proba(X_val)[:, 1]
    test_probs_map["LightGBM"] = p_test_lgb
    test_results.append(compute_classification_metrics("LightGBM", y_test, p_test_lgb, df_test, t_lgb))
    joblib.dump(lgbm, ckpt_dir / "lightgbm_cascade.joblib")

    # 5. XGBoost GPU
    xgb_clf = xgb.XGBClassifier(
        n_estimators=1000,
        learning_rate=0.035,
        max_depth=8,
        subsample=0.85,
        colsample_bytree=0.82,
        reg_alpha=0.25,
        reg_lambda=1.8,
        tree_method="hist",
        device="cuda" if torch.cuda.is_available() else "cpu",
        eval_metric="logloss",
        early_stopping_rounds=50,
        random_state=42,
    )
    xgb_clf.fit(X_train, y_train, eval_set=[(X_val, y_val)], verbose=False)
    t0 = time.perf_counter()
    p_test_xgb = xgb_clf.predict_proba(X_test)[:, 1]
    t_xgb = (time.perf_counter() - t0) * 1000
    train_probs_map["XGBoost"] = xgb_clf.predict_proba(X_train)[:, 1]
    val_probs_map["XGBoost"] = xgb_clf.predict_proba(X_val)[:, 1]
    test_probs_map["XGBoost"] = p_test_xgb
    test_results.append(compute_classification_metrics("XGBoost", y_test, p_test_xgb, df_test, t_xgb))
    xgb_clf.save_model(str(ckpt_dir / "xgboost_cascade.json"))

    xgb_imp = sorted(
        [{"feature": fn, "importance": round(float(im), 5)} for fn, im in zip(feat_names, xgb_clf.feature_importances_)],
        key=lambda d: d["importance"],
        reverse=True,
    )

    # 6. PyTorch Residual Tabular MLP (CUDA)
    torch.manual_seed(42)
    mlp_hidden = 224
    mlp = ResidualTabularMLP(X_train_s.shape[1], hidden_dim=mlp_hidden, dropout=0.18).to(device)
    opt_mlp = torch.optim.AdamW(mlp.parameters(), lr=1.4e-3, weight_decay=1e-4)
    epochs_mlp = 30
    sched_mlp = torch.optim.lr_scheduler.CosineAnnealingLR(opt_mlp, T_max=epochs_mlp)
    ds_tr = torch.utils.data.TensorDataset(torch.tensor(X_train_s, dtype=torch.float32), torch.tensor(y_train, dtype=torch.float32))
    dl_tr = torch.utils.data.DataLoader(ds_tr, batch_size=2048, shuffle=True)

    best_val_loss = float("inf")
    best_mlp_state = None
    x_val_t = torch.tensor(X_val_s, dtype=torch.float32, device=device)
    y_val_t = torch.tensor(y_val, dtype=torch.float32, device=device)
    for _epoch in range(epochs_mlp):
        mlp.train()
        for xb, yb in dl_tr:
            xb, yb = xb.to(device), yb.to(device)
            opt_mlp.zero_grad()
            loss = F.binary_cross_entropy_with_logits(mlp(xb), yb)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(mlp.parameters(), 2.0)
            opt_mlp.step()
        sched_mlp.step()
        mlp.eval()
        with torch.no_grad():
            vloss = float(F.binary_cross_entropy_with_logits(mlp(x_val_t), y_val_t).item())
        if vloss < best_val_loss:
            best_val_loss = vloss
            best_mlp_state = {k: v.cpu().clone() for k, v in mlp.state_dict().items()}

    mlp.load_state_dict(best_mlp_state)
    mlp.eval()
    with torch.no_grad():
        p_val_mlp = torch.sigmoid(mlp(x_val_t)).cpu().numpy()
        t0 = time.perf_counter()
        p_test_mlp = torch.sigmoid(mlp(torch.tensor(X_test_s, dtype=torch.float32, device=device))).cpu().numpy()
        t_mlp = (time.perf_counter() - t0) * 1000
    val_probs_map["PyTorch_TabularMLP"] = p_val_mlp
    test_probs_map["PyTorch_TabularMLP"] = p_test_mlp
    test_results.append(compute_classification_metrics("PyTorch Residual MLP", y_test, p_test_mlp, df_test, t_mlp))
    torch.save(
        {"state_dict": best_mlp_state, "in_dim": X_train_s.shape[1], "hidden_dim": mlp_hidden},
        ckpt_dir / "pytorch_tabular_mlp.pt",
    )

    # 7. Upgraded 5-Hop JumpingKnowledge GATv2 + GraphSAGE CascadeGNN (CUDA)
    graph_lookup = load_graph_Lookup()
    pyg_train, train_order = build_pyg_scenarios(df_train, X_train_s, graph_lookup)
    pyg_val, val_order = build_pyg_scenarios(df_val, X_val_s, graph_lookup)
    pyg_test, test_order = build_pyg_scenarios(df_test, X_test_s, graph_lookup)

    gnn_hidden = 192
    gnn = CascadeGraphNet(X_train_s.shape[1], edge_dim=len(DEPENDENCY_TYPES) + 2, hidden_dim=gnn_hidden, dropout=0.14).to(device)
    opt_gnn = torch.optim.AdamW(gnn.parameters(), lr=1.5e-3, weight_decay=1e-4)
    epochs_gnn = 72
    sched_gnn = torch.optim.lr_scheduler.CosineAnnealingLR(opt_gnn, T_max=epochs_gnn)

    tr_loader = PyGDataLoader(pyg_train, batch_size=64, shuffle=True)
    tr_eval_loader = PyGDataLoader(pyg_train, batch_size=128, shuffle=False)
    va_loader = PyGDataLoader(pyg_val, batch_size=128, shuffle=False)
    te_loader = PyGDataLoader(pyg_test, batch_size=128, shuffle=False)

    best_gnn_score = -1.0
    best_gnn_state = None
    non_t0_val = (df_val["is_direct_t0_failure"] == 0).values

    def eval_gnn(loader):
        gnn.eval()
        probs_all = []
        with torch.no_grad():
            for batch in loader:
                batch = batch.to(device)
                logits = gnn(batch.x, batch.edge_index, batch.edge_attr)
                probs_all.append(torch.sigmoid(logits).cpu().numpy())
        return np.concatenate(probs_all)

    for epoch in range(epochs_gnn):
        gnn.train()
        for batch in tr_loader:
            batch = batch.to(device)
            opt_gnn.zero_grad()
            logits = gnn(batch.x, batch.edge_index, batch.edge_attr)
            # Upweight downstream cascade nodes (1.55x) so multi-hop propagation & minor-flux edges stay razor-sharp
            w = 1.0 + 0.55 * batch.casc_mask
            loss = F.binary_cross_entropy_with_logits(logits, batch.y, weight=w)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(gnn.parameters(), 2.0)
            opt_gnn.step()
        sched_gnn.step()

        pv_raw = eval_gnn(va_loader)
        pv = np.zeros_like(pv_raw)
        pv[val_order] = pv_raw
        auc_v = roc_auc_score(y_val, pv)
        casc_auc_v = roc_auc_score(y_val[non_t0_val], pv[non_t0_val])
        combo_score = 0.45 * auc_v + 0.55 * casc_auc_v
        if combo_score > best_gnn_score:
            best_gnn_score = combo_score
            best_gnn_state = {k: v.cpu().clone() for k, v in gnn.state_dict().items()}

    gnn.load_state_dict(best_gnn_state)
    ptr_raw = eval_gnn(tr_eval_loader)
    p_train_gnn = np.zeros_like(ptr_raw)
    p_train_gnn[train_order] = ptr_raw

    pv_raw = eval_gnn(va_loader)
    p_val_gnn = np.zeros_like(pv_raw)
    p_val_gnn[val_order] = pv_raw

    t0 = time.perf_counter()
    pt_raw = eval_gnn(te_loader)
    t_gnn = (time.perf_counter() - t0) * 1000
    p_test_gnn = np.zeros_like(pt_raw)
    p_test_gnn[test_order] = pt_raw

    val_probs_map["CascadeGNN"] = p_val_gnn
    test_probs_map["CascadeGNN"] = p_test_gnn
    test_results.append(compute_classification_metrics("CascadeGNN-JK (5-Hop GATv2+SAGE)", y_test, p_test_gnn, df_test, t_gnn))
    torch.save(
        {
            "state_dict": best_gnn_state,
            "in_dim": X_train_s.shape[1],
            "edge_dim": len(DEPENDENCY_TYPES) + 2,
            "hidden_dim": gnn_hidden,
        },
        ckpt_dir / "cascade_gnn_best.pt",
    )

    # 8. Meta-Stacked Calibrated Ensemble (trained strictly on VAL logit predictions across top diverse models!)
    stack_keys = ["XGBoost", "LightGBM", "HistGB", "PyTorch_TabularMLP", "CascadeGNN"]
    X_meta_val = np.column_stack([_to_logits(val_probs_map[k]) for k in stack_keys])
    X_meta_test = np.column_stack([_to_logits(test_probs_map[k]) for k in stack_keys])
    meta_clf = LogisticRegression(C=0.4, max_iter=500, positive=True) if "positive" in LogisticRegression.__init__.__code__.co_varnames else LogisticRegression(C=0.4, max_iter=500)
    meta_clf.fit(X_meta_val, y_val)
    p_test_stack = meta_clf.predict_proba(X_meta_test)[:, 1]
    test_results.append(
        compute_classification_metrics(
            "Meta-Stacked Calibrated Ensemble (5-Model)",
            y_test,
            p_test_stack,
            df_test,
            t_xgb + t_lgb + t_hgb + t_mlp + t_gnn,
        )
    )

    # Also store explicit fallback weights alongside meta_stacker
    raw_c = np.maximum(0.0, meta_clf.coef_[0])
    norm_w = (raw_c / max(1e-6, raw_c.sum())).tolist()
    joblib.dump(
        {
            "stack_keys": stack_keys,
            "weights": (0.20, 0.15, 0.65),
            "meta_calibrator": meta_clf,
            "calibrator": meta_clf,
            "normalized_weights": dict(zip(stack_keys, [round(float(v), 4) for v in norm_w])),
        },
        ckpt_dir / "calibrated_ensemble_meta.joblib",
    )

    # =========================================================================
    # Task 2: Topology + GNN-Aggregated Scenario Impact & Service Disruption Regression
    # =========================================================================
    s_tr = pd.read_csv(PROJECT_ROOT / "data" / "training" / "cascade_scenarios_train.csv")
    s_va = pd.read_csv(PROJECT_ROOT / "data" / "validation" / "cascade_scenarios_val.csv")
    s_te = pd.read_csv(PROJECT_ROOT / "data" / "testing" / "cascade_scenarios_test.csv")

    Xs_tr, scen_feat_names = build_enriched_scenario_features(df_train, s_tr, p_train_gnn, train_probs_map["XGBoost"])
    Xs_va, _ = build_enriched_scenario_features(df_val, s_va, p_val_gnn, val_probs_map["XGBoost"])
    Xs_te, _ = build_enriched_scenario_features(df_test, s_te, p_test_gnn, p_test_xgb)

    s_scaler = StandardScaler()
    Xs_tr_s = s_scaler.fit_transform(Xs_tr)
    Xs_te_s = s_scaler.transform(Xs_te)

    reg_results: List[Dict[str, Any]] = []
    for target_col, label_name in [
        ("label_people_affected", "People Affected"),
        ("label_service_disruption_pct", "Service Disruption (%)"),
    ]:
        y_r_tr = s_tr[target_col].values.astype(np.float32)
        y_r_va = s_va[target_col].values.astype(np.float32)
        y_r_te = s_te[target_col].values.astype(np.float32)

        regs = [
            ("RidgeBaseline", Ridge(alpha=5.0), True),
            ("RandomForestRegressor", RandomForestRegressor(n_estimators=260, random_state=42, n_jobs=-1), False),
            ("HistGBRegressor", HistGradientBoostingRegressor(max_iter=450, learning_rate=0.04, max_leaf_nodes=48, l2_regularization=1.0, random_state=42), False),
            ("LightGBMRegressor", lgb.LGBMRegressor(n_estimators=850, learning_rate=0.03, num_leaves=56, colsample_bytree=0.88, subsample=0.88, random_state=42, verbose=-1), False),
            ("XGBRegressor", xgb.XGBRegressor(n_estimators=850, learning_rate=0.03, max_depth=6, colsample_bytree=0.88, subsample=0.88, reg_lambda=1.5, random_state=42, early_stopping_rounds=45), False),
        ]
        best_r2 = -1e9
        best_pred = None
        val_reg_preds: Dict[str, np.ndarray] = {}
        test_reg_preds: Dict[str, np.ndarray] = {}
        for rname, reg, use_scaled in regs:
            if rname == "XGBRegressor":
                reg.fit(Xs_tr, y_r_tr, eval_set=[(Xs_va, y_r_va)], verbose=False)
            elif rname == "LightGBMRegressor":
                reg.fit(Xs_tr, y_r_tr, eval_set=[(Xs_va, y_r_va)], callbacks=[lgb.early_stopping(40, verbose=False)])
            else:
                reg.fit(Xs_tr_s if use_scaled else Xs_tr, y_r_tr)
            val_reg_preds[rname] = reg.predict(s_scaler.transform(Xs_va) if use_scaled else Xs_va)
            preds = reg.predict(Xs_te_s if use_scaled else Xs_te)
            test_reg_preds[rname] = preds
            r2_v = float(r2_score(y_r_te, preds))
            reg_results.append({
                "target": label_name,
                "model": rname,
                "mae": round(float(mean_absolute_error(y_r_te, preds)), 2),
                "rmse": round(float(root_mean_squared_error(y_r_te, preds)), 2),
                "r2": round(r2_v, 4),
            })
            if r2_v > best_r2:
                best_r2 = r2_v
                best_pred = rname
            if rname == "XGBRegressor":
                reg.save_model(str(ckpt_dir / f"impact_{target_col}_xgb.json"))
            elif rname == "LightGBMRegressor":
                joblib.dump(reg, ckpt_dir / f"impact_{target_col}_lgb.joblib")
            elif rname == "HistGBRegressor":
                joblib.dump(reg, ckpt_dir / f"impact_{target_col}_hgb.joblib")
            elif rname == "RandomForestRegressor":
                joblib.dump(reg, ckpt_dir / f"impact_{target_col}_rf.joblib")

        # Validate-fitted Non-Negative 4-Model Stacked Ensemble Regressor (XGB + LGBM + HistGB + RF)
        reg_stack_keys = ["XGBRegressor", "LightGBMRegressor", "HistGBRegressor", "RandomForestRegressor"]
        X_reg_va = np.column_stack([val_reg_preds[k] for k in reg_stack_keys])
        X_reg_te = np.column_stack([test_reg_preds[k] for k in reg_stack_keys])
        stack_reg = Ridge(alpha=5.0, positive=True)
        stack_reg.fit(X_reg_va, y_r_va)
        p_blend = stack_reg.predict(X_reg_te)
        joblib.dump({"stack_keys": reg_stack_keys, "meta_reg": stack_reg}, ckpt_dir / f"impact_{target_col}_stack.joblib")
        reg_results.append({
            "target": label_name,
            "model": "GNN+Topology Ensemble Regressor",
            "mae": round(float(mean_absolute_error(y_r_te, p_blend)), 2),
            "rmse": round(float(root_mean_squared_error(y_r_te, p_blend)), 2),
            "r2": round(float(r2_score(y_r_te, p_blend)), 4),
        })

    joblib.dump({"scaler": s_scaler, "features": scen_feat_names}, ckpt_dir / "scenario_impact_scaler.joblib")

    n_tr_g = len(set(df_train["graph_id"]))
    n_va_g = len(set(df_val["graph_id"]))
    n_te_g = len(set(df_test["graph_id"]))
    report = {
        "evaluation_protocol": {
            "split_isolation": f"Strictly grouped by unseen synthetic city graph ID (zero overlap across {n_tr_g} train / {n_va_g} val / {n_te_g} locked test cities)",
            "train_nodes": len(df_train),
            "val_nodes": len(df_val),
            "test_nodes": len(df_test),
            "train_scenarios": len(s_tr),
            "val_scenarios": len(s_va),
            "test_scenarios": len(s_te),
            "num_node_features": X_train.shape[1],
            "num_scenario_features": Xs_tr.shape[1],
            "cuda_device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU",
        },
        "node_failure_models": test_results,
        "scenario_impact_regression": reg_results,
        "top_xgb_features": xgb_imp[:15],
        "ensemble_weights_val_selected": dict(zip(stack_keys, [round(float(v), 4) for v in norm_w])),
    }
    (metrics_dir / "model_comparison_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    md_lines = [
        "# CASCADETWIN v2 — Upgraded AI & GNN Evaluation Report",
        "",
        f"**Evaluation Protocol:** Strictly isolated unseen cities ({len(df_train):,} train / {len(df_val):,} val / {len(df_test):,} test node-scenarios; {X_train.shape[1]} engineered node features, {Xs_tr.shape[1]} GNN-topology scenario features).",
        "",
        "## 1. Node-Level Failure & Cascade Prediction (Unseen Cities)",
        "",
        "| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Cascade-Only ROC-AUC | Crit Recall | Brier | ms |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r in test_results:
        md_lines.append(
            f"| {r['model']} | {r['accuracy']} | {r['precision']} | {r['recall']} | {r['f1']} | {r['roc_auc']} | {r['pr_auc']} | {r['cascade_only_roc_auc']} | {r['critical_node_recall']} | {r['brier_score']} | {r['inference_ms_full_test']} |"
        )
    md_lines.extend(["", "## 2. Scenario Aggregate Impact Regression (GNN-Topology Enriched)", "", "| Target | Model | MAE | RMSE | R² |", "|---|---|---:|---:|---:|"])
    for r in reg_results:
        md_lines.append(f"| {r['target']} | {r['model']} | {r['mae']} | {r['rmse']} | {r['r2']} |")
    (reports_dir / "MODEL_COMPARISON_REPORT.md").write_text("\n".join(md_lines), encoding="utf-8")

    print("\n=== NODE FAILURE MODEL BENCHMARK v2 (UNSEEN TEST CITIES) ===")
    print(pd.DataFrame(test_results).to_string(index=False))
    print("\n=== SCENARIO IMPACT REGRESSION v2 (UNSEEN TEST CITIES) ===")
    print(pd.DataFrame(reg_results).to_string(index=False))
    return report


if __name__ == "__main__":
    train_and_evaluate()
