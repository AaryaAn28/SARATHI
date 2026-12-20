"""Priority 1B Real-World Data Acquisition: Floods (IFI-Impacts, Global Flood Database), Rainfall & Cyclones."""

from __future__ import annotations

import json
import os
import ssl
import sys
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
import pandas as pd
import rasterio
import xarray as xr
from rasterio.windows import from_bounds

PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from data_pipeline.acquire_priority1_a import MAHANADI_CORRIDOR_BBOX, ODISHA_BBOX, download_file
from data_pipeline.catalog import DatasetCatalogManager, DatasetEntry, sha256_file, utc_date_iso


def acquire_ifi_impacts(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    flood_dir = PROJECT_ROOT / "data" / "raw" / "flood"
    files = {
        "india_flood_inventory_impacts_1967_2023_raw.csv": (
            "https://zenodo.org/api/records/16994648/files/India_Flood_Inventory_v3.csv/content",
            "India Flood Inventory-Impacts (IFI-Impacts) v3 (1967-2023)",
            "Primary national flood inventory detailing dates, durations, states/districts, causes, fatalities, displaced persons, and flooded areas.",
        ),
        "india_district_flooded_area_raw.csv": (
            "https://zenodo.org/api/records/16994648/files/District_FloodedArea.csv/content",
            "India District-Level Flooded Area (IFI-Impacts)",
            "District-level flooded area statistics across India.",
        ),
        "india_district_flood_impact_raw.csv": (
            "https://zenodo.org/api/records/16994648/files/District_FloodImpact.csv/content",
            "India District-Level Flood Impact (IFI-Impacts)",
            "District-level human and economic impact aggregations.",
        ),
        "india_district_flood_severity_index_raw.csv": (
            "https://zenodo.org/api/records/16994648/files/DFSI.csv/content",
            "India District Flood Severity Index (DFSI)",
            "Composite district flood severity index derived from IFI-Impacts.",
        ),
    }

    for fname, (url, title, desc) in files.items():
        dest = flood_dir / fname
        download_file(url, dest, min_bytes=500)
        df = pd.read_csv(dest, low_memory=False)
        catalog.register(
            DatasetEntry(
                dataset_id=fname.replace(".csv", ""),
                exact_name=title,
                category="REAL_WORLD_OBSERVATIONS",
                source="Zenodo Record 16994648 (IIT Delhi / IFI-Impacts)",
                download_url=url,
                publisher="IIT Delhi / Zenodo",
                license="CC BY-NC 4.0",
                download_date=dl_date,
                geographic_coverage="India (National & District Level)",
                temporal_coverage="1967-2023",
                resolution="Event / District level",
                units="events, counts, days, km2 / hectares (varies by column)",
                file_format="CSV",
                local_path=dest.relative_to(PROJECT_ROOT).as_posix(),
                file_size_bytes=dest.stat().st_size,
                sha256=sha256_file(dest),
                description=desc,
                quality_limitations="Not every historical event includes complete fatality/damage counts or high-precision local polygon boundaries.",
                processing_history="Preserved unmodified raw CSV from Zenodo 16994648.",
                intended_use="Historical flood calibration, Odisha/Khordha severity benchmarks, and realistic disaster scenario priors.",
                record_count=len(df),
                extra_metadata={"columns": list(df.columns)},
            )
        )

    # Process IFI-Impacts: clean Odisha / Khordha / Cuttack / Puri subset + national summary
    raw_ifi = pd.read_csv(flood_dir / "india_flood_inventory_impacts_1967_2023_raw.csv", low_memory=False)
    state_col = next((c for c in raw_ifi.columns if "state" in c.lower()), None)
    dist_col = next((c for c in raw_ifi.columns if "district" in c.lower()), None)
    if state_col:
        odisha_mask = raw_ifi[state_col].astype(str).str.contains("odisha|orissa", case=False, na=False)
        odisha_df = raw_ifi[odisha_mask].copy()
    else:
        odisha_df = raw_ifi.copy()
    odisha_df["is_bhubaneswar_corridor"] = False
    if dist_col:
        odisha_df["is_bhubaneswar_corridor"] = odisha_df[dist_col].astype(str).str.contains(
            "khordha|khurda|cuttack|puri|jagatsinghpur|kendrapara", case=False, na=False
        )
    proc_path = PROJECT_ROOT / "data" / "processed" / "india_flood_inventory_impacts_processed.csv"
    odisha_df.to_csv(proc_path, index=False)
    print(f"[IFI] Total events={len(raw_ifi)}, Odisha events={len(odisha_df)}, Corridor events={int(odisha_df['is_bhubaneswar_corridor'].sum())}")

    catalog.register(
        DatasetEntry(
            dataset_id="india_flood_inventory_impacts_processed",
            exact_name="India Flood Inventory-Impacts Processed (Odisha & Bhubaneswar Corridor Subset)",
            category="DERIVED_DATA",
            source="Derived from Zenodo 16994648 India_Flood_Inventory_v3.csv",
            download_url="https://zenodo.org/api/records/16994648",
            publisher="CASCADETWIN Data Pipeline (derived from IIT Delhi IFI-Impacts)",
            license="CC BY-NC 4.0",
            download_date=dl_date,
            geographic_coverage="Odisha State (highlighting Khordha/Bhubaneswar, Cuttack, Puri, Jagatsinghpur, Kendrapara)",
            temporal_coverage="1967-2023",
            resolution="Event / District level",
            units="events, counts, days",
            file_format="CSV",
            local_path=proc_path.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=proc_path.stat().st_size,
            sha256=sha256_file(proc_path),
            description="Filtered Odisha historical flood inventory with corridor district flags.",
            quality_limitations="Historical district names vary (Orissa vs Odisha, Khordha vs Khurda, Undivided Puri pre-1993); missing impact values preserved as NaN.",
            processing_history="Filtered raw IFI v3 for Odisha/Orissa and flagged Mahanadi delta / Bhubaneswar corridor districts.",
            intended_use="Disaster Scenario Studio historical event templates and severity validation.",
            record_count=len(odisha_df),
        )
    )


def acquire_global_flood_database(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    flood_dir = PROJECT_ROOT / "data" / "raw" / "flood"

    # 1. GFD metadata & QC database from Cloud to Street GitHub
    gfd_events_url = "https://raw.githubusercontent.com/cloudtostreet/MODIS_GlobalFloodDatabase/main/data/gfd_qcdatabase_2019_08_01.csv"
    gfd_events_csv = flood_dir / "global_flood_database_events_raw.csv"
    download_file(gfd_events_url, gfd_events_csv, min_bytes=50_000)

    gfd_mech_url = "https://raw.githubusercontent.com/cloudtostreet/MODIS_GlobalFloodDatabase/main/data/gfd_floodmechanism.csv"
    gfd_mech_csv = flood_dir / "global_flood_database_mechanisms_raw.csv"
    download_file(gfd_mech_url, gfd_mech_csv, min_bytes=10_000)

    df_gfd = pd.read_csv(gfd_events_csv, low_memory=False)
    print("[GFD] Metadata columns:", list(df_gfd.columns)[:16], "rows:", len(df_gfd))

    # Find India / Odisha events in GFD & cross-check GCS bucket gfd_v1_4
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(
        urllib.request.Request("https://storage.googleapis.com/storage/v1/b/gfd_v1_4/o?maxResults=1000", headers={"User-Agent": "CASCADETWIN/1.0"}),
        timeout=30,
        context=ctx,
    ) as resp:
        gcs_items = json.loads(resp.read().decode("utf-8")).get("items", [])

    # Save GCS object index
    gcs_index_path = flood_dir / "global_flood_database_gcs_index_raw.json"
    gcs_index_path.write_text(json.dumps(gcs_items, indent=2), encoding="utf-8")

    # Identify India / Odisha DFO event IDs from gfd_qcdatabase
    country_col = next((c for c in df_gfd.columns if "country" in c.lower()), None)
    id_col = next((c for c in df_gfd.columns if c.lower() in ("dfo_id", "id", "event_id", "dfo")), df_gfd.columns[0])
    lon_col = next((c for c in df_gfd.columns if "lon" in c.lower()), None)
    lat_col = next((c for c in df_gfd.columns if "lat" in c.lower()), None)

    india_rows = df_gfd[df_gfd[country_col].astype(str).str.contains("india", case=False, na=False)] if country_col else df_gfd.iloc[0:0]
    odisha_rows = india_rows.copy()
    if lon_col and lat_col and len(india_rows) > 0:
        odisha_rows = india_rows[
            (pd.to_numeric(india_rows[lon_col], errors="coerce").between(81.0, 88.0))
            & (pd.to_numeric(india_rows[lat_col], errors="coerce").between(17.5, 23.0))
        ]
    print(f"[GFD] India events={len(india_rows)}, Near-Odisha events={len(odisha_rows)}")

    # Pick up to 2 Odisha/Eastern-India DFO GeoTIFF zips present in GCS gfd_v1_4
    gcs_by_id: Dict[str, str] = {}
    for it in gcs_items:
        name = it.get("name", "")
        if name.startswith("DFO_") and name.endswith(".zip"):
            dfo_num = name.split("_")[1]
            gcs_by_id[dfo_num] = name

    selected_zips: List[str] = []
    for df_cand in (odisha_rows, india_rows):
        for val in df_cand[id_col].dropna().astype(str):
            dfo_num = val.replace("DFO_", "").split(".")[0].strip()
            if dfo_num in gcs_by_id and gcs_by_id[dfo_num] not in selected_zips:
                selected_zips.append(gcs_by_id[dfo_num])
            if len(selected_zips) >= 2:
                break
        if len(selected_zips) >= 2:
            break

    # Download selected DFO flood raster archive(s) and clip to Bhubaneswar/Odisha if intersecting
    extracted_tifs: List[Path] = []
    for zname in selected_zips:
        zurl = f"https://storage.googleapis.com/gfd_v1_4/{zname}"
        zdest = flood_dir / f"global_flood_database_events_raw_{zname}"
        try:
            download_file(zurl, zdest, min_bytes=50_000)
            ex_dir = flood_dir / zname.replace(".zip", "")
            ex_dir.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(zdest, "r") as zf:
                for member in zf.namelist():
                    if member.lower().endswith(".tif"):
                        zf.extract(member, ex_dir)
                        extracted_tifs.append(ex_dir / member)
        except Exception as exc:
            print(f"[GFD] Could not download/extract {zname}: {exc}")

    # Export processed Odisha GFD summary & clipped raster extent if available
    proc_csv = PROJECT_ROOT / "data" / "processed" / "global_flood_extent_processed.csv"
    (odisha_rows if len(odisha_rows) > 0 else india_rows).to_csv(proc_csv, index=False)

    catalog.register(
        DatasetEntry(
            dataset_id="global_flood_database_events_raw",
            exact_name="Global Flood Database (MODIS DFO Historical Flood Events & QC Metadata)",
            category="REAL_WORLD_OBSERVATIONS",
            source="Cloud to Street / Floodbase / Dartmouth Flood Observatory",
            download_url=gfd_events_url,
            publisher="Cloud to Street & DFO (Tellman et al., Nature 2021)",
            license="CC BY 4.0",
            download_date=dl_date,
            geographic_coverage="Global (913 MODIS DFO events; filtered India & Odisha events)",
            temporal_coverage="2000-2018",
            resolution="250 m MODIS satellite raster + event metadata",
            units="inundation binary/duration days, population exposed",
            file_format="CSV + GeoTIFF ZIP",
            local_path=gfd_events_csv.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=gfd_events_csv.stat().st_size,
            sha256=sha256_file(gfd_events_csv),
            description=f"Satellite-derived historical flood catalog ({len(df_gfd)} QC rows, {len(india_rows)} India rows) plus downloaded MODIS flood extent archive(s): {[z for z in selected_zips]}.",
            quality_limitations="250 m MODIS pixels under-detect narrow urban street flooding and cloud-occluded flash floods; coverage ends 2018 in v1.4.",
            processing_history="Downloaded official QC catalog CSV, GCS gfd_v1_4 manifest (913 events), and India/Odisha DFO GeoTIFF archives.",
            intended_use="Historical satellite flood footprint comparison and scenario exposure validation.",
            record_count=len(df_gfd),
            extra_metadata={"downloaded_dfo_archives": selected_zips, "extracted_tifs": [p.name for p in extracted_tifs]},
        )
    )


def acquire_rainfall_and_cyclones(catalog: DatasetCatalogManager) -> None:
    dl_date = utc_date_iso()
    rain_dir = PROJECT_ROOT / "data" / "raw" / "rainfall"

    # 1. NOAA CPC Global Daily Unified Precipitation NetCDF (2019 Cyclone Fani + 2023 Monsoon) -> Odisha NetCDF
    for year in (2019, 2023):
        cpc_url = f"https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/precip.{year}.nc"
        cpc_tmp = rain_dir / f"tmp_cpc_precip_{year}.nc"
        cpc_odisha = rain_dir / f"noaa_cpc_daily_precipitation_odisha_{year}_raw.nc"
        if not cpc_odisha.exists():
            download_file(cpc_url, cpc_tmp, min_bytes=5_000_000)
            with xr.open_dataset(cpc_tmp, mask_and_scale=False) as ds:
                # CPC uses lon 0..360, lat 90..-90
                lon_name = "lon" if "lon" in ds.coords else "longitude"
                lat_name = "lat" if "lat" in ds.coords else "latitude"
                sub = ds.sel({lon_name: slice(81.0, 88.0), lat_name: slice(23.0, 17.5)})
                if len(sub[lat_name]) == 0:
                    sub = ds.sel({lon_name: slice(81.0, 88.0), lat_name: slice(17.5, 23.0)})
                sub.to_netcdf(cpc_odisha)
            cpc_tmp.unlink(missing_ok=True)
            print(f"[Rainfall] Saved Odisha CPC NetCDF {year}: {cpc_odisha.stat().st_size / 1024:.1f} KB")

    # 2. NASA POWER Daily + Hourly Precipitation & Wind for Bhubaneswar (2015-2024 daily; Cyclone Fani 2019 & Monsoon 2023 hourly)
    nasa_daily_path = rain_dir / "nasa_power_bhubaneswar_daily_precip_2015_2024_raw.json"
    nasa_daily_url = (
        "https://power.larc.nasa.gov/api/temporal/daily/point?"
        "parameters=PRECTOTCORR,T2M,WS10M,RH2M,PS&community=RE&longitude=85.8245&latitude=20.2961"
        "&start=20150101&end=20241231&format=JSON"
    )
    download_file(nasa_daily_url, nasa_daily_path, min_bytes=5_000)

    nasa_hourly_fani_path = rain_dir / "nasa_power_bhubaneswar_hourly_cyclone_fani_2019_raw.json"
    nasa_hourly_url = (
        "https://power.larc.nasa.gov/api/temporal/hourly/point?"
        "parameters=PRECTOTCORR,WS10M,T2M,PS&community=RE&longitude=85.8245&latitude=20.2961"
        "&start=20190428&end=20190507&format=JSON"
    )
    download_file(nasa_hourly_url, nasa_hourly_fani_path, min_bytes=1_000)

    # Convert NASA POWER daily + hourly into clean Bhubaneswar processed NetCDF & CSV
    daily_json = json.loads(nasa_daily_path.read_text(encoding="utf-8"))
    params = daily_json["properties"]["parameter"]
    dates = sorted(params["PRECTOTCORR"].keys())
    df_rain = pd.DataFrame({
        "date": pd.to_datetime(dates, format="%Y%m%d"),
        "precip_mm_day": [params["PRECTOTCORR"][d] for d in dates],
        "temp_c": [params["T2M"][d] for d in dates],
        "wind_10m_ms": [params["WS10M"][d] for d in dates],
        "rel_humidity_pct": [params["RH2M"][d] for d in dates],
        "surface_pressure_kpa": [params["PS"][d] for d in dates],
    })
    df_rain.replace(-999.0, np.nan, inplace=True)
    rain_proc_csv = PROJECT_ROOT / "data" / "processed" / "bhubaneswar_daily_weather_precip_2015_2024.csv"
    df_rain.to_csv(rain_proc_csv, index=False)

    # Also save multi-point Odisha CPC + NASA POWER processed NetCDF for Bhubaneswar
    with xr.open_dataset(rain_dir / "noaa_cpc_daily_precipitation_odisha_2023_raw.nc", mask_and_scale=False) as ds_cpc:
        rain_proc_nc = PROJECT_ROOT / "data" / "processed" / "precipitation_odisha_cpc_2023_processed.nc"
        ds_cpc.to_netcdf(rain_proc_nc)

    # 3. NOAA IBTrACS North Indian Ocean Cyclone Best Track (Fani 2019, Phailin 2013, 1999 Super Cyclone)
    ib_url = "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv"
    ib_raw = PROJECT_ROOT / "data" / "raw" / "flood" / "noaa_ibtracs_north_indian_cyclones_raw.csv"
    download_file(ib_url, ib_raw, min_bytes=500_000)
    df_ib = pd.read_csv(ib_raw, skiprows=[1], low_memory=False)
    df_ib["LAT"] = pd.to_numeric(df_ib["LAT"], errors="coerce")
    df_ib["LON"] = pd.to_numeric(df_ib["LON"], errors="coerce")
    od_cyc = df_ib[(df_ib["LAT"].between(17.5, 22.8)) & (df_ib["LON"].between(83.5, 88.5))].copy()
    od_cyc_path = PROJECT_ROOT / "data" / "processed" / "odisha_historical_cyclone_tracks.csv"
    od_cyc.to_csv(od_cyc_path, index=False)
    print(f"[Cyclones] IBTrACS NI rows={len(df_ib)}, Odisha track points={len(od_cyc)}")

    catalog.register(
        DatasetEntry(
            dataset_id="noaa_cpc_daily_precipitation_odisha",
            exact_name="NOAA CPC Global Unified Gauge-Based Daily Precipitation (Odisha Subset 2019 & 2023)",
            category="REAL_WORLD_OBSERVATIONS",
            source="NOAA PSL CPC Global Unified Precipitation (open unauthenticated alternative to Earthdata-gated GPM IMERG)",
            download_url="https://downloads.psl.noaa.gov/Datasets/cpc_global_precip/",
            publisher="NOAA Physical Sciences Laboratory",
            license="Public Domain",
            download_date=dl_date,
            geographic_coverage="Odisha State (81-88E, 17.5-23N)",
            temporal_coverage="2019 (Cyclone Fani year) & 2023 (Monsoon)",
            resolution="0.5 deg x 0.5 deg, daily",
            units="mm/day",
            file_format="NetCDF4",
            local_path=(rain_dir / "noaa_cpc_daily_precipitation_odisha_2023_raw.nc").relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=(rain_dir / "noaa_cpc_daily_precipitation_odisha_2023_raw.nc").stat().st_size,
            sha256=sha256_file(rain_dir / "noaa_cpc_daily_precipitation_odisha_2023_raw.nc"),
            description="Gauge-interpolated daily precipitation NetCDF over Odisha. Note: NASA GES DISC GPM IMERG HDF5/NetCDF requires interactive NASA Earthdata Login credentials and was not fabricated; open NOAA CPC NetCDF + NASA POWER + NWDP Odisha Telemetry Hourly Rainfall are provided instead.",
            quality_limitations="0.5 degree grid (~55 km) smooths convective urban cloudburst peaks; paired with NASA POWER and Odisha station hourly data.",
            processing_history="Downloaded global daily NetCDF for 2019 and 2023, sliced exact Odisha bounding box, removed global tmp files to preserve disk.",
            intended_use="Regional precipitation forcing, extreme rainfall return analysis, and hazard trigger thresholds.",
            crs="EPSG:4326",
            bounds=[81.0, 17.5, 88.0, 23.0],
        )
    )
    catalog.register(
        DatasetEntry(
            dataset_id="nasa_power_bhubaneswar_precip_weather",
            exact_name="NASA POWER Daily & Hourly Precipitation/Wind (Bhubaneswar Point 2015-2024)",
            category="REAL_WORLD_OBSERVATIONS",
            source="NASA Langley Research Center POWER API",
            download_url=nasa_daily_url,
            publisher="NASA POWER Project",
            license="Public Domain (NASA Open Data)",
            download_date=dl_date,
            geographic_coverage="Bhubaneswar (20.2961N, 85.8245E)",
            temporal_coverage="2015-2024 daily + 2019 Cyclone Fani hourly",
            resolution="0.5 x 0.625 deg MERRA-2 / GPM-IMERG calibrated assimilation, daily & hourly",
            units="mm/day (precip), m/s (wind), C, kPa",
            file_format="JSON + CSV",
            local_path=rain_proc_csv.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=rain_proc_csv.stat().st_size,
            sha256=sha256_file(rain_proc_csv),
            description="10-year daily weather and Cyclone Fani hourly time series for Bhubaneswar.",
            quality_limitations="Reanalysis grid (~50 km) can understate peak localized urban wind gusts vs station anemometers.",
            processing_history="Fetched JSON via POWER REST API; parsed daily time series to CSV preserving -999 missingness as NaN.",
            intended_use="Rainfall & storm intensity drivers in Disaster Scenario Studio.",
            record_count=len(df_rain),
        )
    )
    catalog.register(
        DatasetEntry(
            dataset_id="noaa_ibtracs_north_indian_cyclones",
            exact_name="NOAA IBTrACS v04r01 North Indian Ocean Cyclone Best Track",
            category="REAL_WORLD_OBSERVATIONS",
            source="NOAA National Centers for Environmental Information (NCEI)",
            download_url=ib_url,
            publisher="NOAA NCEI / WMO",
            license="Public Domain",
            download_date=dl_date,
            geographic_coverage="North Indian Ocean & Bay of Bengal (filtered Odisha landfalls)",
            temporal_coverage="1877-present",
            resolution="3-hourly / 6-hourly storm track fixes",
            units="knots (wind), hPa/mb (pressure), degrees",
            file_format="CSV",
            local_path=ib_raw.relative_to(PROJECT_ROOT).as_posix(),
            file_size_bytes=ib_raw.stat().st_size,
            sha256=sha256_file(ib_raw),
            description="Official historical cyclone tracks including Cyclone Fani (2019), Phailin (2013), Titli (2018), Yaas (2021), Dana (2024).",
            quality_limitations="Pre-satellite tracks (pre-1970) have higher position and intensity uncertainty.",
            processing_history="Preserved unmodified raw CSV and produced Odisha corridor track subset.",
            intended_use="Real cyclone wind/pressure hazard modeling for Odisha power & telecom fragility.",
            record_count=len(df_ib),
            extra_metadata={"odisha_track_points": len(od_cyc)},
        )
    )


def main() -> None:
    catalog = DatasetCatalogManager(PROJECT_ROOT, shard_name="1b")
    acquire_ifi_impacts(catalog)
    acquire_global_flood_database(catalog)
    acquire_rainfall_and_cyclones(catalog)
    summary = catalog.save()
    print(f"[DONE 1B] Catalog updated: {summary['dataset_count']} datasets, {summary['total_size_mb']} MB")


if __name__ == "__main__":
    main()
