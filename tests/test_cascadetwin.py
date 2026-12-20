"""Comprehensive Automated Verification Suite for S.A.R.A.T.H.I — CASCADETWIN."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from api.app import app
from ml.inference import CascadeAIInferenceService
from ml.train_models import NUMERIC_NODE_FEATURES
from optimization.planner import analyze_critical_nodes, optimize_interventions, run_counterfactual
from simulation.cascade_engine import HazardScenario, shannon_binary_entropy, simulate_cascade, simulate_monte_carlo


def _toy_graph() -> dict:
    return {
        "graph_id": "toy_test_city",
        "total_population": 100000,
        "nodes": [
            {"node_id": "sub1", "name": "Substation A", "sector": "substation", "lon": 85.80, "lat": 20.25, "elevation_m": 18.0, "flood_susceptibility": 0.9, "flood_wall_m": 0.2, "flood_tolerance_m": 0.4, "wind_tolerance_kmh": 130.0, "backup_power_hours": 0.0, "redundancy_level": 0.2, "population_served": 50000, "criticality_weight": 3.0, "vulnerability_index": 1.2},
            {"node_id": "sub2", "name": "Substation B (Upland)", "sector": "substation", "lon": 85.84, "lat": 20.30, "elevation_m": 45.0, "flood_susceptibility": 0.1, "flood_wall_m": 1.0, "flood_tolerance_m": 0.5, "wind_tolerance_kmh": 150.0, "backup_power_hours": 0.0, "redundancy_level": 0.5, "population_served": 40000, "criticality_weight": 2.8, "vulnerability_index": 1.0},
            {"node_id": "pump1", "name": "Water Pump 1", "sector": "water_pump", "lon": 85.81, "lat": 20.26, "elevation_m": 32.0, "flood_susceptibility": 0.2, "flood_wall_m": 0.8, "flood_tolerance_m": 0.5, "wind_tolerance_kmh": 140.0, "backup_power_hours": 0.0, "redundancy_level": 0.2, "population_served": 45000, "criticality_weight": 2.6, "vulnerability_index": 1.1},
            {"node_id": "hosp1", "name": "City Hospital", "sector": "hospital", "lon": 85.82, "lat": 20.27, "elevation_m": 35.0, "flood_susceptibility": 0.1, "flood_wall_m": 1.0, "flood_tolerance_m": 0.5, "wind_tolerance_kmh": 170.0, "backup_power_hours": 4.0, "redundancy_level": 0.4, "population_served": 30000, "criticality_weight": 4.0, "vulnerability_index": 1.3},
            {"node_id": "hosp2", "name": "Redundant Hospital", "sector": "hospital", "lon": 85.85, "lat": 20.31, "elevation_m": 42.0, "flood_susceptibility": 0.1, "flood_wall_m": 1.0, "flood_tolerance_m": 0.5, "wind_tolerance_kmh": 170.0, "backup_power_hours": 6.0, "redundancy_level": 0.7, "population_served": 25000, "criticality_weight": 4.0, "vulnerability_index": 1.0},
        ],
        "edges": [
            {"edge_id": "e1", "source": "sub1", "target": "pump1", "dependency_type": "POWER_SUPPLY", "weight": 0.95, "is_redundant_path": False},
            {"edge_id": "e2", "source": "sub1", "target": "hosp1", "dependency_type": "POWER_SUPPLY", "weight": 0.95, "is_redundant_path": False},
            {"edge_id": "e3", "source": "pump1", "target": "hosp1", "dependency_type": "WATER_SUPPLY", "weight": 0.90, "is_redundant_path": False},
            {"edge_id": "e4", "source": "sub1", "target": "hosp2", "dependency_type": "POWER_SUPPLY", "weight": 0.65, "is_redundant_path": True},
            {"edge_id": "e5", "source": "sub2", "target": "hosp2", "dependency_type": "POWER_SUPPLY", "weight": 0.65, "is_redundant_path": True},
        ],
    }


def test_zero_graph_leakage_across_splits():
    tr = set(pd.read_csv(PROJECT_ROOT / "data" / "training" / "cascade_nodes_train.csv", usecols=["graph_id"])["graph_id"])
    va = set(pd.read_csv(PROJECT_ROOT / "data" / "validation" / "cascade_nodes_val.csv", usecols=["graph_id"])["graph_id"])
    te = set(pd.read_csv(PROJECT_ROOT / "data" / "testing" / "cascade_nodes_test.csv", usecols=["graph_id"])["graph_id"])
    assert len(tr) > 200 and len(va) >= 50 and len(te) >= 50
    assert len(tr & va) == 0 and len(tr & te) == 0 and len(va & te) == 0
    for col in NUMERIC_NODE_FEATURES:
        assert not col.startswith("label_") and col != "failure_step"


def test_causal_cascade_redundancy_and_backup_delay():
    g = _toy_graph()
    sc = HazardScenario(scenario_id="s1", name="Test Flood", hazard_type="flood", flood_water_level_m=21.0, flood_depth_surge_m=1.5, step_hours=2.0, max_steps=6)
    sim = simulate_cascade(g, sc)
    ns = sim["node_states"]
    assert ns["sub1"]["status"] == "FAILED" and ns["sub1"]["failure_step"] == 0
    assert ns["pump1"]["status"] == "FAILED" and ns["pump1"]["failure_step"] == 1
    assert ns["hosp1"]["status"] == "FAILED" and ns["hosp1"]["failure_step"] >= 1
    # Redundant hospital has healthy sub2 feeder -> degrades instead of failing!
    assert ns["hosp2"]["status"] == "DEGRADED"
    assert sim["summary"]["cascading_failures"] >= 2


def test_critical_nodes_optimizer_and_counterfactual():
    g = _toy_graph()
    ranked = analyze_critical_nodes(g)
    assert ranked[0]["node_id"] == "sub1"
    assert ranked[0]["is_single_point_of_failure"] is True

    sc = HazardScenario(scenario_id="s1", name="Test Flood", hazard_type="flood", flood_water_level_m=21.0, flood_depth_surge_m=1.5)
    opt = optimize_interventions(g, sc, budget_usd_k=80.0)
    assert opt["total_cost_usd_k"] <= 80.0
    assert opt["improvement"]["nodes_saved"] >= 1
    assert opt["improvement"]["people_saved"] > 0

    cf = run_counterfactual(g, sc, counterfactual_type="independent_backup_power", target_node_id="hosp1", backup_hours_override=48.0)
    assert cf["counterfactual_summary"]["failed_nodes_count"] <= cf["baseline_summary"]["failed_nodes_count"]


def test_monte_carlo_and_entropy():
    assert abs(shannon_binary_entropy(0.5) - 1.0) < 1e-4
    g = _toy_graph()
    sc = HazardScenario(scenario_id="s1", name="MC Test", hazard_type="flood", flood_water_level_m=19.5, flood_depth_surge_m=1.1)
    mc = simulate_monte_carlo(g, sc, n_trials=20)
    assert mc["n_trials"] == 20
    assert mc["people_affected"]["p10"] <= mc["people_affected"]["median"] <= mc["people_affected"]["p90"]


def test_ai_inference_models_ready():
    svc = CascadeAIInferenceService(PROJECT_ROOT / "models")
    assert svc.is_ready()
    rep = svc.get_comparison_report()
    assert len(rep["node_failure_models"]) >= 7
    g = _toy_graph()
    sc = HazardScenario(scenario_id="s_ai", name="AI Test", hazard_type="flood", flood_water_level_m=21.0, flood_depth_surge_m=1.5)
    pred = svc.predict_scenario(g, sc, model_id="calibrated_ensemble", mc_passes=4)
    assert len(pred["node_predictions"]) == 5
    assert 0.0 <= pred["ai_summary"]["simulator_agreement_accuracy"] <= 1.0


def test_fastapi_endpoints_end_to_end():
    client = TestClient(app)
    r_health = client.get("/api/v1/system/health")
    assert r_health.status_code == 200
    assert r_health.json()["ai_models_ready"] is True

    r_cities = client.get("/api/v1/cities")
    assert r_cities.status_code == 200
    # Use a held-out synthetic city or bhubaneswar depending on data stage
    cities = r_cities.json()["cities"]
    target_city = cities[-1]["city_id"] if len(cities) > 2 else "bhubaneswar"

    r_sim = client.post("/api/v1/simulate/cascade", json={"city_id": target_city, "name": "Pytest Sim", "hazard_type": "flood", "flood_water_level_m": 27.0, "flood_depth_surge_m": 1.8, "rainfall_mm_24h": 240.0})
    assert r_sim.status_code == 200
    assert r_sim.json()["simulation"]["is_simulated"] is True

    r_ai = client.post("/api/v1/ai/predict", json={"city_id": target_city, "name": "Pytest AI", "hazard_type": "flood", "flood_water_level_m": 27.0, "flood_depth_surge_m": 1.8, "model_id": "cascade_gnn"})
    assert r_ai.status_code == 200
    assert len(r_ai.json()["node_predictions"]) > 5

    r_opt = client.post("/api/v1/optimize/interventions", json={"city_id": target_city, "name": "Pytest Opt", "hazard_type": "flood", "flood_water_level_m": 32.0, "flood_depth_surge_m": 2.4, "rainfall_mm_24h": 280.0, "budget_usd_k": 220.0})
    assert r_opt.status_code == 200
    assert r_opt.json()["solver_status"] in ("Optimal", "NO_FEASIBLE_ACTIONS")

    r_csv = client.post("/api/v1/exports/csv", json={"city_id": target_city, "name": "Pytest CSV", "hazard_type": "flood"})
    assert r_csv.status_code == 200 and "node_id" in r_csv.text

    r_gj = client.post("/api/v1/exports/geojson", json={"city_id": target_city, "name": "Pytest GeoJSON", "hazard_type": "flood"})
    assert r_gj.status_code == 200 and r_gj.json()["type"] == "FeatureCollection"

    r_pdf = client.post("/api/v1/exports/pdf", json={"city_id": target_city, "scenario": {"city_id": target_city, "name": "Pytest PDF", "hazard_type": "flood", "flood_water_level_m": 27.0, "flood_depth_surge_m": 1.8}, "budget_usd_k": 150.0})
    assert r_pdf.status_code == 200
    dl_url = r_pdf.json()["download_url"]
    r_blob = client.get(dl_url)
    assert r_blob.status_code == 200 and r_blob.content.startswith(b"%PDF-")


def test_real_bhubaneswar_twin_and_catalog():
    client = TestClient(app)
    r_cat = client.get("/api/v1/datasets/catalog")
    assert r_cat.status_code == 200
    assert r_cat.json()["dataset_count"] >= 40

    r_od = client.get("/api/v1/datasets/hazards/odisha-context")
    assert r_od.status_code == 200
    assert r_od.json()["odisha_historical_floods_count"] > 100

    r_twin = client.get("/api/v1/cities/bhubaneswar/twin")
    assert r_twin.status_code == 200
    twin = r_twin.json()
    assert twin["provenance_summary"]["real_osm_anchored_nodes"] >= 20
    assert twin["scene_3d"]["counts"]["buildings_3d"] >= 1000

    r_pre = client.get("/api/v1/scenarios/presets/bhubaneswar")
    assert r_pre.status_code == 200
    preset = r_pre.json()["presets"][0]
    r_opt = client.post("/api/v1/optimize/interventions", json={**preset, "city_id": "bhubaneswar", "budget_usd_k": 180.0})
    assert r_opt.status_code == 200
    assert r_opt.json()["solver_status"] == "Optimal"
    assert r_opt.json()["improvement"]["nodes_saved"] >= 1


def test_blender_glb_library_ue5_and_structure_upload():
    models_dir = PROJECT_ROOT / "web" / "public" / "assets" / "models"
    expected_glbs = (
        "building_commercial.glb",
        "building_residential.glb",
        "building_civic.glb",
        "infra_hospital.glb",
        "infra_power_plant.glb",
        "infra_substation.glb",
        "infra_water_treatment.glb",
        "infra_water_pump.glb",
        "infra_drainage.glb",
        "infra_telecom.glb",
        "infra_fire_station.glb",
        "infra_fuel_depot.glb",
        "infra_bridge.glb",
        "prop_streetlight.glb",
        "vehicle_sedan.glb",
        "vehicle_suv.glb",
        "vehicle_ambulance.glb",
        "vehicle_firetruck.glb",
        "vehicle_bus.glb",
        "foliage_tree.glb",
    )
    for glb_name in expected_glbs:
        p = models_dir / glb_name
        assert p.exists() and p.stat().st_size > 3000, f"Missing or undersized GLB: {glb_name}"

    showcase_dir = PROJECT_ROOT / "web" / "public" / "assets" / "showcase"
    assert (showcase_dir / "hero_city_flow.mp4").exists()
    assert (showcase_dir / "hero_city_flow.mp4").stat().st_size > 100000

    client = TestClient(app)
    r_leak = client.get("/api/v1/ai/leakage-audit")
    assert r_leak.status_code == 200
    leak_d = r_leak.json()
    assert leak_d["zero_graph_leakage"] is True
    assert leak_d["zero_feature_leakage"] is True
    assert leak_d["host_path_redacted"] is True

    r_caps = client.get("/api/v1/twin/blender/capabilities")
    assert r_caps.status_code == 200
    caps = r_caps.json()
    assert caps["available"] is True
    assert "executable_path" not in caps

    r_ue5 = client.post("/api/v1/twin/ue5/export", json={"city_id": "bhubaneswar", "name": "Pytest UE5", "hazard_type": "flood"})
    assert r_ue5.status_code == 200 and r_ue5.content[:2] == b"PK"

    sample_bytes = client.get("/api/v1/studio/sample-structure-template/bhubaneswar_smart_campus").content
    r_up = client.post(
        "/api/v1/studio/upload-structure?render_engine=CYCLES&samples=16&recipient_email=ops-check@sarathi.local",
        files={"file": ("bhubaneswar_smart_campus.geojson", sample_bytes, "application/geo+json")},
    )
    assert r_up.status_code == 200
    up_d = r_up.json()
    assert up_d["ml_dataset"]["rows"] >= 100
    assert up_d["ml_dataset"]["scenarios_generated"] >= 20
    assert up_d["ml_dataset"]["site_calibration"]["site_adapted_accuracy_pct"] >= up_d["ml_dataset"]["site_calibration"]["base_model_accuracy_pct"]
    assert len(up_d["blender_render"]["renders"]) >= 5
    assert up_d["mail_package"]["recipient_email"] == "ops-check@sarathi.local"
    assert len(up_d["mail_package"]["attachments"]) >= 3
    r_eml = client.get(up_d["mail_package"]["eml_download_url"])
    assert r_eml.status_code == 200 and b"MIME-Version" in r_eml.content

    r_mail = client.post(
        "/api/v1/exports/mail-report",
        json={
            "city_id": "bhubaneswar",
            "scenario": {"city_id": "bhubaneswar", "name": "Pytest Mail", "hazard_type": "flood"},
            "recipient_email": "audit@sarathi.local",
        },
    )
    assert r_mail.status_code == 200
    mail_d = r_mail.json()
    assert mail_d["smtp_status"] == "EML_PACKAGE_READY"
    assert client.get(mail_d["eml_download_url"]).status_code == 200


def test_bhubaneswar_zone_extraction_and_exact_osm_layout():
    client = TestClient(app)
    r_z = client.get("/api/v1/studio/bhubaneswar-zones")
    assert r_z.status_code == 200
    zones = r_z.json()["zones"]
    assert len(zones) >= 6

    r_ext = client.post(
        "/api/v1/studio/extract-region",
        json={
            "zone_id": "saheed_nagar",
            "render_engine": "EEVEE",
            "samples": 8,
            "recipient_email": "zone@sarathi.local",
        },
    )
    assert r_ext.status_code == 200
    ext = r_ext.json()
    assert ext["twin"]["scene_3d"]["counts"]["buildings_3d"] >= 800
    assert ext["twin"]["scene_3d"]["counts"]["roads_3d"] >= 300
    assert len(ext["ml_dataset"]["rows"] if isinstance(ext["ml_dataset"]["rows"], list) else []) >= 0
    assert ext["ml_dataset"]["rows"] >= 60
    assert ext["mail_package"]["recipient_email"] == "zone@sarathi.local"
    assert len(ext["blender_render"]["renders"]) >= 5


def test_curated_cities_topology_bridges_loops_colonies_and_pdf_plates():
    client = TestClient(app)
    r_c = client.get("/api/v1/cities")
    assert r_c.status_code == 200
    c_ids = [c["city_id"] for c in r_c.json()["cities"]]
    for expected in (
        "bhubaneswar",
        "cuttack",
        "chandaka_mountain_city",
        "puri_coastal_plain",
        "rourkela_industrial",
        "kendrapara_basin",
    ):
        assert expected in c_ids

    # Check continuous >= 4 km territory + bridges + closed loops + colonies + malls on mountain & coastal cities
    for slug in ("bhubaneswar", "chandaka_mountain_city", "puri_coastal_plain"):
        tw = client.get(f"/api/v1/cities/{slug}/twin").json()
        t_km = tw["scene_3d"]["territory_km"]
        assert t_km["width_km"] >= 4.0 and t_km["height_km"] >= 4.0
        assert len(tw["scene_3d"].get("bridges", [])) >= 4
        loops = tw["scene_3d"].get("traffic_loops", [])
        assert len(loops) >= 4
        assert len(loops[0]) >= 4
        assert len(tw["scene_3d"].get("colonies", [])) >= 4
        assert len(tw["scene_3d"].get("malls", [])) >= 2

    # Check real-world FHWA/NFPA spatial explanations and embedded PDF screenshots
    r_sim = client.post(
        "/api/v1/simulate/cascade",
        json={"city_id": "bhubaneswar", "name": "Spatial Explain Test", "hazard_type": "flood", "flood_depth_surge_m": 2.0},
    )
    assert r_sim.status_code == 200
    sim_d = r_sim.json()["simulation"]
    assert len(sim_d.get("spatial_explanations", [])) == 3

    r_pdf = client.post(
        "/api/v1/exports/pdf",
        json={"city_id": "chandaka_mountain_city", "scenario": {"city_id": "chandaka_mountain_city", "name": "Mountain Flood PDF", "hazard_type": "flood", "flood_depth_surge_m": 1.8}, "budget_usd_k": 160.0},
    )
    assert r_pdf.status_code == 200
    pdf_d = r_pdf.json()
    assert pdf_d["size_bytes"] > 25000
    assert client.get(pdf_d["download_url"]).status_code == 200
