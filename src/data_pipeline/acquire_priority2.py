"""Priority 2 Real-World & Benchmark Infrastructure Acquisition: WRI Power Plants, CWC/NWDP Hydrology, EPANET, IEEE/Pandapower."""

from __future__ import annotations

import json
import math
import ssl
import sys
import urllib.request
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import pandas as pd
import pandapower as pp
import pandapower.networks as pn
import wntr

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from data_pipeline.acquire_priority1_a import download_file
from data_pipeline.catalog import DatasetCatalogManager, DatasetEntry, sha256_file, utc_date_iso

BHUBANESWAR_LAT = 20.2961
BHUBANESWAR_LON = 85.8245


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def acquire_wri_power_plants(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    elec_dir = PROJECT_ROOT / "data" / "raw" / "electricity"
    url = "https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv"
    raw_csv = elec_dir / "wri_global_power_plant_database_raw.csv"
    download_file(url, raw_csv, min_bytes=1_000_000)

    df = pd.read_csv(raw_csv, low_memory=False)
    india = df[df["country"] == "IND"].copy()
    india["dist_to_bhubaneswar_km"] = india.apply(
        lambda r: round(haversine_km(BHUBANESWAR_LAT, BHUBANESWAR_LON, float(r["latitude"]), float(r["longitude"])), 2)
        if pd.notna(r["latitude"]) and pd.notna(r["longitude"]) else np.nan,
        axis=1,
    )
    odisha_near = india[india["dist_to_bhubaneswar_km"] <= 350.0].sort_values("dist_to_bhubaneswar_km")
    proc_india = PROJECT_ROOT / "data" / "processed" / "wri_power_plants_india_processed.csv"
    proc_odisha = PROJECT_ROOT / "data" / "processed" / "wri_power_plants_odisha_corridor.csv"
    india.to_csv(proc_india, index=False)
    odisha_near.to_csv(proc_odisha, index=False)
    print(f"[WRI] Global={len(df)}, India={len(india)}, Within 350km of Bhubaneswar={len(odisha_near)}")

    catalog.register(
        DatasetEntry(
            dataset_id="wri_global_power_plant_database_raw",
            exact_name="WRI Global Power Plant Database v1.3.0",
            category="REAL_WORLD_OBSERVATIONS",
            source="World Resources Institute (GitHub output_database)",
            download_url=url,
            publisher="World Resources Institute",
            license="CC BY 4.0",
            download_date=dl_date,
            geographic_coverage="Global (filtered India & within 350 km of Bhubaneswar)",
            temporal_coverage="2021 v1.3.0 release",
            resolution="Plant point coordinates",
            units="MW (capacity), GWh (estimated/reported generation)",
            file_format="CSV",
            local_path=raw_csv.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=raw_csv.stat().st_size,
            sha256=sha256_file(raw_csv),
            description=f"Comprehensive global inventory of {len(df):,} power plants ({len(india):,} in India; {len(odisha_near)} within 350 km of Bhubaneswar) with fuel type and capacity.",
            quality_limitations="Contains power generation plants ONLY — does NOT represent distribution substations, feeder lines, or plant-to-pump circuit topology.",
            processing_history="Preserved unmodified global CSV; derived India and <=350 km Odisha corridor subsets.",
            intended_use="Macro generation supply context and realistic regional power generation capacities.",
            record_count=len(df),
            extra_metadata={"india_plants": len(india), "odisha_corridor_plants": len(odisha_near)},
        )
    )


def _summarize_cwc_stations(df: pd.DataFrame) -> List[Dict[str, Any]]:
    lat_col = next((c for c in df.columns if c.lower() in ("latitude", "lat")), None)
    lon_col = next((c for c in df.columns if c.lower() in ("longitude", "lon", "long")), None)
    st_col = next((c for c in df.columns if "station" in c.lower()), None)
    dist_col = next((c for c in df.columns if c.lower() == "district"), None)
    riv_col = next((c for c in df.columns if "river" in c.lower()), None)
    if not (lat_col and lon_col and st_col):
        return []
    sub = df[[st_col, lat_col, lon_col] + ([dist_col] if dist_col else []) + ([riv_col] if riv_col else [])].drop_duplicates(subset=[st_col])
    stations: List[Dict[str, Any]] = []
    for _, row in sub.iterrows():
        lat = pd.to_numeric(row[lat_col], errors="coerce")
        lon = pd.to_numeric(row[lon_col], errors="coerce")
        if pd.isna(lat) or pd.isna(lon):
            continue
        dkm = haversine_km(BHUBANESWAR_LAT, BHUBANESWAR_LON, float(lat), float(lon))
        stations.append({
            "station": str(row[st_col]),
            "district": str(row[dist_col]) if dist_col else "",
            "river": str(row[riv_col]) if riv_col else "",
            "lat": round(float(lat), 5),
            "lon": round(float(lon), 5),
            "dist_to_bhubaneswar_km": round(dkm, 2),
        })
    stations.sort(key=lambda x: x["dist_to_bhubaneswar_km"])
    return stations


def acquire_cwc_and_nwdp_hydrology(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    hydro_dir = PROJECT_ROOT / "data" / "raw" / "hydrology"
    rain_dir = PROJECT_ROOT / "data" / "raw" / "rainfall"

    nwdp_targets = [
        (
            "cwc_river_water_level_raw",
            "CWC Telemetry Hourly River Water Level — Mahanadi Basin (2021-2025)",
            "https://nwdp.nwic.gov.in/dataset/68600163-c5a0-4327-aa1a-fa7157b86cce/resource/c8e91c3f-9841-4e47-b0d8-5ec1bd32fab7/download/rwl_tel_hr_cwc_005_2021_2025.csv",
            hydro_dir / "cwc_river_water_level_raw.csv",
            "meters (Reduced Level / gauge water level)",
            "2021-2025 (Telemetry Hourly)",
        ),
        (
            "cwc_river_discharge_raw",
            "Odisha Water Dept Manual Daily River Discharge (2001-2025)",
            "https://nwdp.nwic.gov.in/dataset/7009cbb3-8ba4-4f57-9a98-76116283d936/resource/262560dc-4d86-4948-818f-8bb8d819a1e0/download/river_discharge_manual_daily_odisha_od_2001_2025.csv",
            hydro_dir / "cwc_river_discharge_raw.csv",
            "m3/s (cumecs)",
            "2001-2025 (Manual Daily)",
        ),
        (
            "cwc_reservoir_levels_raw",
            "CWC Odisha Reservoir Storage Manual Daily (1970-2025)",
            "https://nwdp.nwic.gov.in/dataset/48b101e1-f642-4730-9150-bfbccc3e34af/resource/8a0793de-d541-43c8-b7ad-b041f13c78e9/download/reservior_storage_manual_daily_cwc_od_1970_2025.csv",
            hydro_dir / "cwc_reservoir_levels_raw.csv",
            "MCM / meters",
            "1970-2025 (Manual Daily)",
        ),
        (
            "nwdp_odisha_rainfall_telemetry_hourly",
            "Odisha Telemetry Hourly Rainfall (2021-2025)",
            "https://nwdp.nwic.gov.in/dataset/1cc138cd-8511-45f6-8994-5704bff8b7cb/resource/c73ba1cb-e9e4-47ca-88e6-3623f78bf13c/download/rainfall_tel_hr_odisha_od_2021_2025.csv",
            rain_dir / "nwdp_odisha_rainfall_telemetry_hourly_raw.csv",
            "mm/hour",
            "2021-2025 (Telemetry Hourly)",
        ),
    ]

    station_audit: Dict[str, Any] = {}
    for ds_id, title, url, dest, units, temp_cov in nwdp_targets:
        try:
            download_file(url, dest, min_bytes=500)
            df = pd.read_csv(dest, low_memory=False)
            stations = _summarize_cwc_stations(df)
            nearest = stations[:5]
            station_audit[ds_id] = {"total_rows": len(df), "unique_stations": len(stations), "nearest_to_bhubaneswar": nearest}
            print(f"[NWDP] {dest.name}: rows={len(df)}, stations={len(stations)}, nearest={nearest[:2]}")

            # Export stations within 100km summary
            catalog.register(
                DatasetEntry(
                    dataset_id=ds_id,
                    exact_name=title,
                    category="REAL_WORLD_OBSERVATIONS",
                    source="National Water Informatics Centre (NWIC / CWC / Odisha Water Dept)",
                    download_url=url,
                    publisher="Government of India — National Water Data Portal",
                    license="Government Open Data License — India",
                    download_date=dl_date,
                    geographic_coverage="Odisha / Mahanadi River Basin (station-verified distances to Bhubaneswar)",
                    temporal_coverage=temp_cov,
                    resolution="Station point gauge",
                    units=units,
                    file_format="CSV",
                    local_path=dest.relative_to(PROJECT_ROOT).as_posix(),
                    file_size_bytes=dest.stat().st_size,
                    sha256=sha256_file(dest),
                    description=f"Official station hydrological observations ({len(df):,} rows across {len(stations)} verified station coordinates).",
                    quality_limitations="Gauges reflect specific river/reservoir station coordinates (e.g., Mahanadi/Alipingal/Tikarpara/Hirakud) and NOT un-gauged Bhubaneswar urban storm drains; station coordinates verified via Haversine.",
                    processing_history="Preserved unmodified CSV from nwdp.nwic.gov.in; verified station lat/lon proximity to Bhubaneswar.",
                    intended_use="River surge boundary forcing, upstream flood warning lead-time, and Odisha rainfall calibration.",
                    record_count=len(df),
                    extra_metadata={"unique_stations": len(stations), "nearest_5_to_bhubaneswar": nearest},
                )
            )
        except Exception as exc:
            print(f"[NWDP WARN] Failed {ds_id}: {exc}")

    (PROJECT_ROOT / "data" / "processed" / "cwc_station_coverage_audit.json").write_text(
        json.dumps(station_audit, indent=2), encoding="utf-8"
    )


def acquire_power_and_water_benchmarks(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()

    # 1. Pandapower IEEE / MATPOWER Power Grid Benchmarks + N-1 contingency experiments
    power_bench_dir = PROJECT_ROOT / "data" / "external" / "public_benchmarks" / "power"
    power_bench_dir.mkdir(parents=True, exist_ok=True)
    power_cases = {
        "ieee_case14": ("IEEE 14-Bus Test Case", pn.case14),
        "ieee_case30": ("IEEE 30-Bus Test Case", pn.case_ieee30),
        "ieee_case118": ("IEEE 118-Bus Test Case", pn.case118),
    }
    for key, (name, fn) in power_cases.items():
        net = fn()
        pp.runpp(net)
        # Run N-1 line contingency stress test to compute voltage/overload fragility
        contingency_rows = []
        for idx in net.line.index[:30]:
            net_c = fn()
            net_c.line.at[idx, "in_service"] = False
            try:
                pp.runpp(net_c)
                converged = True
                vmin = float(net_c.res_bus.vm_pu.min())
                max_loading = float(net_c.res_line.loading_percent.max()) if len(net_c.res_line) else 0.0
                undervoltage_buses = int((net_c.res_bus.vm_pu < 0.95).sum())
            except Exception:
                converged = False
                vmin = 0.0
                max_loading = 999.0
                undervoltage_buses = len(net_c.bus)
            contingency_rows.append({
                "outaged_line": int(idx),
                "from_bus": int(net.line.at[idx, "from_bus"]),
                "to_bus": int(net.line.at[idx, "to_bus"]),
                "ac_pf_converged": converged,
                "min_vm_pu": round(vmin, 4),
                "max_line_loading_pct": round(max_loading, 2),
                "undervoltage_buses": undervoltage_buses,
            })

        out_json = power_bench_dir / f"{key}_benchmark.json"
        payload = {
            "benchmark_name": name,
            "is_real_city_grid": False,
            "buses": int(len(net.bus)),
            "lines": int(len(net.line)),
            "generators": int(len(net.gen) + len(net.ext_grid)),
            "loads": int(len(net.load)),
            "total_load_mw": round(float(net.load.p_mw.sum()), 2),
            "baseline_min_vm_pu": round(float(net.res_bus.vm_pu.min()), 4),
            "n_minus_1_contingencies_tested": contingency_rows,
        }
        out_json.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        pp.to_json(net, str(power_bench_dir / f"{key}_pandapower.json"))

        catalog.register(
            DatasetEntry(
                dataset_id=f"benchmark_{key}",
                exact_name=f"{name} (Pandapower / MATPOWER Benchmark)",
                category="PUBLIC_BENCHMARK_DATA",
                source="Pandapower / IEEE Power System Test Cases",
                download_url="https://github.com/e2nIEE/pandapower/tree/master/pandapower/networks",
                publisher="IEEE / Fraunhofer IEE Pandapower",
                license="BSD-3-Clause",
                download_date=dl_date,
                geographic_coverage="Abstract Benchmark Topology (NOT Bhubaneswar real feeder grid)",
                temporal_coverage="Standard benchmark",
                resolution="Bus & transmission line level",
                units="MW, MVAr, p.u. voltage, % thermal loading",
                file_format="JSON",
                local_path=out_json.relative_to(PROJECT_ROOT).as_posix(),
                file_size_bytes=out_json.stat().st_size,
                sha256=sha256_file(out_json),
                description=f"Standard AC power flow & N-1 contingency benchmark ({payload['buses']} buses, {payload['lines']} lines, {payload['total_load_mw']} MW).",
                quality_limitations="Benchmark topology for grid fragility physics validation; does NOT depict Bhubaneswar CESU/TPCODL distribution lines.",
                processing_history="Loaded via pandapower.networks, solved AC power flow + N-1 line contingency experiments.",
                intended_use="Power-grid failure physics validation and voltage/overload cascade rules calibration.",
                record_count=payload["buses"],
            )
        )

    # 2. EPANET Example Water Networks from OpenWaterAnalytics + WNTR hydraulic pressure-driven stress sims
    water_bench_dir = PROJECT_ROOT / "data" / "external" / "public_benchmarks" / "water"
    water_bench_dir.mkdir(parents=True, exist_ok=True)
    ctx = ssl.create_default_context()
    # Fetch file list inside epanet-tests
    ep_urls = [
        ("Net1.inp", "https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net1.inp"),
        ("Net2.inp", "https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net2.inp"),
        ("Net3.inp", "https://raw.githubusercontent.com/OpenWaterAnalytics/EPANET/dev/example-networks/Net3.inp"),
    ]
    # Also check WNTR built-in networks or epanet-example-networks repo
    try:
        req = urllib.request.Request("https://api.github.com/repos/OpenWaterAnalytics/epanet-example-networks/contents/epanet-tests", headers={"User-Agent": "CASCADETWIN/1.0"})
        with urllib.request.urlopen(req, timeout=15, context=ctx) as r:
            for it in json.loads(r.read().decode("utf-8")):
                if it["name"].endswith(".inp") and len(ep_urls) < 6:
                    ep_urls.append((it["name"], it["download_url"]))
    except Exception:
        pass

    for fname, url in ep_urls:
        dest = water_bench_dir / fname
        try:
            download_file(url, dest, min_bytes=200)
            wn = wntr.network.WaterNetworkModel(str(dest))
            sim = wntr.sim.EpanetSimulator(wn)
            results = sim.run_sim()
            pressure_df = results.node["pressure"]
            summary = {
                "network_file": fname,
                "is_real_city_water_system": False,
                "junctions": int(wn.num_junctions),
                "pipes": int(wn.num_pipes),
                "pumps": int(wn.num_pumps),
                "tanks": int(wn.num_tanks),
                "reservoirs": int(wn.num_reservoirs),
                "mean_pressure_m": round(float(pressure_df.values.mean()), 3),
                "min_pressure_m": round(float(pressure_df.values.min()), 3),
            }
            # Simulate pump outage if pumps exist
            if wn.num_pumps > 0:
                pump_name = wn.pump_name_list[0]
                wn_fail = wntr.network.WaterNetworkModel(str(dest))
                wn_fail.get_link(pump_name).initial_status = wntr.network.LinkStatus.Closed
                res_fail = wntr.sim.EpanetSimulator(wn_fail).run_sim()
                p_fail = res_fail.node["pressure"]
                low_nodes = int((p_fail.iloc[-1] < 10.0).sum())
                summary["pump_outage_test"] = {
                    "closed_pump": pump_name,
                    "post_outage_min_pressure_m": round(float(p_fail.values.min()), 3),
                    "low_pressure_junctions_count": low_nodes,
                }
            sum_path = water_bench_dir / f"{dest.stem}_wntr_summary.json"
            sum_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
            print(f"[EPANET] {fname}: junctions={summary['junctions']}, pumps={summary['pumps']}, mean_P={summary['mean_pressure_m']}m")

            catalog.register(
                DatasetEntry(
                    dataset_id=f"benchmark_epanet_{dest.stem.lower()}",
                    exact_name=f"EPANET Water Benchmark {dest.stem}",
                    category="PUBLIC_BENCHMARK_DATA",
                    source="OpenWaterAnalytics / EPANET Example Networks",
                    download_url=url,
                    publisher="US EPA / OpenWaterAnalytics",
                    license="MIT / Public Domain",
                    download_date=dl_date,
                    geographic_coverage="Abstract Benchmark Topology (NOT Bhubaneswar WATCO system)",
                    temporal_coverage="24-48h hydraulic simulation",
                    resolution="Junction, pipe, pump, tank level",
                    units="meters head, LPS/GPM flow",
                    file_format="INP + JSON",
                    local_path=dest.relative_to(PROJECT_ROOT).as_posix(),
                    file_size_bytes=dest.stat().st_size,
                    sha256=sha256_file(dest),
                    description=f"Hydraulic benchmark ({summary['junctions']} junctions, {summary['pipes']} pipes, {summary['pumps']} pumps) simulated in WNTR/EPANET including pump-trip outage test.",
                    quality_limitations="Example hydraulic benchmark only; does not depict Bhubaneswar municipal pipe layout.",
                    processing_history="Downloaded .inp network and executed baseline + pump-outage hydraulic simulation via WNTR EpanetSimulator.",
                    intended_use="Water pressure-loss propagation calibration when power loss shuts down pumping stations.",
                    record_count=summary["junctions"],
                    extra_metadata=summary,
                )
            )
        except Exception as exc:
            print(f"[EPANET WARN] {fname}: {exc}")


def main() -> None:
    catalog = DatasetCatalogManager(PROJECT_ROOT, shard_name="2")
    acquire_wri_power_plants(catalog)
    acquire_cwc_and_nwdp_hydrology(catalog)
    acquire_power_and_water_benchmarks(catalog)
    summary = catalog.save()
    print(f"[DONE 2] Catalog updated: {summary['dataset_count']} datasets, {summary['total_size_mb']} MB")


if __name__ == "__main__":
    main()
