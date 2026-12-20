"""Critical Node Analysis, Exact MILP Intervention Optimizer & Counterfactual Engine."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

import networkx as nx
import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

from simulation.cascade_engine import (
    HazardScenario,
    InterventionAction,
    build_nx_graph,
    simulate_cascade,
)


def analyze_critical_nodes(graph_dict: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Runs leave-one-out exact cascade simulation for every node in the graph,
    combining causal cascade reach with topological graph centrality.
    """
    nodes = graph_dict.get("nodes", [])
    g = build_nx_graph(graph_dict)
    # Collapse MultiDiGraph to simple DiGraph for topological centrality
    dg = nx.DiGraph()
    for n in nodes:
        dg.add_node(n["node_id"])
    for u, v in g.edges():
        dg.add_edge(u, v)

    try:
        betweenness = nx.betweenness_centrality(dg)
    except Exception:
        betweenness = {n["node_id"]: 0.0 for n in nodes}
    try:
        pagerank = nx.pagerank(dg, alpha=0.85)
    except Exception:
        pagerank = {n["node_id"]: 0.0 for n in nodes}

    results: List[Dict[str, Any]] = []
    for n in nodes:
        nid = n["node_id"]
        scen = HazardScenario(
            scenario_id=f"loo_{nid}",
            name=f"Single-Node Failure: {n.get('name', nid)}",
            hazard_type="custom_outage",
            explicit_failed_nodes=[nid],
            max_steps=6,
        )
        sim = simulate_cascade(graph_dict, scen)
        summ = sim["summary"]

        # Single-point-of-failure: removing this node causes >= 1 downstream cascading failure
        is_spof = summ["cascading_failures"] >= 1
        composite = (
            summ["weighted_impact_score"] * 12.0
            + summ["hospitals_offline"] * 25.0
            + summ["cascading_failures"] * 6.0
            + summ["estimated_people_affected"] / 5000.0
        )

        results.append({
            "node_id": nid,
            "name": n.get("name", nid),
            "sector": n["sector"],
            "lon": n.get("lon"),
            "lat": n.get("lat"),
            "elevation_m": n.get("elevation_m"),
            "population_served": float(n.get("population_served", 0.0)),
            "in_degree": int(dg.in_degree(nid)),
            "out_degree": int(dg.out_degree(nid)),
            "betweenness_centrality": round(float(betweenness.get(nid, 0.0)), 4),
            "pagerank": round(float(pagerank.get(nid, 0.0)), 4),
            "downstream_failed_count": summ["cascading_failures"],
            "total_failed_count": summ["failed_nodes_count"],
            "max_cascade_depth": summ["max_cascade_depth"],
            "hospitals_offline": summ["hospitals_offline"],
            "estimated_people_affected": summ["estimated_people_affected"],
            "service_disruption_pct": summ["service_disruption_pct"],
            "is_single_point_of_failure": is_spof,
            "criticality_index": round(composite, 2),
        })

    results.sort(key=lambda r: r["criticality_index"], reverse=True)
    for idx, item in enumerate(results, 1):
        item["rank"] = idx
    return results


def generate_candidate_interventions(
    graph_dict: Dict[str, Any],
    baseline_sim: Dict[str, Any],
) -> List[InterventionAction]:
    """Generates realistic engineering interventions targeted at threatened/failed nodes."""
    node_map = {n["node_id"]: n for n in graph_dict.get("nodes", [])}
    node_states = baseline_sim["node_states"]
    candidates: List[InterventionAction] = []

    for nid, st in node_states.items():
        if st["status"] == "OPERATIONAL":
            continue
        n = node_map[nid]
        sec = n["sector"]
        name = n.get("name", nid)

        # 1. Flood protection (modular barrier or equipment elevation/caisson flood-proofing)
        if st["failure_step"] == 0 and st["inundation_depth_m"] > 0:
            req_m = round(max(1.2, st["inundation_depth_m"] + 0.6), 1)
            cost = 45.0 if sec in ("substation", "water_treatment", "hospital") else 30.0
            barrier_title = (
                f"Deploy Modular Flood Barrier (+{req_m}m) at {name}"
                if req_m <= 3.5
                else f"Elevate & Flood-Proof Critical Equipment (+{req_m}m) at {name}"
            )
            candidates.append(
                InterventionAction(
                    action_id=f"barrier_{nid}",
                    target_node_id=nid,
                    action_type="INSTALL_FLOOD_BARRIER",
                    cost_usd_k=cost,
                    title=barrier_title,
                    description=f"Raises flood protection clearance by +{req_m}m to prevent direct inundation.",
                    extra_flood_wall_m=req_m,
                )
            )

        # 2. Mobile generator / battery backup for cascading power failures
        if "POWER_SUPPLY" in st.get("causal_reason", "") or sec in ("hospital", "water_pump", "water_treatment", "telecom_tower"):
            cost = 35.0 if sec in ("hospital", "water_treatment") else 22.0
            candidates.append(
                InterventionAction(
                    action_id=f"gen_{nid}",
                    target_node_id=nid,
                    action_type="DEPLOY_MOBILE_GENERATOR",
                    cost_usd_k=cost,
                    title=f"Deploy Mobile Backup Generator (+24h) at {name}",
                    description="Provides 24h independent backup generation to break upstream grid dependency.",
                    extra_backup_hours=24.0,
                )
            )

        # 3. Redundant power feeder bypass for key hubs
        if sec in ("substation", "water_treatment", "hospital", "telecom_tower") and st["failure_step"] and st["failure_step"] > 0:
            candidates.append(
                InterventionAction(
                    action_id=f"bypass_{nid}",
                    target_node_id=nid,
                    action_type="ADD_REDUNDANT_FEEDER",
                    cost_usd_k=55.0,
                    title=f"Activate Redundant Tie-Feeder Bypass for {name}",
                    description="Reroutes power through an alternate healthy substation bus.",
                    bypass_power_source=True,
                )
            )

        # 4. Rapid crew early restoration at step 1 for upstream failed nodes
        if st["failure_step"] == 0 and sec in ("substation", "power_plant", "bridge", "water_pump"):
            candidates.append(
                InterventionAction(
                    action_id=f"crew_{nid}",
                    target_node_id=nid,
                    action_type="RESTORE_NODE_EARLY",
                    cost_usd_k=65.0 if sec in ("substation", "power_plant") else 40.0,
                    title=f"Pre-Position Rapid Restoration Crew at {name}",
                    description="Restores node functionality by t=1 (2h) before downstream batteries exhaust.",
                    early_restore_step=1,
                )
            )

        # 5. Wind & Treefall Corridor Strengthening
        low_reason = st.get("causal_reason", "").lower()
        if "wind" in low_reason or "cyclone" in low_reason or "tree" in low_reason:
            candidates.append(
                InterventionAction(
                    action_id=f"struct_{nid}",
                    target_node_id=nid,
                    action_type="STRENGTHEN_STRUCTURE",
                    cost_usd_k=36.0 if sec in ("substation", "telecom_tower") else 26.0,
                    title=f"Clear Tree Corridor & Bury Cables (+85 km/h wind safety) at {name}",
                    description="Trims hazardous roadside trees and braces outdoor switchgear against cyclone gusts.",
                    extra_wind_kmh=85.0,
                )
            )

        # 6. Seismic Base-Isolation & Frame Bracing (Earthquakes)
        if "earthquake" in low_reason or "collapse" in low_reason or "sinking" in low_reason:
            candidates.append(
                InterventionAction(
                    action_id=f"seismic_{nid}",
                    target_node_id=nid,
                    action_type="SEISMIC_RETROFIT",
                    cost_usd_k=44.0 if sec in ("hospital", "substation", "water_treatment", "power_plant") else 30.0,
                    title=f"Install Seismic Base-Isolation & Flexible Pipe Joints at {name}",
                    description="Reinforces structural frame columns and adds seismic expansion joints so buildings and utility pipes do not collapse.",
                    extra_flood_wall_m=0.4,
                )
            )

    return candidates


def optimize_interventions(
    graph_dict: Dict[str, Any],
    scenario: HazardScenario,
    budget_usd_k: float = 150.0,
    custom_candidates: Optional[List[InterventionAction]] = None,
) -> Dict[str, Any]:
    """
    Evaluates individual marginal impact savings for candidate interventions, solves an exact
    0-1 MILP Knapsack via PuLP under budget & per-node exclusivity constraints, and verifies
    true before-vs-after causal simulation outcomes.
    """
    baseline = simulate_cascade(graph_dict, scenario)
    base_sum = baseline["summary"]
    candidates = custom_candidates if custom_candidates is not None else generate_candidate_interventions(graph_dict, baseline)

    # Filter out candidates more expensive than total budget
    feasible = [c for c in candidates if c.cost_usd_k <= budget_usd_k]
    if not feasible:
        return {
            "budget_usd_k": budget_usd_k,
            "total_cost_usd_k": 0.0,
            "solver": "SciPy_HiGHS_MILP",
            "solver_status": "NO_FEASIBLE_ACTIONS",
            "baseline_summary": base_sum,
            "optimized_summary": base_sum,
            "selected_interventions": [],
            "evaluated_candidates": [],
            "improvement": {
                "people_saved": 0,
                "nodes_saved": 0,
                "hospitals_saved": 0,
                "disruption_reduction_pct": 0.0,
            },
        }

    node_meta_map: Dict[str, Dict[str, Any]] = {
        n["node_id"]: n for n in graph_dict.get("nodes", [])
    }
    out_edges_map: Dict[str, List[str]] = {}
    for e in graph_dict.get("edges", []):
        out_edges_map.setdefault(e["source"], []).append(e["target"])
    base_states = baseline.get("node_states", {})

    # Score each candidate's true causal marginal value + exact supported facilities via simulator
    scored: List[Tuple[InterventionAction, float, Dict[str, Any]]] = []
    for act in feasible:
        sim_act = simulate_cascade(graph_dict, scenario, interventions=[act])
        s = sim_act["summary"]
        sim_act_states = sim_act.get("node_states", {})
        people_saved = max(0, base_sum["estimated_people_affected"] - s["estimated_people_affected"])
        weight_saved = max(0.0, base_sum["weighted_impact_score"] - s["weighted_impact_score"])
        hosp_saved = max(0, base_sum["hospitals_offline"] - s["hospitals_offline"])
        nodes_saved = max(0, base_sum["failed_nodes_count"] - s["failed_nodes_count"])
        value_score = weight_saved * 15.0 + hosp_saved * 40.0 + people_saved / 2500.0 + nodes_saved * 4.0

        supported_if_fixed: List[Dict[str, Any]] = []
        still_unsupported_count = 0
        for nid, st_after in sim_act_states.items():
            st_before = base_states.get(nid, {})
            after_ok = st_after.get("status") == "OPERATIONAL"
            before_bad = st_before.get("status") in ("FAILED", "DEGRADED")
            if before_bad and after_ok:
                nd_info = node_meta_map.get(nid, {})
                supported_if_fixed.append({
                    "node_id": nid,
                    "name": st_after.get("name", nd_info.get("name", nid)),
                    "sector": st_after.get("sector", nd_info.get("sector", "facility")),
                    "population_served": int(nd_info.get("population_served", 0) or 0),
                    "relationship": "Direct Protection Target" if nid == act.target_node_id else "Downstream Facility Supported",
                    "previous_failure_reason": st_before.get("causal_reason", "Outage under baseline hazard"),
                })
            elif not after_ok:
                still_unsupported_count += 1
        supported_if_fixed.sort(key=lambda x: (0 if x["relationship"].startswith("Direct") else 1, -x["population_served"]))

        target_info = node_meta_map.get(act.target_node_id, {})
        scored.append((
            act,
            round(value_score, 3),
            {
                "action_id": act.action_id,
                "target_node_id": act.target_node_id,
                "target_node_name": target_info.get("name", act.target_node_id),
                "target_sector": target_info.get("sector", "facility"),
                "action_type": act.action_type,
                "title": act.title,
                "description": act.description,
                "cost_usd_k": act.cost_usd_k,
                "marginal_people_saved": people_saved,
                "marginal_nodes_saved": nodes_saved,
                "marginal_hospitals_saved": hosp_saved,
                "value_score": round(value_score, 3),
                "cost_efficiency": round(value_score / max(act.cost_usd_k, 1.0), 4),
                "supported_nodes_if_fixed": supported_if_fixed,
                "downstream_unlocked_count": sum(1 for x in supported_if_fixed if x["node_id"] != act.target_node_id),
                "still_unsupported_count": still_unsupported_count,
            },
        ))

    # Keep only positively impactful candidates if any exist
    useful = [x for x in scored if x[1] > 0]
    pool = useful if useful else scored

    # Solve exact 0-1 MILP via SciPy HiGHS: maximize total value subject to cost <= budget and <= 1 action per node
    n_vars = len(pool)
    c_obj = np.array([-float(val) for _, val, _ in pool], dtype=np.float64)
    a_rows = []
    ub_vals = []

    # Budget constraint
    a_rows.append([float(act.cost_usd_k) for act, _, _ in pool])
    ub_vals.append(float(budget_usd_k))

    # At most 1 intervention per target node
    by_node: Dict[str, List[int]] = {}
    for idx, (act, _, _) in enumerate(pool):
        by_node.setdefault(act.target_node_id, []).append(idx)
    for nid, indices in by_node.items():
        if len(indices) > 1:
            row = [0.0] * n_vars
            for idx in indices:
                row[idx] = 1.0
            a_rows.append(row)
            ub_vals.append(1.0)

    constraints = LinearConstraint(np.array(a_rows, dtype=np.float64), -np.inf, np.array(ub_vals, dtype=np.float64))
    res = milp(
        c=c_obj,
        integrality=np.ones(n_vars, dtype=int),
        bounds=Bounds(0.0, 1.0),
        constraints=constraints,
    )

    selected_actions: List[InterventionAction] = []
    if res.success and res.x is not None:
        selected_actions = [pool[i][0] for i in range(n_vars) if res.x[i] >= 0.5]
    selected_ids = {a.action_id for a in selected_actions}
    solver_status = "Optimal" if res.success else f"Status_{res.status}"

    # Verify true joint impact via full causal simulation!
    optimized_sim = simulate_cascade(graph_dict, scenario, interventions=selected_actions)
    opt_sum = optimized_sim["summary"]
    total_cost = round(sum(a.cost_usd_k for a in selected_actions), 2)
    remaining_budget = round(max(0.0, float(budget_usd_k) - total_cost), 2)
    selected_targets = {a.target_node_id: a for a in selected_actions}
    cheapest_fix_by_node: Dict[str, InterventionAction] = {}
    for cand_act in candidates:
        cur_best = cheapest_fix_by_node.get(cand_act.target_node_id)
        if cur_best is None or cand_act.cost_usd_k < cur_best.cost_usd_k:
            cheapest_fix_by_node[cand_act.target_node_id] = cand_act

    evaluated_sorted = sorted([meta for _, _, meta in scored], key=lambda m: m["value_score"], reverse=True)
    for m in evaluated_sorted:
        m["selected"] = m["action_id"] in selected_ids
        unlocked = int(m.get("downstream_unlocked_count", 0))
        t_name = m.get("target_node_name", m["target_node_id"])
        if m["selected"]:
            m["why_decision"] = (
                f"Chosen for {t_name}: directly protects it and unlocks {unlocked} downstream facilities, "
                f"saving {m['marginal_people_saved']:,} residents for ${m['cost_usd_k']}k."
            )
        elif m["target_node_id"] in selected_targets:
            chosen_act = selected_targets[m["target_node_id"]]
            m["why_decision"] = (
                f"Skipped because {t_name} is already protected by '{chosen_act.title}' (${chosen_act.cost_usd_k}k)."
            )
        elif float(m["cost_usd_k"]) > remaining_budget:
            m["why_decision"] = (
                f"Skipped due to budget limit: costs ${m['cost_usd_k']}k (remaining budget ${remaining_budget}k); "
                f"if funded, it would save {m['marginal_nodes_saved']} facilities and {m['marginal_people_saved']:,} people."
            )
        else:
            m["why_decision"] = (
                f"Lower priority under ${budget_usd_k}k cap: other actions protected more people or hospitals per $1k."
            )

    opt_states = optimized_sim.get("node_states", {})
    directly_protected: List[Dict[str, Any]] = []
    cascade_supported: List[Dict[str, Any]] = []
    still_unsupported: List[Dict[str, Any]] = []

    for nid, st_after in opt_states.items():
        st_before = base_states.get(nid, {})
        nd_info = node_meta_map.get(nid, {})
        pop_srv = int(nd_info.get("population_served", 0) or 0)
        after_status = st_after.get("status", "OPERATIONAL")
        before_bad = st_before.get("status") in ("FAILED", "DEGRADED")
        if after_status == "OPERATIONAL" and nid in selected_targets:
            act_here = selected_targets[nid]
            directly_protected.append({
                "node_id": nid,
                "name": st_after.get("name", nd_info.get("name", nid)),
                "sector": st_after.get("sector", nd_info.get("sector", "facility")),
                "population_served": pop_srv,
                "action_title": act_here.title,
                "cost_usd_k": act_here.cost_usd_k,
                "reason": f"Directly protected by {act_here.title} against baseline outage.",
            })
        elif after_status == "OPERATIONAL" and before_bad:
            upstream_supporters = [
                selected_targets[eid_src].title
                for e in graph_dict.get("edges", [])
                if e.get("target") == nid and (eid_src := e.get("source")) in selected_targets
            ]
            cascade_supported.append({
                "node_id": nid,
                "name": st_after.get("name", nd_info.get("name", nid)),
                "sector": st_after.get("sector", nd_info.get("sector", "facility")),
                "population_served": pop_srv,
                "supported_by": upstream_supporters[0] if upstream_supporters else "Protected upstream feeder network",
                "reason": f"Kept working because upstream supply stayed online instead of: {st_before.get('causal_reason', 'cascade loss')}.",
            })
        elif after_status != "OPERATIONAL":
            ch_act = cheapest_fix_by_node.get(nid)
            deps_count = len(out_edges_map.get(nid, []))
            still_unsupported.append({
                "node_id": nid,
                "name": st_after.get("name", nd_info.get("name", nid)),
                "sector": st_after.get("sector", nd_info.get("sector", "facility")),
                "population_served": pop_srv,
                "status": after_status,
                "causal_reason": st_after.get("causal_reason", "Exposed beyond current protection scope"),
                "downstream_dependents_count": deps_count,
                "cheapest_fix_title": ch_act.title if ch_act else None,
                "cheapest_fix_cost_usd_k": ch_act.cost_usd_k if ch_act else None,
            })

    still_unsupported.sort(key=lambda x: (-x["population_served"], -x["downstream_dependents_count"]))
    over_budget_high_impact = [
        {
            "action_id": act.action_id,
            "target_node_id": act.target_node_id,
            "target_node_name": node_meta_map.get(act.target_node_id, {}).get("name", act.target_node_id),
            "title": act.title,
            "cost_usd_k": act.cost_usd_k,
            "needed_extra_budget_usd_k": round(max(0.0, float(act.cost_usd_k) - float(budget_usd_k)), 1),
        }
        for act in candidates
        if float(act.cost_usd_k) > float(budget_usd_k)
    ][:6]

    return {
        "budget_usd_k": budget_usd_k,
        "total_cost_usd_k": total_cost,
        "solver": "SciPy_HiGHS_MILP",
        "solver_status": solver_status,
        "baseline_simulation": baseline,
        "optimized_simulation": optimized_sim,
        "baseline_summary": base_sum,
        "optimized_summary": opt_sum,
        "selected_interventions": [m for m in evaluated_sorted if m["selected"]],
        "evaluated_candidates": evaluated_sorted[:20],
        "support_overview": {
            "directly_protected": directly_protected,
            "cascade_supported": cascade_supported,
            "still_unsupported": still_unsupported,
            "over_budget_options": over_budget_high_impact,
            "why_plan_chosen": (
                f"Under a ${budget_usd_k}k limit, HiGHS MILP spent ${total_cost}k across {len(selected_actions)} highest-leverage fixes, "
                f"directly hardening {len(directly_protected)} sites and indirectly supporting {len(cascade_supported)} downstream services "
                f"while leaving {len(still_unsupported)} lower-priority or under-budgeted sites still exposed."
            ),
        },
        "improvement": {
            "people_saved": base_sum["estimated_people_affected"] - opt_sum["estimated_people_affected"],
            "nodes_saved": base_sum["failed_nodes_count"] - opt_sum["failed_nodes_count"],
            "hospitals_saved": base_sum["hospitals_offline"] - opt_sum["hospitals_offline"],
            "disruption_reduction_pct": round(base_sum["service_disruption_pct"] - opt_sum["service_disruption_pct"], 2),
            "resilience_debt_reduced": round(base_sum["resilience_debt_index"] - opt_sum["resilience_debt_index"], 1),
        },
    }


def run_counterfactual(
    graph_dict: Dict[str, Any],
    base_scenario: HazardScenario,
    counterfactual_type: str,
    target_node_id: Optional[str] = None,
    secondary_node_id: Optional[str] = None,
    backup_hours_override: float = 48.0,
    budget_override_k: float = 200.0,
) -> Dict[str, Any]:
    """Computes an exact side-by-side counterfactual comparison using the causal engine."""
    baseline = simulate_cascade(graph_dict, base_scenario)
    cf_graph = {
        **{k: v for k, v in graph_dict.items() if k not in ("nodes", "edges")},
        "nodes": [dict(n) for n in graph_dict.get("nodes", [])],
        "edges": [dict(e) for e in graph_dict.get("edges", [])],
    }
    cf_scenario = HazardScenario(
        scenario_id=f"{base_scenario.scenario_id}_cf",
        name=f"Counterfactual ({counterfactual_type})",
        hazard_type=base_scenario.hazard_type,
        flood_water_level_m=base_scenario.flood_water_level_m,
        flood_depth_surge_m=base_scenario.flood_depth_surge_m,
        flood_center=base_scenario.flood_center,
        flood_radius_km=base_scenario.flood_radius_km,
        wind_gust_kmh=base_scenario.wind_gust_kmh,
        rainfall_mm_24h=base_scenario.rainfall_mm_24h,
        explicit_failed_nodes=list(base_scenario.explicit_failed_nodes),
        step_hours=base_scenario.step_hours,
        max_steps=base_scenario.max_steps,
    )
    interventions: List[InterventionAction] = []
    explanation = ""

    if counterfactual_type == "substation_also_fails" and target_node_id:
        if target_node_id not in cf_scenario.explicit_failed_nodes:
            cf_scenario.explicit_failed_nodes.append(target_node_id)
        explanation = f"Counterfactual simultaneously fails {target_node_id} at t=0."
    elif counterfactual_type == "independent_backup_power" and target_node_id:
        interventions.append(
            InterventionAction(
                action_id=f"cf_backup_{target_node_id}",
                target_node_id=target_node_id,
                action_type="DEPLOY_MOBILE_GENERATOR",
                cost_usd_k=40.0,
                title=f"Independent {backup_hours_override:.0f}h Backup at {target_node_id}",
                description="Counterfactual independent solar+battery/diesel autonomy.",
                extra_backup_hours=backup_hours_override,
            )
        )
        explanation = f"Counterfactual equips {target_node_id} with +{backup_hours_override:.0f}h independent backup power."
    elif counterfactual_type == "restore_node_first" and target_node_id:
        interventions.append(
            InterventionAction(
                action_id=f"cf_restore_{target_node_id}",
                target_node_id=target_node_id,
                action_type="RESTORE_NODE_EARLY",
                cost_usd_k=45.0,
                title=f"Early t=1 Restoration of {target_node_id}",
                description="Counterfactual priority repair restoring service at step 1.",
                early_restore_step=1,
            )
        )
        explanation = f"Counterfactual restores {target_node_id} at t=1 (2h) ahead of downstream failure."
    elif counterfactual_type == "add_alternate_route" and target_node_id and secondary_node_id:
        cf_graph["edges"].append({
            "edge_id": f"cf_route_{secondary_node_id}_{target_node_id}",
            "source": secondary_node_id,
            "target": target_node_id,
            "dependency_type": "POWER_SUPPLY",
            "weight": 0.9,
            "is_redundant_path": True,
            "provenance": "COUNTERFACTUAL_ALTERNATE_LINK",
        })
        explanation = f"Counterfactual adds redundant supply link from {secondary_node_id} -> {target_node_id}."
    elif counterfactual_type == "budget_scaled":
        opt = optimize_interventions(cf_graph, cf_scenario, budget_usd_k=budget_override_k)
        cf_sim = opt["optimized_simulation"]
        explanation = f"Counterfactual applies MILP-optimal portfolio under ${budget_override_k:.0f}k budget ({len(opt['selected_interventions'])} actions)."
        return {
            "counterfactual_type": counterfactual_type,
            "explanation": explanation,
            "baseline_summary": baseline["summary"],
            "counterfactual_summary": cf_sim["summary"],
            "baseline_simulation": baseline,
            "counterfactual_simulation": cf_sim,
            "delta": {
                "people_delta": cf_sim["summary"]["estimated_people_affected"] - baseline["summary"]["estimated_people_affected"],
                "nodes_delta": cf_sim["summary"]["failed_nodes_count"] - baseline["summary"]["failed_nodes_count"],
                "hospitals_delta": cf_sim["summary"]["hospitals_offline"] - baseline["summary"]["hospitals_offline"],
                "disruption_delta_pct": round(cf_sim["summary"]["service_disruption_pct"] - baseline["summary"]["service_disruption_pct"], 2),
            },
            "node_status_diffs": _diff_node_states(baseline["node_states"], cf_sim["node_states"]),
            "optimizer_details": opt["selected_interventions"],
        }
    else:
        # Swap failed asset counterfactual
        if target_node_id:
            cf_scenario.explicit_failed_nodes = [target_node_id]
            explanation = f"Counterfactual shifts initial trigger exclusively to {target_node_id}."

    cf_sim = simulate_cascade(cf_graph, cf_scenario, interventions=interventions)
    return {
        "counterfactual_type": counterfactual_type,
        "explanation": explanation,
        "baseline_summary": baseline["summary"],
        "counterfactual_summary": cf_sim["summary"],
        "baseline_simulation": baseline,
        "counterfactual_simulation": cf_sim,
        "delta": {
            "people_delta": cf_sim["summary"]["estimated_people_affected"] - baseline["summary"]["estimated_people_affected"],
            "nodes_delta": cf_sim["summary"]["failed_nodes_count"] - baseline["summary"]["failed_nodes_count"],
            "hospitals_delta": cf_sim["summary"]["hospitals_offline"] - baseline["summary"]["hospitals_offline"],
            "disruption_delta_pct": round(cf_sim["summary"]["service_disruption_pct"] - baseline["summary"]["service_disruption_pct"], 2),
        },
        "node_status_diffs": _diff_node_states(baseline["node_states"], cf_sim["node_states"]),
    }


def _diff_node_states(base_states: Dict[str, Any], cf_states: Dict[str, Any]) -> List[Dict[str, Any]]:
    diffs = []
    for nid, bst in base_states.items():
        cst = cf_states.get(nid)
        if not cst:
            continue
        if bst["status"] != cst["status"] or bst["failure_step"] != cst["failure_step"]:
            diffs.append({
                "node_id": nid,
                "name": bst["name"],
                "sector": bst["sector"],
                "baseline_status": bst["status"],
                "counterfactual_status": cst["status"],
                "baseline_step": bst["failure_step"],
                "counterfactual_step": cst["failure_step"],
                "counterfactual_reason": cst["causal_reason"],
            })
    return diffs
