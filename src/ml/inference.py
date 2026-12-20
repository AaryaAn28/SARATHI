"""Live AI Inference, Ensemble Calibration, MC Dropout Uncertainty & Explanation Service."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
import torch
import xgboost as xgb

from data_pipeline.synthetic_generator import extract_pre_simulation_features
from ml.train_models import (
    CascadeGraphNet,
    ResidualTabularMLP,
    _to_logits,
    build_enriched_scenario_features,
    build_pyg_scenarios,
    prepare_node_feature_matrix,
)
from simulation.cascade_engine import (
    HazardScenario,
    shannon_binary_entropy,
    simulate_cascade,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]


class CascadeAIInferenceService:
    """Loads validated checkpoints and runs real-time risk, impact & uncertainty predictions."""

    def __init__(self, models_dir: Optional[Path] = None):
        self.models_dir = models_dir or (PROJECT_ROOT / "models")
        self.ckpt_dir = self.models_dir / "checkpoints"
        self.metrics_path = self.models_dir / "metrics" / "model_comparison_report.json"
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self._loaded = False
        self._scaler = None
        self._xgb_clf = None
        self._lgb_clf = None
        self._hgb_clf = None
        self._lr_clf = None
        self._rf_clf = None
        self._mlp = None
        self._gnn = None
        self._ens_meta = None
        self._imp_people_xgb = None
        self._imp_people_lgb = None
        self._imp_people_hgb = None
        self._imp_people_rf = None
        self._imp_people_stack = None
        self._imp_disrupt_xgb = None
        self._imp_disrupt_lgb = None
        self._imp_disrupt_hgb = None
        self._imp_disrupt_rf = None
        self._imp_disrupt_stack = None

    def is_ready(self) -> bool:
        return (self.ckpt_dir / "xgboost_cascade.json").exists() and (self.ckpt_dir / "cascade_gnn_best.pt").exists()

    def load_models(self) -> None:
        if self._loaded:
            return
        if not self.is_ready():
            raise FileNotFoundError("Trained model checkpoints not found yet. Run src/ml/train_models.py first.")

        scaler_bundle = joblib.load(self.ckpt_dir / "feature_scaler.joblib")
        self._scaler = scaler_bundle["scaler"]

        self._lr_clf = joblib.load(self.ckpt_dir / "logistic_baseline.joblib")
        rf_path = self.ckpt_dir / "random_forest_classifier.joblib"
        self._rf_clf = joblib.load(rf_path) if rf_path.exists() else None
        if (self.ckpt_dir / "histgb_cascade.joblib").exists():
            self._hgb_clf = joblib.load(self.ckpt_dir / "histgb_cascade.joblib")
        self._lgb_clf = joblib.load(self.ckpt_dir / "lightgbm_cascade.joblib")
        self._xgb_clf = xgb.XGBClassifier()
        self._xgb_clf.load_model(str(self.ckpt_dir / "xgboost_cascade.json"))

        mlp_ckpt = torch.load(self.ckpt_dir / "pytorch_tabular_mlp.pt", map_location=self.device, weights_only=False)
        mlp_hidden = int(mlp_ckpt.get("hidden_dim", 160))
        self._mlp = ResidualTabularMLP(mlp_ckpt["in_dim"], hidden_dim=mlp_hidden, dropout=0.2).to(self.device)
        self._mlp.load_state_dict(mlp_ckpt["state_dict"])
        self._mlp.eval()

        gnn_ckpt = torch.load(self.ckpt_dir / "cascade_gnn_best.pt", map_location=self.device, weights_only=False)
        gnn_hidden = int(gnn_ckpt.get("hidden_dim", 96))
        self._gnn = CascadeGraphNet(gnn_ckpt["in_dim"], edge_dim=gnn_ckpt["edge_dim"], hidden_dim=gnn_hidden, dropout=0.18).to(self.device)
        self._gnn.load_state_dict(gnn_ckpt["state_dict"])
        self._gnn.eval()

        self._ens_meta = joblib.load(self.ckpt_dir / "calibrated_ensemble_meta.joblib")

        self._imp_people_xgb = xgb.XGBRegressor()
        self._imp_people_xgb.load_model(str(self.ckpt_dir / "impact_label_people_affected_xgb.json"))
        if (self.ckpt_dir / "impact_label_people_affected_lgb.joblib").exists():
            self._imp_people_lgb = joblib.load(self.ckpt_dir / "impact_label_people_affected_lgb.joblib")
        if (self.ckpt_dir / "impact_label_people_affected_hgb.joblib").exists():
            self._imp_people_hgb = joblib.load(self.ckpt_dir / "impact_label_people_affected_hgb.joblib")
        if (self.ckpt_dir / "impact_label_people_affected_rf.joblib").exists():
            self._imp_people_rf = joblib.load(self.ckpt_dir / "impact_label_people_affected_rf.joblib")
        if (self.ckpt_dir / "impact_label_people_affected_stack.joblib").exists():
            self._imp_people_stack = joblib.load(self.ckpt_dir / "impact_label_people_affected_stack.joblib")

        self._imp_disrupt_xgb = xgb.XGBRegressor()
        self._imp_disrupt_xgb.load_model(str(self.ckpt_dir / "impact_label_service_disruption_pct_xgb.json"))
        if (self.ckpt_dir / "impact_label_service_disruption_pct_lgb.joblib").exists():
            self._imp_disrupt_lgb = joblib.load(self.ckpt_dir / "impact_label_service_disruption_pct_lgb.joblib")
        if (self.ckpt_dir / "impact_label_service_disruption_pct_hgb.joblib").exists():
            self._imp_disrupt_hgb = joblib.load(self.ckpt_dir / "impact_label_service_disruption_pct_hgb.joblib")
        if (self.ckpt_dir / "impact_label_service_disruption_pct_rf.joblib").exists():
            self._imp_disrupt_rf = joblib.load(self.ckpt_dir / "impact_label_service_disruption_pct_rf.joblib")
        if (self.ckpt_dir / "impact_label_service_disruption_pct_stack.joblib").exists():
            self._imp_disrupt_stack = joblib.load(self.ckpt_dir / "impact_label_service_disruption_pct_stack.joblib")

        self._loaded = True

    def get_comparison_report(self) -> Dict[str, Any]:
        if not self.metrics_path.exists():
            return {"status": "NOT_TRAINED"}
        return json.loads(self.metrics_path.read_text(encoding="utf-8"))

    def predict_scenario(
        self,
        graph_dict: Dict[str, Any],
        scenario: HazardScenario,
        model_id: str = "calibrated_ensemble",
        mc_passes: int = 8,
    ) -> Dict[str, Any]:
        """Runs live AI inference across all nodes in a city graph for a given disaster scenario."""
        self.load_models()

        sim_truth = simulate_cascade(graph_dict, scenario)
        n_rows, s_row = extract_pre_simulation_features(graph_dict, scenario, sim_truth)
        df_n = pd.DataFrame(n_rows)
        df_s = pd.DataFrame([s_row])

        X_raw, _feat_names = prepare_node_feature_matrix(df_n)
        X_s = self._scaler.transform(X_raw)

        p_lr = self._lr_clf.predict_proba(X_s)[:, 1]
        p_hgb = self._hgb_clf.predict_proba(X_raw)[:, 1] if self._hgb_clf is not None else self._lgb_clf.predict_proba(X_raw)[:, 1]
        p_rf = self._rf_clf.predict_proba(X_raw)[:, 1] if self._rf_clf is not None else p_hgb
        p_lgb = self._lgb_clf.predict_proba(X_raw)[:, 1]
        p_xgb = self._xgb_clf.predict_proba(X_raw)[:, 1]

        with torch.no_grad():
            p_mlp = torch.sigmoid(self._mlp(torch.tensor(X_s, dtype=torch.float32, device=self.device))).cpu().numpy()

        gid = graph_dict["graph_id"]
        pyg_list, _ = build_pyg_scenarios(df_n, X_s, {gid: graph_dict})
        data = pyg_list[0].to(self.device)

        self._gnn.eval()
        with torch.no_grad():
            p_gnn = torch.sigmoid(self._gnn(data.x, data.edge_index, data.edge_attr)).cpu().numpy()

        # MC Dropout passes on GNN
        mc_samples = []
        self._gnn.train()
        with torch.no_grad():
            for _ in range(mc_passes):
                mc_samples.append(torch.sigmoid(self._gnn(data.x, data.edge_index, data.edge_attr)).cpu().numpy())
        self._gnn.eval()
        mc_arr = np.vstack(mc_samples)
        gnn_mc_std = np.std(mc_arr, axis=0)

        # Meta-Stacked Calibrator (fallback cleanly to 3-model weighted blend if old bundle)
        if "meta_calibrator" in self._ens_meta and "stack_keys" in self._ens_meta:
            prob_lookup = {
                "XGBoost": p_xgb,
                "LightGBM": p_lgb,
                "HistGB": p_hgb,
                "PyTorch_TabularMLP": p_mlp,
                "CascadeGNN": p_gnn,
            }
            X_meta = np.column_stack([_to_logits(prob_lookup[k]) for k in self._ens_meta["stack_keys"]])
            p_ens = self._ens_meta["meta_calibrator"].predict_proba(X_meta)[:, 1]
        else:
            w = self._ens_meta["weights"]
            p_ens_raw = w[0] * p_xgb + w[1] * p_lgb + w[2] * p_gnn
            p_ens = self._ens_meta["calibrator"].predict_proba(_to_logits(p_ens_raw)[:, None])[:, 1]

        # Apply optional site-adapted residual calibration when running on an uploaded structure
        adapter_path = self.models_dir / "site_adapters" / f"{gid}_adapter.joblib"
        site_adapted = False
        if adapter_path.exists() and model_id == "calibrated_ensemble":
            adapter = joblib.load(adapter_path)
            X_site = np.column_stack([_to_logits(p_ens), _to_logits(p_gnn), _to_logits(p_xgb)])
            p_ens = adapter["calibrator"].predict_proba(X_site)[:, 1]
            site_adapted = True

        model_map = {
            "calibrated_ensemble": p_ens,
            "xgboost": p_xgb,
            "lightgbm": p_lgb,
            "histgb": p_hgb,
            "cascade_gnn": p_gnn,
            "pytorch_mlp": p_mlp,
            "random_forest": p_rf,
            "logistic_baseline": p_lr,
        }
        chosen_probs = model_map.get(model_id, p_ens)

        # Scenario-level aggregate predictions using GNN + Topology enriched features + 4-model stacker
        Xs, _ = build_enriched_scenario_features(df_n, df_s, p_gnn, p_xgb)
        pred_people_x = float(self._imp_people_xgb.predict(Xs)[0])
        if (
            self._imp_people_stack is not None
            and self._imp_people_lgb is not None
            and self._imp_people_hgb is not None
            and self._imp_people_rf is not None
        ):
            p_preds = {
                "XGBRegressor": pred_people_x,
                "LightGBMRegressor": float(self._imp_people_lgb.predict(Xs)[0]),
                "HistGBRegressor": float(self._imp_people_hgb.predict(Xs)[0]),
                "RandomForestRegressor": float(self._imp_people_rf.predict(Xs)[0]),
            }
            xp_stack = np.array([[p_preds[k] for k in self._imp_people_stack["stack_keys"]]], dtype=np.float32)
            pred_people = max(0, int(round(float(self._imp_people_stack["meta_reg"].predict(xp_stack)[0]))))
        else:
            pred_people = max(
                0,
                int(
                    round(
                        0.5 * pred_people_x + 0.5 * float(self._imp_people_lgb.predict(Xs)[0])
                        if self._imp_people_lgb is not None
                        else pred_people_x
                    )
                ),
            )

        pred_disrupt_x = float(self._imp_disrupt_xgb.predict(Xs)[0])
        if (
            self._imp_disrupt_stack is not None
            and self._imp_disrupt_lgb is not None
            and self._imp_disrupt_hgb is not None
            and self._imp_disrupt_rf is not None
        ):
            d_preds = {
                "XGBRegressor": pred_disrupt_x,
                "LightGBMRegressor": float(self._imp_disrupt_lgb.predict(Xs)[0]),
                "HistGBRegressor": float(self._imp_disrupt_hgb.predict(Xs)[0]),
                "RandomForestRegressor": float(self._imp_disrupt_rf.predict(Xs)[0]),
            }
            xd_stack = np.array([[d_preds[k] for k in self._imp_disrupt_stack["stack_keys"]]], dtype=np.float32)
            pred_disrupt = float(np.clip(self._imp_disrupt_stack["meta_reg"].predict(xd_stack)[0], 0.0, 100.0))
        else:
            pred_disrupt = float(
                np.clip(
                    0.5 * pred_disrupt_x + 0.5 * float(self._imp_disrupt_lgb.predict(Xs)[0])
                    if self._imp_disrupt_lgb is not None
                    else pred_disrupt_x,
                    0.0,
                    100.0,
                )
            )

        node_map = {n["node_id"]: n for n in graph_dict["nodes"]}
        predictions: List[Dict[str, Any]] = []
        for idx, row in df_n.iterrows():
            nid = row["node_id"]
            p = float(chosen_probs[idx])
            ent = shannon_binary_entropy(p)
            tier = "CRITICAL_RISK" if p >= 0.72 else ("ELEVATED_UNCERTAINTY" if p >= 0.30 else "RESILIENT")

            drivers: List[str] = []
            if row["is_direct_t0_failure"] == 1:
                drivers.append(f"Direct hazard hit (inundation={row['direct_inundation_m']:.2f}m, wind excess={row['direct_wind_excess_kmh']:.0f} km/h)")
            if row["t0_power_parents_frac"] > 0:
                drivers.append(f"{row['t0_power_parents_frac']*100:.0f}% upstream power parents exposed at t=0")
            if float(row.get("t0_telecom_parents_frac", 0.0)) > 0 or float(row.get("t0_drainage_parents_frac", 0.0)) > 0:
                drivers.append("Coupled SCADA telecom / drainage upstream stress detected")
            if 0.0 <= float(row.get("hydro_headroom_m", 9.0)) < 0.35 or 0.0 <= float(row.get("wind_headroom_kmh", 99.0)) < 18.0:
                drivers.append(f"Minor-flux boundary headroom (hydro={float(row.get('hydro_headroom_m', 0.0)):.2f}m, wind={float(row.get('wind_headroom_kmh', 0.0)):.0f} km/h)")
            if row["min_hop_dist_to_t0"] <= 2 and row["is_direct_t0_failure"] == 0:
                drivers.append(f"{int(row['min_hop_dist_to_t0'])}-hop dependency distance from t=0 outage")
            if row["backup_power_hours"] == 0 and row["power_parent_count"] > 0:
                drivers.append("Zero backup battery/generator autonomy")
            if not drivers:
                drivers.append("Low exposure and isolated/redundant upstream paths")

            predictions.append({
                "node_id": nid,
                "name": node_map[nid].get("name", nid),
                "sector": row["sector"],
                "predicted_failure_prob": round(p, 4),
                "shannon_entropy": round(ent, 4),
                "mc_dropout_std": round(float(gnn_mc_std[idx]), 4),
                "risk_tier": tier,
                "model_breakdown": {
                    "ensemble": round(float(p_ens[idx]), 4),
                    "xgboost": round(float(p_xgb[idx]), 4),
                    "lightgbm": round(float(p_lgb[idx]), 4),
                    "histgb": round(float(p_hgb[idx]), 4),
                    "cascade_gnn": round(float(p_gnn[idx]), 4),
                    "mlp": round(float(p_mlp[idx]), 4),
                },
                "simulator_truth_failed": bool(row["label_will_fail"] == 1),
                "explanation_drivers": drivers,
            })

        predictions.sort(key=lambda d: d["predicted_failure_prob"], reverse=True)
        agree_rate = float(np.mean([(1 if d["predicted_failure_prob"] >= 0.5 else 0) == int(d["simulator_truth_failed"]) for d in predictions]))

        return {
            "model_id": model_id,
            "scenario_id": scenario.scenario_id,
            "device": str(self.device),
            "site_adapted": site_adapted,
            "ai_summary": {
                "predicted_high_risk_nodes": sum(1 for d in predictions if d["predicted_failure_prob"] >= 0.5),
                "predicted_people_affected": pred_people,
                "predicted_service_disruption_pct": round(pred_disrupt, 2),
                "mean_shannon_entropy": round(float(np.mean([d["shannon_entropy"] for d in predictions])), 4),
                "simulator_agreement_accuracy": round(agree_rate, 4),
                "actual_sim_people_affected": sim_truth["summary"]["estimated_people_affected"],
                "actual_sim_disruption_pct": sim_truth["summary"]["service_disruption_pct"],
            },
            "node_predictions": predictions,
        }
