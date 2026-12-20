"""HTML-to-PDF Executive Resilience Report Engine for S.A.R.A.T.H.I / CASCADETWIN."""

from __future__ import annotations

import base64
import html
import os
import shutil
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from cascadetwin.runtime import utc_now

CHROME_CANDIDATES = [
    Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
    Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    Path("/usr/bin/chromium"),
    Path("/usr/bin/chromium-browser"),
    Path("/usr/bin/google-chrome"),
]


def _find_browser_executable() -> Optional[Path]:
    env_bin = os.environ.get("CHROME_BIN", "").strip()
    if env_bin and Path(env_bin).is_file():
        return Path(env_bin)
    for exe_name in ("chromium", "chromium-browser", "google-chrome", "msedge", "chrome"):
        w = shutil.which(exe_name)
        if w:
            return Path(w)
    for cand in CHROME_CANDIDATES:
        if cand.exists() and cand.is_file():
            return cand
    return None


def _esc(val: Any) -> str:
    return html.escape(str(val if val is not None else "Not available"))


_SECTOR_PLAIN = {
    "power_plant": "Power Plant",
    "substation": "Power Substation",
    "water_treatment": "Water Treatment Plant",
    "water_pump": "Water Pump Station",
    "wastewater_drainage": "Drainage Pump",
    "road_hub": "Main Road Junction",
    "bridge": "River Bridge",
    "telecom_tower": "Mobile Tower",
    "fuel_logistics": "Fuel Depot",
    "hospital": "Hospital",
    "fire_station": "Fire Station",
    "school": "School",
}


def _plain_en(raw: Any) -> str:
    if raw is None:
        return "Not available"
    txt = str(raw).strip()
    if not txt:
        return "Not available"
    if txt.lower() in _SECTOR_PLAIN:
        return _SECTOR_PLAIN[txt.lower()]
    repl = (
        ("DIRECT_HAZARD_FAILURE", "Hit directly by disaster wave, wind, or tremor"),
        ("CASCADE_FAILURE", "Stopped because an upstream supply broke"),
        ("DEGRADED_OPERATION", "Running on reduced backup power"),
        ("INTERVENTION_RESTORED", "Protected and kept online by relief team"),
        ("STRUCTURAL_COLLAPSE", "Collapsed under severe ground shaking"),
        ("SEISMIC_COLLAPSE", "Sank and collapsed during earthquake"),
        ("TREEFALL_BLOCKADE", "Blocked by cyclone-felled trees"),
        ("POWER_SUPPLY", "electricity"),
        ("WATER_SUPPLY", "water supply"),
        ("DRAINAGE_PROTECTION", "storm drainage"),
        ("TRANSPORT_ACCESS", "road access"),
        ("TELECOM_CONTROL", "communication link"),
        ("FUEL_BACKUP", "backup fuel"),
        ("custom_outage", "Manual failure test"),
        ("earthquake", "Strong earthquake & structural shaking"),
        ("tsunami", "Ocean tsunami wave surge"),
        ("flood", "Flood and heavy rain"),
        ("cyclone", "Severe cyclone, treefall & high wind"),
        ("grid_failure", "Power grid outage"),
        ("compound", "Combined storm and flood"),
        ("CascadeGNN-JK", "Connected Network AI"),
        ("MetaEnsemble", "Combined AI Forecast"),
        ("Meta Ensemble", "Combined AI Forecast"),
        ("XGBRegressor", "People Impact Estimator"),
        ("XGBoost", "Decision Tree Model"),
        ("RandomForest", "Forest Model"),
        ("LogisticRegression", "Simple Baseline Model"),
        ("NFPA/backup exhaustion", "backup generator fuel ran out"),
    )
    for k, v in repl:
        txt = txt.replace(k, v)
    return txt.replace("_", " ").strip()


def _why_fix_first(c: Dict[str, Any]) -> str:
    """Translates graph centrality & cascade reach into clear plain-English prioritization reasoning."""
    sector = _plain_en(c.get("sector")).lower()
    down = int(c.get("downstream_failed_count", 0) or 0)
    ppl = int(c.get("estimated_people_affected", 0) or 0)
    spof = bool(c.get("is_single_point_of_failure"))
    parts: List[str] = []
    if down > 0:
        parts.append(f"Losing this {sector} disconnects {down} downstream facilities.")
    else:
        parts.append(f"Critical single-site disruption directly hits {ppl:,} residents.")
    if spof:
        parts.append("No automatic bypass line exists, so failures cascade immediately unless hardened.")
    else:
        parts.append("Secondary backup feed buys partial repair time under heavy load.")
    return " ".join(parts)


def _why_intervention_works(a: Dict[str, Any]) -> str:
    """Explains in clear language how each optimizer-selected action stops downstream cascades."""
    title = str(a.get("title") or "").lower()
    ppl = int(a.get("marginal_people_saved", 0) or 0)
    nodes = int(a.get("marginal_nodes_saved", 0) or 0)
    if "generator" in title or "backup" in title or "battery" in title:
        mech = "Provides independent emergency electricity so critical pumps and lights keep running even when grid lines drop."
    elif "flood" in title or "wall" in title or "barrier" in title or "flood-proof" in title:
        mech = "Seals out rising storm water and prevents equipment short-circuits."
    elif "seismic" in title or "brace" in title or "quake" in title or "isolation" in title:
        mech = "Reinforces frame columns and pipe joints to stop structural collapse and snapped utility cables."
    elif "clear" in title or "tree" in title or "wind" in title or "corridor" in title:
        mech = "Clears hazardous roadside trees and hardens overhead lines against extreme wind gusts."
    else:
        mech = "Pre-positions repair capacity and bypass feeds so upstream disruptions do not reach dependent buildings."
    return f"{mech} Keeps {nodes} facilities working for {ppl:,} residents."


def _clean_png_b64(raw_b64: Optional[str]) -> Optional[str]:
    if not raw_b64:
        return None
    cleaned = raw_b64.strip()
    mime = "image/png"
    if cleaned.startswith("data:image/"):
        head, cleaned = cleaned.split(",", 1)
        if "jpeg" in head or "jpg" in head:
            mime = "image/jpeg"
    try:
        raw = base64.b64decode(cleaned, validate=True)
        if raw.startswith(b"\x89PNG\r\n\x1a\n"):
            return f"data:image/png;base64,{base64.b64encode(raw).decode('ascii')}"
        if raw.startswith(b"\xff\xd8\xff"):
            return f"data:image/jpeg;base64,{base64.b64encode(raw).decode('ascii')}"
        return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
    except Exception:
        return None


def _clean_pdf_city_label(raw: Any) -> str:
    txt = str(raw or "City Resilience Twin").strip()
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
    ):
        txt = txt.replace(bad, "").replace("  ", " ")
    return txt.strip(" ,:-•&") or "City Resilience Map"


def build_resilience_report_html(
    *,
    report_id: str,
    city_name: str,
    scenario: Dict[str, Any],
    simulation: Dict[str, Any],
    critical_nodes: List[Dict[str, Any]],
    optimization: Optional[Dict[str, Any]] = None,
    ai_prediction: Optional[Dict[str, Any]] = None,
    model_report: Optional[Dict[str, Any]] = None,
    screenshot_b64: Optional[str] = None,
    visual_plates: Optional[List[Dict[str, str]]] = None,
) -> str:
    summ = simulation.get("summary", {})
    timeline = simulation.get("timeline", [])
    spatial_exp = simulation.get("spatial_explanations", [])
    clean_img = _clean_png_b64(screenshot_b64)

    cleaned_plates: List[Dict[str, str]] = []
    clean_city_title = _clean_pdf_city_label(city_name)
    if clean_img:
        cleaned_plates.append({
            "title": f"{clean_city_title} — Live Krypton 3D Snapshot",
            "caption": "Captured directly from your active Krypton Studio 3D scene (buildings, hazard state, and active layers).",
            "src": clean_img,
        })
    for vp in visual_plates or []:
        c_b64 = _clean_png_b64(vp.get("b64"))
        if c_b64:
            cleaned_plates.append({
                "title": _clean_pdf_city_label(_plain_en(vp.get("title", "Selected City Model View"))),
                "caption": _clean_pdf_city_label(_plain_en(vp.get("caption", ""))),
                "src": c_b64,
            })

    spatial_rows = "\n".join(
        f"<tr><td><b>{_esc(_plain_en(sp.get('zone_title')))}</b></td>"
        f"<td class='mono'>{sp.get('failed_assets', 0)} of {sp.get('total_assets', 0)} offline ({sp.get('degraded_assets', 0)} on backup)</td>"
        f"<td class='mono'>{sp.get('max_inundation_m', 0)} m</td>"
        f"<td>{_esc(_plain_en(sp.get('what_happening')))}</td></tr>"
        for sp in spatial_exp
    )
    spatial_html = (
        f"""
        <div class="section">
          <h2>2. What Is Happening Across Different Parts of the City</h2>
          <table><thead><tr><th>Area</th><th>Facility Status</th><th>Deepest Water</th><th>Plain Summary</th></tr></thead><tbody>{spatial_rows}</tbody></table>
        </div>
        """
        if spatial_rows else ""
    )

    gallery_html = ""
    if cleaned_plates:
        cards = "\n".join(
            f"""<div class="vis-card">
                  <div class="vis-title">{_esc(pl['title'])}</div>
                  <img src="{pl['src']}" alt="{_esc(pl['title'])}"/>
                  <div class="vis-cap"><b>What Is Shown &amp; Why:</b> {_esc(pl['caption'])}</div>
                </div>"""
            for pl in cleaned_plates[:6]
        )
        gallery_html = f"""
        <div class="section">
          <h2>Zoomed Visual Evidence From Main Disaster Sources &amp; Protection Plan</h2>
          <p class="muted" style="margin:0 0 6px;">Each snapshot zooms directly onto critical affected hubs or protective measures inside your active 3D city model, explaining what broke, why it happened, and what stayed protected.</p>
          <div class="vis-grid">{cards}</div>
        </div>
        """

    timeline_rows = "\n".join(
        f"<tr><td class='mono'>Hour {e.get('hour', 0):.1f}</td>"
        f"<td><b>{_esc(_plain_en(e.get('name')))}</b><br><span class='muted'>{_esc(_plain_en(e.get('sector')))}</span></td>"
        f"<td><span class='pill'>{_esc(_plain_en(e.get('event')))}</span></td>"
        f"<td>{_esc(_plain_en(e.get('reason')))}</td></tr>"
        for e in timeline[:30]
    )

    crit_rows = "\n".join(
        f"<tr><td class='mono'>#{c.get('rank')}</td>"
        f"<td><b>{_esc(_plain_en(c.get('name')))}</b><br><span class='muted'>{_esc(_plain_en(c.get('sector')))}</span></td>"
        f"<td class='mono'>{c.get('downstream_failed_count')} dependent facilities</td>"
        f"<td class='mono'>{int(c.get('estimated_people_affected', 0)):,}</td>"
        f"<td>{'No backup (single point)' if c.get('is_single_point_of_failure') else 'Has backup path'}</td>"
        f"<td>{_esc(_why_fix_first(c))}</td></tr>"
        for c in critical_nodes[:12]
    )

    opt_html = ""
    if optimization:
        imp = optimization.get("improvement", {})
        actions = optimization.get("selected_interventions", [])
        act_rows = "\n".join(
            f"<tr><td><b>{_esc(_plain_en(a.get('title')))}</b></td><td class='mono'>${a.get('cost_usd_k')}k</td>"
            f"<td class='mono'>{int(a.get('marginal_people_saved', 0)):,} people</td><td class='mono'>{a.get('marginal_nodes_saved')} facilities</td>"
            f"<td>{_esc(_why_intervention_works(a))}</td></tr>"
            for a in actions
        )
        opt_html = f"""
        <div class="section">
          <h2>5. Best Protection Plan — Why Each Fix Is Recommended (Before vs After)</h2>
          <div class="kpi-grid">
            <div class="kpi"><div class="kl">Budget Used</div><div class="kv">${optimization.get('total_cost_usd_k', 0)}k of ${optimization.get('budget_usd_k', 0)}k</div></div>
            <div class="kpi"><div class="kl">People Kept Safe</div><div class="kv good">+{int(imp.get('people_saved', 0)):,}</div></div>
            <div class="kpi"><div class="kl">Facilities Saved</div><div class="kv good">+{imp.get('nodes_saved', 0)}</div></div>
            <div class="kpi"><div class="kl">Service Loss Reduced</div><div class="kv good">{imp.get('disruption_reduction_pct', 0)}% less</div></div>
          </div>
          <table><thead><tr><th>Recommended Protection</th><th>Cost</th><th>People Helped</th><th>Facilities Saved</th><th>Why Recommended &amp; How It Protects</th></tr></thead><tbody>{act_rows}</tbody></table>
        </div>
        """

    ml_html = ""
    if model_report and model_report.get("node_failure_models"):
        m_rows = "\n".join(
            f"<tr><td><b>{_esc(_plain_en(m.get('model')))}</b></td><td class='mono'>{round(float(m.get('roc_auc', 0)) * 100, 1)}%</td>"
            f"<td class='mono'>{round(float(m.get('pr_auc', 0)) * 100, 1)}%</td><td class='mono'>{round(float(m.get('f1', 0)) * 100, 1)}%</td>"
            f"<td class='mono'>{round(float(m.get('cascade_only_roc_auc', 0)) * 100, 1)}%</td><td class='mono'>{round(float(m.get('brier_score', 0)), 3)}</td></tr>"
            for m in model_report["node_failure_models"]
        )
        ml_html = f"""
        <div class="section">
          <h2>6. Forecast Model Accuracy on Test Cities</h2>
          <table><thead><tr><th>Model Name</th><th>Overall Score</th><th>High-Risk Score</th><th>Balance Score</th><th>Domino Prediction</th><th>Error Margin</th></tr></thead><tbody>{m_rows}</tbody></table>
        </div>
        """

    hero_block = gallery_html

    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>S.A.R.A.T.H.I — Neon Resilience Report</title>
<style>
  @page {{ size: A4; margin: 12mm; }}
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 10.5px; line-height: 1.42; margin: 0; }}
  .header {{ background: linear-gradient(135deg, #050507 0%, #111116 100%); color: #f8fafc; padding: 16px 18px; border-radius: 10px; margin-bottom: 12px; border-left: 5px solid #ffffff; box-shadow: 0 4px 16px rgba(0,0,0,0.22); }}
  .header h1 {{ margin: 0 0 4px; font-size: 17px; letter-spacing: 0.02em; }}
  .sub {{ color: #e4e4e7; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; }}
  .disclaimer {{ background: #f8fafc; border: 1px solid #cbd5e1; color: #334155; padding: 7px 11px; border-radius: 6px; font-size: 9.5px; margin-bottom: 12px; }}
  .kpi-grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }}
  .kpi {{ background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px; }}
  .kl {{ font-size: 8.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }}
  .kv {{ font-size: 14px; font-weight: 700; margin-top: 2px; color: #0f172a; font-variant-numeric: tabular-nums; }}
  .kv.good {{ color: #047857; }}
  .kv.bad {{ color: #be123c; }}
  .section {{ margin-bottom: 12px; page-break-inside: avoid; }}
  h2 {{ font-size: 12.5px; border-bottom: 2px solid #14532d; padding-bottom: 4px; margin: 0 0 7px; color: #0f172a; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 9.5px; font-variant-numeric: tabular-nums; }}
  th {{ background: #e2e8f0; text-align: left; padding: 5px 7px; border-bottom: 1px solid #94a3b8; }}
  td {{ padding: 4.5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  .mono {{ font-family: Consolas, monospace; }}
  .muted {{ color: #64748b; font-size: 8.5px; }}
  .pill {{ display: inline-block; padding: 1px 6px; border-radius: 99px; background: #eef5f0; color: #14532d; font-weight: 700; font-size: 8.5px; }}
  .vis-grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 6px; }}
  .vis-card {{ border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #050507; page-break-inside: avoid; }}
  .vis-title {{ background: #0c0c10; color: #ffffff; font-size: 9.5px; font-weight: 700; padding: 5px 8px; border-bottom: 1px solid rgba(255,255,255,0.14); }}
  .vis-card img {{ width: 100%; height: 184px; object-fit: cover; display: block; }}
  .vis-cap {{ background: #f8fafc; padding: 6px 8px; font-size: 8.8px; line-height: 1.38; color: #1e293b; }}
</style>
</head>
<body>
  <div class="header">
    <div class="sub">S.A.R.A.T.H.I &bull; KRYPTON STUDIO PDF REPORT &bull; HYDROGEN SIMULATION ENGINE</div>
    <h1>{_esc(clean_city_title)} — {_esc(_clean_pdf_city_label(_plain_en(scenario.get('name', 'Scenario Analysis'))))}</h1>
    <div style="font-size:9.5px;opacity:0.85">Report ID: {_esc(report_id)} &bull; Generated: {_esc(utc_now())} &bull; Event: {_esc(_plain_en(scenario.get('hazard_type')))}</div>
  </div>
  <div class="disclaimer">
    <b>SIMULATED PLANNING REPORT:</b> Elevation, population, buildings, and roads come from public maps. Outage chains are simulated to help plan protection and are not live emergency warnings.
  </div>
  <div class="section">
    <h2>1. Summary of Impact on City &amp; People</h2>
    <div class="kpi-grid">
      <div class="kpi"><div class="kl">Facilities Offline</div><div class="kv bad">{summ.get('failed_nodes_count', 0)} of {summ.get('total_nodes', 0)}</div></div>
      <div class="kpi"><div class="kl">Knock-On Failures</div><div class="kv">{summ.get('cascading_failures', 0)} ({summ.get('max_cascade_depth', 0)} waves)</div></div>
      <div class="kpi"><div class="kl">Estimated People Impacted</div><div class="kv bad">{int(summ.get('estimated_people_affected', 0)):,}</div></div>
      <div class="kpi"><div class="kl">Services Disrupted</div><div class="kv">{summ.get('service_disruption_pct', 0)}%</div></div>
    </div>
    <div style="font-size:9.5px;color:#334155;margin-top:4px;">
      <b>Key Incident Findings:</b> {summ.get('direct_failures_t0', summ.get('direct_failures', 0))} facilities hit directly by the hazard triggered {summ.get('cascading_failures', 0)} secondary knock-on outages across power, water, and road networks{f"; {summ.get('collapsed_nodes_count', 0)} buildings suffered structural collapse and snapped utility lines" if summ.get('collapsed_nodes_count', 0) > 0 else ''}{f"; {len(summ.get('blocked_road_node_ids', []))} major roads were cut off by debris/treefall" if len(summ.get('blocked_road_node_ids', [])) > 0 else ''}.
    </div>
  </div>
  {hero_block}
  {spatial_html}
  <div class="section">
    <h2>3. Order of Failures Over Time &amp; How They Broke</h2>
    <table><thead><tr><th>Time</th><th>Facility</th><th>What Happened</th><th>How It Broke &amp; Why</th></tr></thead><tbody>{timeline_rows}</tbody></table>
  </div>
  <div class="section">
    <h2>4. Most Important Facilities to Protect First (And Why)</h2>
    <table><thead><tr><th>Priority</th><th>Facility</th><th>Downstream Damage</th><th>People Affected</th><th>Backup Status</th><th>Why Fix This First</th></tr></thead><tbody>{crit_rows}</tbody></table>
  </div>
  {opt_html}
  {ml_html}
</body>
</html>"""


def generate_city_model_plate_b64(
    twin: Dict[str, Any],
    simulation: Dict[str, Any],
    optimization: Optional[Dict[str, Any]] = None,
    mode: str = "impact",
) -> Optional[str]:
    """Renders a city-accurate 2.5D terrain, bridge, colony, flood, and asset-status PNG plate (base64)."""
    try:
        import io
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
    except Exception:
        return None

    scene = twin.get("scene_3d", {})
    elev = np.array(scene.get("terrain_elevation_m") or [[18.0] * 24 for _ in range(24)], dtype=float)
    bbox = scene.get("bbox_lonlat") or [85.75, 20.22, 85.90, 20.36]
    minx, miny, maxx, maxy = [float(v) for v in bbox[:4]]

    low_mem = bool(os.environ.get("SARATHI_LOW_MEM", "").strip() == "1" or os.environ.get("RENDER"))
    fig, ax = plt.subplots(figsize=(6.4, 3.9), dpi=92 if low_mem else 105)
    fig.patch.set_facecolor("#050507")
    ax.set_facecolor("#050507")

    cmap = "terrain" if mode == "dry" else "gist_earth"
    ax.imshow(elev, extent=[minx, maxx, miny, maxy], origin="lower", cmap=cmap, alpha=0.88, aspect="auto")

    # Coastal sandy beach & ocean shoreline overlay for Coastal Beach maps
    if bool(twin.get("has_coastal_sea") or scene.get("has_coastal_sea") or twin.get("city_slug") == "puri_coastal_plain"):
        dx_span = maxx - minx
        ax.axvspan(minx + dx_span * 0.56, minx + dx_span * 0.74, color="#f0d998", alpha=0.72, zorder=1)
        ax.axvspan(minx + dx_span * 0.74, maxx, color="#0694c9", alpha=0.78, zorder=1)

    # Buildings footprint scatter so every map shows rich density in exported PDF
    bldgs = scene.get("buildings") or []
    if bldgs:
        bxs, bys = [], []
        step = max(1, len(bldgs) // 1600)
        for b in bldgs[::step]:
            pts = b.get("polygon") or []
            if pts:
                bxs.append(pts[0][0])
                bys.append(pts[0][1])
        if bxs:
            ax.scatter(bxs, bys, s=3.5, c="#e2e8f0", alpha=0.55, linewidths=0, zorder=2)

    # Flood depth contour fill (skipped on dry earthquakes; dry earthquakes show shaking intensity instead)
    h_type = str(simulation.get("hazard", {}).get("hazard_type") or "").lower()
    if mode in ("impact", "protected") and h_type != "earthquake":
        flood_lvl = float(simulation.get("hazard", {}).get("flood_water_level_m", 0.0) or 0.0)
        surge = float(simulation.get("hazard", {}).get("flood_depth_surge_m", 1.2) or 1.2)
        if flood_lvl <= 0.1 and elev.size:
            flood_lvl = float(np.percentile(elev, 22)) + surge * 0.65
        depth = np.maximum(0.0, flood_lvl - elev)
        depth_mask = np.ma.masked_where(depth < 0.05, depth)
        ax.imshow(depth_mask, extent=[minx, maxx, miny, maxy], origin="lower", cmap="Blues", vmin=0.0, vmax=3.5, alpha=0.65, aspect="auto")

    # Roads & full-span bridges
    for rd in (scene.get("roads") or [])[:500]:
        pts = rd.get("coords") or rd.get("pts") or []
        if len(pts) >= 2:
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            is_br = bool(rd.get("is_bridge") or rd.get("bridge") == "yes")
            ax.plot(xs, ys, color="#fbbf24" if is_br else "#94a3b8", linewidth=1.3 if is_br else 0.45, alpha=0.92 if is_br else 0.45)

    for br in (scene.get("bridges") or []):
        pts = br.get("coords") or br.get("pts") or []
        if len(pts) >= 2:
            ax.plot([p[0] for p in pts], [p[1] for p in pts], color="#f59e0b", linewidth=2.2, alpha=0.95)

    # Colonies & Malls polygons/centers
    for col in (scene.get("colonies") or []):
        ax.scatter(col.get("lon", minx), col.get("lat", miny), s=48, marker="s", facecolor="#22d3ee", edgecolor="#0f172a", linewidth=0.7, alpha=0.85, zorder=4)
    for ml in (scene.get("malls") or []):
        ax.scatter(ml.get("lon", minx), ml.get("lat", miny), s=65, marker="D", facecolor="#e879f9", edgecolor="#0f172a", linewidth=0.8, alpha=0.95, zorder=5)

    # Infrastructure nodes by operational state
    protected_ids = {a.get("node_id") for a in ((optimization or {}).get("selected_actions") or [])}
    st_map = simulation.get("node_states", {})
    for n in twin.get("nodes", []):
        nid = n["node_id"]
        lon, lat = n.get("lon"), n.get("lat")
        if lon is None or lat is None:
            continue
        status = st_map.get(nid, {}).get("status", "OPERATIONAL")
        if mode == "dry":
            clr, sz = "#34d399", 26
        elif mode == "protected" and nid in protected_ids:
            clr, sz = "#2dd4bf", 64
        elif status == "FAILED":
            clr, sz = "#f43f5e", 46
        elif status == "DEGRADED":
            clr, sz = "#f59e0b", 36
        else:
            clr, sz = "#10b981", 26
        ax.scatter(lon, lat, s=sz, c=clr, edgecolors="#ffffff", linewidths=0.7, zorder=6)
        if mode == "protected" and nid in protected_ids:
            ax.scatter(lon, lat, s=165, facecolors="none", edgecolors="#2dd4bf", linewidths=1.3, zorder=6)

    title_tag = {
        "dry": "Before Flood (Dry City)",
        "impact": "During Peak Flood & Outages",
        "protected": "With Protections Active",
    }.get(mode, mode.title())
    ax.set_title(f"{_clean_pdf_city_label(twin.get('city_name', 'City Map'))} — {title_tag}", color="#f8fafc", fontsize=9.5, pad=6, fontweight="bold")
    ax.set_xticks([])
    ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_edgecolor("#334155")

    buf = io.BytesIO()
    plt.tight_layout(pad=0.35)
    fig.savefig(buf, format="png", facecolor=fig.get_facecolor())
    plt.close(fig)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _render_fast_native_pdf(out_pdf_path: Path, context: Dict[str, Any]) -> Path:
    """Pure-Python low-memory executive PDF generator using Matplotlib PdfPages (~25 MB RAM, zero Chromium)."""
    import io
    import textwrap
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages

    out_pdf_path.parent.mkdir(parents=True, exist_ok=True)
    report_id = str(context.get("report_id") or "sarathi_report")
    city_name = str(context.get("city_name") or "Krypton Studio")
    scenario = context.get("scenario") or {}
    simulation = context.get("simulation") or {}
    optimization = context.get("optimization") or {}
    critical_nodes = context.get("critical_nodes") or {}
    ai_prediction = context.get("ai_prediction") or None
    screenshot_b64 = context.get("screenshot_b64")
    visual_plates = list(context.get("visual_plates") or [])

    summary = simulation.get("summary") or {}
    hazard_label = _plain_en(scenario.get("hazard_type") or simulation.get("hazard_type") or simulation.get("hazard", {}).get("hazard_type") or "Flood")
    baseline = optimization.get("baseline") or {}
    post = optimization.get("post_intervention") or {}
    imp = optimization.get("improvement") or {}
    selected_actions = list(optimization.get("selected_interventions") or optimization.get("selected_actions") or [])
    node_states = simulation.get("node_states") or {}
    failed_nodes = [
        (nid, st)
        for nid, st in node_states.items()
        if str(st.get("status", "")).upper() in ("FAILED", "DEGRADED")
    ]
    failed_nodes.sort(key=lambda item: (int(item[1].get("failure_step") if item[1].get("failure_step") is not None else 99), -int(item[1].get("population_served") or 0)))

    with PdfPages(str(out_pdf_path)) as pdf:
        # Page 1: Executive Brief & Cascade Impact Breakdown
        fig = plt.figure(figsize=(8.27, 11.69), dpi=110)
        fig.patch.set_facecolor("#ffffff")
        ax = fig.add_axes([0.05, 0.04, 0.90, 0.92])
        ax.axis("off")

        y = 0.955
        hdr_bg = plt.Rectangle((0.0, 0.915), 1.0, 0.085, facecolor="#0f172a", edgecolor="none", transform=ax.transAxes, zorder=1)
        ax.add_patch(hdr_bg)
        ax.text(0.02, 0.972, "S.A.R.A.T.H.I / CASCADETWIN — EXECUTIVE RESILIENCE BRIEF", fontsize=9.0, fontweight="bold", color="#34d399", zorder=2)
        ax.text(0.98, 0.972, f"{report_id} | {utc_now()[:16]}Z", fontsize=7.8, color="#cbd5e1", ha="right", zorder=2)
        ax.text(0.02, 0.942, f"{city_name}", fontsize=15.5, fontweight="bold", color="#ffffff", zorder=2)
        ax.text(0.02, 0.922, f"Scenario: {hazard_label} | Surge: {scenario.get('flood_depth_surge_m', 0)} m | Wind: {scenario.get('wind_gust_kmh', 0)} km/h | Budget: ${int(optimization.get('budget_usd_k', 160))}k", fontsize=8.3, color="#e2e8f0", parse_math=False, zorder=2)
        y = 0.890

        # KPI Cards Strip
        nodes_down = int(summary.get("failed_nodes_count", summary.get("nodes_failed", 0)) or 0)
        total_nodes = int(summary.get("total_nodes", len(node_states)) or 0)
        ppl_hit = int(summary.get("estimated_people_affected", summary.get("population_impacted", 0)) or 0)
        max_hops = int(summary.get("max_cascade_depth", summary.get("cascade_max_order", 0)) or 0)
        ppl_saved = int(imp.get("people_saved", optimization.get("population_saved", 0)) or 0)
        nodes_saved = int(imp.get("nodes_saved", optimization.get("nodes_saved", 0)) or 0)
        cost_used = float(optimization.get("total_cost_usd_k", optimization.get("budget_used_usd_k", 0)) or 0)

        kpis = [
            ("Facilities Offline", f"{nodes_down}/{total_nodes}", "#e11d48"),
            ("Residents Impacted", f"{ppl_hit:,}", "#d97706"),
            ("Cascade Depth", f"{max_hops} hops", "#4f46e5"),
            ("Saved w/ Plan", f"{ppl_saved:,} ppl", "#059669"),
        ]
        card_w = 0.235
        for idx, (lbl, val, clr) in enumerate(kpis):
            x0 = idx * 0.255
            rect = plt.Rectangle((x0, y - 0.055), card_w, 0.062, facecolor="#f8fafc", edgecolor="#e2e8f0", linewidth=1.0, transform=ax.transAxes)
            ax.add_patch(rect)
            ax.text(x0 + 0.012, y - 0.012, lbl.upper(), fontsize=7.5, fontweight="bold", color="#64748b", transform=ax.transAxes)
            ax.text(x0 + 0.012, y - 0.040, val, fontsize=12.5, fontweight="bold", color=clr, transform=ax.transAxes)
        y -= 0.088

        # Section 1: What Failed & Why
        ax.text(0.0, y, "1. Infrastructure Failures & Cascade Causes", fontsize=11, fontweight="bold", color="#0f172a")
        y -= 0.020
        if not failed_nodes:
            ax.text(0.0, y, "All critical facilities remain operational under the selected parameters.", fontsize=9, color="#059669")
            y -= 0.026
        else:
            for nid, st in failed_nodes[:8]:
                name = str(st.get("name") or nid)[:36]
                sec = _plain_en(st.get("sector"))
                step_num = st.get("failure_step")
                step_txt = f"Step {step_num}" if step_num is not None else "Active"
                reason = _plain_en(st.get("causal_reason") or st.get("reason") or "Disrupted by hazard or lost upstream power/water link.")
                line1 = f"[{st.get('status')}] {name} ({sec}) — {step_txt}"
                ax.text(0.005, y, line1, fontsize=8.5, fontweight="bold", color="#b91c1c" if st.get("status") == "FAILED" else "#b45309")
                y -= 0.015
                wrapped = textwrap.fill(f"Cause: {reason}", width=96)
                for wline in wrapped.splitlines()[:2]:
                    ax.text(0.02, y, wline, fontsize=7.8, color="#334155")
                    y -= 0.014
                y -= 0.005

        y -= 0.012
        # Section 2: Critical Nodes to Fix First
        ax.text(0.0, y, "2. Most Critical Assets to Protect First", fontsize=11, fontweight="bold", color="#0f172a")
        y -= 0.020
        crit_top = list(critical_nodes if isinstance(critical_nodes, list) else (critical_nodes or {}).get("top_critical_nodes") or [])[:5]
        for idx, c in enumerate(crit_top, start=1):
            cname = str(c.get("name") or c.get("node_id") or "Asset")[:38]
            why = textwrap.fill(_why_fix_first(c), width=94)
            down_cnt = int(c.get("downstream_failed_count", 0) or 0)
            est_ppl = int(c.get("estimated_people_affected", 0) or 0)
            ax.text(0.005, y, f"#{c.get('rank', idx)} {cname} — {down_cnt} dependents | {est_ppl:,} residents", fontsize=8.5, fontweight="bold", color="#1e293b")
            y -= 0.015
            for wline in why.splitlines()[:2]:
                ax.text(0.02, y, wline, fontsize=7.8, color="#475569")
                y -= 0.014
            y -= 0.004

        y -= 0.010
        # Section 3: Recommended Protection Plan
        if y > 0.16:
            b_down = int(baseline.get("failed_nodes_count", baseline.get("nodes_failed", nodes_down)) or 0)
            p_down = int(post.get("failed_nodes_count", post.get("nodes_failed", max(0, b_down - nodes_saved))) or 0)
            ax.text(0.0, y, f"3. Protection Action Plan (${int(cost_used)}k of ${int(optimization.get('budget_usd_k', 160))}k)", fontsize=11, fontweight="bold", color="#0f172a", parse_math=False)
            y -= 0.019
            ax.text(0.005, y, f"Result: Protects {nodes_saved} facilities ({b_down} down -> {p_down} down) and keeps {ppl_saved:,} residents served.", fontsize=8.2, color="#065f46", fontweight="bold")
            y -= 0.018
            for a in selected_actions[:4]:
                if y < 0.05:
                    break
                title = str(a.get("title") or a.get("node_name") or "Protection")[:48]
                cost = float(a.get("cost_usd_k", 0) or 0)
                why_act = textwrap.fill(_why_intervention_works(a), width=94)
                ax.text(0.005, y, f"+ {title} (${cost:.0f}k)", fontsize=8.3, fontweight="bold", color="#0f172a", parse_math=False)
                y -= 0.014
                for wline in why_act.splitlines()[:2]:
                    if y < 0.04:
                        break
                    ax.text(0.02, y, wline, fontsize=7.6, color="#334155")
                    y -= 0.013
                y -= 0.003

        if ai_prediction and y > 0.07:
            y -= 0.008
            ppl_hat = int(ai_prediction.get("predicted_population_impacted", 0) or 0)
            ax.text(0.0, y, f"4. AI Forecast Cross-Check: Predicted {ppl_hat:,} residents exposed (calibrated uncertainty envelope).", fontsize=8.3, fontweight="bold", color="#4f46e5")

        pdf.savefig(fig, facecolor="#ffffff")
        plt.close(fig)

        # Page 2+: Visual Evidence Plates (Live 3D snapshot + Generated City Topology Plates)
        all_images: List[Dict[str, str]] = []
        clean_snap = _clean_png_b64(screenshot_b64)
        if clean_snap:
            all_images.append({
                "title": f"{city_name} — Live 3D Studio Viewport",
                "caption": "Captured directly from active WebGL 3D digital twin showing structures, utility links, and hazard footprint.",
                "data_uri": clean_snap,
            })
        for p in visual_plates[:4]:
            c_uri = _clean_png_b64(p.get("b64"))
            if c_uri:
                all_images.append({
                    "title": str(p.get("title") or "Model View"),
                    "caption": str(p.get("caption") or ""),
                    "data_uri": c_uri,
                })

        for pair_idx in range(0, len(all_images), 2):
            batch = all_images[pair_idx:pair_idx + 2]
            pfig = plt.figure(figsize=(8.27, 11.69), dpi=92)
            pfig.patch.set_facecolor("#ffffff")
            pax = pfig.add_axes([0.05, 0.04, 0.90, 0.92])
            pax.axis("off")
            pax.text(0.0, 0.975, f"S.A.R.A.T.H.I Visual Evidence — {city_name}", fontsize=13, fontweight="bold", color="#0f172a")
            pax.text(1.0, 0.975, f"Page {2 + pair_idx // 2}", fontsize=8.5, color="#64748b", ha="right")

            for slot, item in enumerate(batch):
                top_y = 0.91 if slot == 0 else 0.46
                pax.text(0.0, top_y + 0.015, item["title"][:68], fontsize=10, fontweight="bold", color="#1e293b")
                pax.text(0.0, top_y - 0.008, item["caption"][:92], fontsize=8, color="#475569")
                try:
                    raw_bytes = base64.b64decode(item["data_uri"].split(",", 1)[1])
                    try:
                        from PIL import Image
                        import numpy as np
                        im = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                        im.thumbnail((920, 560))
                        img_arr = np.asarray(im)
                    except Exception:
                        img_arr = plt.imread(io.BytesIO(raw_bytes))
                    iax = pfig.add_axes([0.06, top_y - 0.37, 0.88, 0.34])
                    iax.imshow(img_arr)
                    iax.axis("off")
                except Exception:
                    pax.text(0.05, top_y - 0.15, "(Visual plate preview unavailable)", fontsize=8.5, color="#94a3b8")

            pdf.savefig(pfig, facecolor="#ffffff")
            plt.close(pfig)

    if not out_pdf_path.exists() or out_pdf_path.stat().st_size < 500:
        raise RuntimeError("Native PDF rendering failed to emit a valid PDF file.")
    return out_pdf_path


def render_html_to_pdf(
    html_str: str,
    out_pdf_path: Path,
    fallback_context: Optional[Dict[str, Any]] = None,
) -> Path:
    """Renders resilience report PDF via fast pure-Python vector/plate engine (or Chromium if SARATHI_HTML_PDF=1)."""
    out_pdf_path.parent.mkdir(parents=True, exist_ok=True)
    low_mem = bool(os.environ.get("SARATHI_LOW_MEM", "").strip() == "1" or os.environ.get("RENDER"))
    use_browser = bool(os.environ.get("SARATHI_HTML_PDF", "0").strip() == "1") and not low_mem
    if fallback_context is not None and not use_browser:
        return _render_fast_native_pdf(out_pdf_path, fallback_context)

    browser = None if low_mem else _find_browser_executable()
    if browser is not None:
        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp_html = Path(tmpdir) / f"report_{uuid.uuid4().hex[:8]}.html"
                tmp_html.write_text(html_str, encoding="utf-8")
                cmd = [
                    str(browser),
                    "--headless=new",
                    "--disable-gpu",
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-extensions",
                    "--disable-background-networking",
                    "--renderer-process-limit=1",
                    "--print-to-pdf-no-header",
                    f"--print-to-pdf={out_pdf_path}",
                    tmp_html.as_uri(),
                ]
                subprocess.run(cmd, check=True, timeout=14, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            if out_pdf_path.exists() and out_pdf_path.stat().st_size >= 500:
                return out_pdf_path
        except Exception:
            pass

    if fallback_context is not None:
        return _render_fast_native_pdf(out_pdf_path, fallback_context)
    raise RuntimeError("PDF rendering failed: browser unavailable and no native fallback context provided.")
