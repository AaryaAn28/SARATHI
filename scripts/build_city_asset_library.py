#!/usr/bin/env python3
"""
S.A.R.A.T.H.I — CASCADETWIN Master Hyper-Detailed Blender 4.5 Asset Studio
==========================================================================
Executed headless inside Blender 4.5 LTS:
  blender --background --factory-startup --python scripts/build_city_asset_library.py -- --out web/public/assets/models

Builds 20 peculiar, bespoke, multi-material 3D architectural, critical-utility,
cable-stayed bridge, foliage, and vehicle GLB assets (Y-up GLB normalized),
and optionally renders RTX Cycles close-up inspection sheets for QA.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy

MODELS_PKG_DIR = Path(__file__).resolve().parent / "blender_models"
sys.path.insert(0, str(MODELS_PKG_DIR))

from primitives import (
    add_box,
    add_chamfer_box,
    add_curtain_wall_mass,
    add_cyl,
    add_hyperboloid_tower,
    add_icosphere_cluster,
    add_organic_tree_canopy,
    add_rooftop_hvac_unit,
    add_strut,
    finalize_and_export,
    make_mat,
    make_pbr_tex_mat,
)
from vehicles_and_props import _add_wheels, build_vehicles_and_props


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_all(out_dir: Path):
    clear_scene()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Curated Scanned CC0 Photogrammetry PBR Materials (direct pre-tinted textures preserved 100% by glTF-2.0!)
    m_plinth = make_pbr_tex_mat("DarkGranitePlinth", "asphalt_02", tinted_override="tint_plinth.jpg", uv_scale=2.6, normal_strength=1.0)
    m_sandstone = make_pbr_tex_mat("OdishaLimestoneCladding", "plastered_wall", tinted_override="tint_sandstone.jpg", uv_scale=2.8, normal_strength=0.95)
    m_brick = make_pbr_tex_mat("WarmTerracottaBrick", "red_brick_03", tinted_override="tint_brick.jpg", uv_scale=3.2, normal_strength=1.15)
    m_precast = make_pbr_tex_mat("ArchitecturalConcrete", "concrete_floor_02", tinted_override="tint_precast.jpg", uv_scale=2.6, normal_strength=1.0)
    m_dark_alum = make_pbr_tex_mat("AnodizedMullionSteel", "corrugated_iron", tinted_override="tint_alum_dark.jpg", uv_scale=3.4, metallic=0.82, roughness_override=0.30, normal_strength=0.85)
    m_glass_cool = make_pbr_tex_mat(
        "CurtainGlassReflective",
        "window_interiors",
        tinted_override="tint_glass_cool.jpg",
        emissive_name="interior_emissive.jpg",
        emission_strength=0.55,
        uv_scale=1.25,
        roughness_override=0.04,
        metallic=0.22,
        coat=1.0,
        coat_roughness=0.02,
    )
    m_glass_warm = make_pbr_tex_mat(
        "CurtainGlassWarmLit",
        "window_interiors",
        tinted_override="tint_glass_warm.jpg",
        emissive_name="interior_emissive.jpg",
        emission_strength=1.1,
        uv_scale=1.25,
        roughness_override=0.06,
        metallic=0.14,
        coat=1.0,
        coat_roughness=0.02,
    )
    m_steel = make_pbr_tex_mat("GalvanizedStructuralSteel", "corrugated_iron", tinted_override="tint_steel.jpg", uv_scale=3.2, metallic=0.86, roughness_override=0.32, normal_strength=0.8)
    m_copper_gold = make_mat("BrushedChampagneTrim", (0.78, 0.60, 0.27, 1.0), roughness=0.26, metallic=0.88)
    m_hosp_white = make_pbr_tex_mat("ClinicalPorcelainPanel", "plastered_wall", tinted_override="tint_clinical.jpg", uv_scale=2.4, roughness_override=0.30, coat=0.35, normal_strength=0.55)
    m_hosp_red = make_mat("EmergencyBeaconRed", (0.76, 0.02, 0.04, 1.0), roughness=0.22, emission=(0.82, 0.03, 0.05), emission_strength=0.65)
    m_water_pool = make_mat("ClarifiedAzureWater", (0.03, 0.44, 0.64, 1.0), roughness=0.04, coat=1.0)
    m_pad_dark = make_pbr_tex_mat("IndustrialApronPad", "asphalt_02", tinted_override="tint_apron.jpg", uv_scale=2.6, normal_strength=1.05)
    m_tx_green = make_mat("TransformerEnamel", (0.14, 0.34, 0.30, 1.0), roughness=0.38, metallic=0.64)
    m_porcelain = make_mat("CeramicInsulatorStack", (0.84, 0.88, 0.92, 1.0), roughness=0.16, coat=0.90)
    m_fire_red = make_mat("ApparatusDoorRed", (0.78, 0.11, 0.12, 1.0), roughness=0.28, metallic=0.30, coat=0.8)
    m_canopy_a = make_pbr_tex_mat("LushCanopyEmerald", "leafy_grass", tinted_override="tint_leaf_emerald.jpg", uv_scale=3.8, roughness_override=0.72, normal_strength=1.0)
    m_canopy_b = make_pbr_tex_mat("LushCanopyOlive", "leafy_grass", tinted_override="tint_leaf_olive.jpg", uv_scale=4.0, roughness_override=0.70, normal_strength=1.0)
    m_trunk = make_pbr_tex_mat("HardwoodBark", "rock_ground_02", tinted_override="tint_bark.jpg", uv_scale=3.4, roughness_override=0.92, normal_strength=1.15)
    m_solar = make_mat("PhotovoltaicCell", (0.04, 0.09, 0.24, 1.0), roughness=0.12, metallic=0.75, coat=0.95)
    m_heli_yellow = make_mat("HelipadMarkingYellow", (0.94, 0.72, 0.14, 1.0), roughness=0.45, emission=(0.94, 0.72, 0.14), emission_strength=0.35)

    # =========================================================================
    # 1. RESIDENTIAL APARTMENT COMPLEX (boundary wall, stilt columns + parked cars, recessed bays, 3D glass balconies + AC units, pergola roof, solar arrays, tanks)
    # =========================================================================
    bm = bmesh.new()
    # 0:plinth, 1:sandstone, 2:glass_cool, 3:glass_warm, 4:brick, 5:dark_alum, 6:solar, 7:canopy
    add_chamfer_box(bm, (0, 0, 0.03), (0.96, 0.92, 0.06), chamfer=0.02, mat_idx=0)
    add_box(bm, (0, 0, -0.03), (0.95, 0.91, 0.06), mat_idx=0)  # deep -0.06 hillside foundation skirt
    # Ground stilt lobby + entrance pergola portico + 2 parked residents' cars
    add_box(bm, (0, 0.05, 0.10), (0.72, 0.64, 0.08), mat_idx=2)
    for sx in (-0.36, -0.12, 0.12, 0.36):
        add_box(bm, (sx, -0.34, 0.10), (0.042, 0.042, 0.09), mat_idx=1)
        add_box(bm, (sx, 0.38, 0.10), (0.042, 0.042, 0.09), mat_idx=1)
    # Parked Sedan Silhouette under open forecourt bay
    add_chamfer_box(bm, (-0.22, -0.40, 0.082), (0.17, 0.085, 0.032), chamfer=0.008, mat_idx=4)
    add_box(bm, (-0.22, -0.40, 0.105), (0.09, 0.072, 0.024), mat_idx=2)
    add_chamfer_box(bm, (0.22, -0.40, 0.082), (0.17, 0.085, 0.032), chamfer=0.008, mat_idx=5)
    add_box(bm, (0.22, -0.40, 0.105), (0.09, 0.072, 0.024), mat_idx=2)

    # 5 Residential Floors
    add_curtain_wall_mass(bm, (0, 0.02), 0.145, 0.78, 0.80, 0.72, floors=5, mullion_nx=5, mullion_ny=4, mat_glass=2, mat_glass_lit=3, mat_slab=1, mat_frame=5, seed=101)
    # Glass Balconies + Thin Brushed Handrails + Split-AC condenser boxes + Planters
    for f in range(1, 5):
        bz = 0.145 + f * ((0.78 - 0.145) / 5.0)
        for sx in (-0.22, 0.22):
            for side in (-1.0, 1.0):
                by = 0.02 + side * 0.415
                add_box(bm, (sx, by, bz), (0.28, 0.11, 0.015), mat_idx=1)
                add_box(bm, (sx, by + side * 0.048, bz + 0.022), (0.27, 0.008, 0.028), mat_idx=2)  # tinted glass panel
                add_box(bm, (sx, by + side * 0.048, bz + 0.038), (0.28, 0.012, 0.008), mat_idx=5)  # brushed top rail
                for bx_p in (sx - 0.135, sx, sx + 0.135):
                    add_box(bm, (bx_p, by + side * 0.048, bz + 0.020), (0.008, 0.010, 0.034), mat_idx=5)  # baluster post
                add_box(bm, (sx - 0.10, by + side * 0.02, bz + 0.024), (0.042, 0.025, 0.032), mat_idx=5)  # AC outdoor unit
                add_icosphere_cluster(bm, (sx + 0.09, by + side * 0.02, bz + 0.028), 0.028, 0.026, 0.022, mat_idx=7, seed=10 + f, subdiv=1)

    # Roof Parapet, Open Sky Pergola, Tilted Solar Collector Array & Dual Overhead Tanks
    add_box(bm, (0, 0.02, 0.805), (0.86, 0.78, 0.04), mat_idx=0)
    add_box(bm, (0, 0.02, 0.845), (0.82, 0.74, 0.04), mat_idx=4, taper_top=0.92)
    add_box(bm, (-0.18, 0.14, 0.895), (0.28, 0.18, 0.024), mat_idx=6)  # Solar rack
    add_box(bm, (-0.18, -0.14, 0.895), (0.28, 0.18, 0.024), mat_idx=6)
    add_cyl(bm, (0.22, -0.12, 0.90), 0.068, 0.068, 0.10, segs=14, mat_idx=5)
    add_cyl(bm, (0.22, 0.12, 0.90), 0.068, 0.068, 0.10, segs=14, mat_idx=5)
    finalize_and_export("building_residential", bm, [m_plinth, m_sandstone, m_glass_cool, m_glass_warm, m_brick, m_dark_alum, m_solar, m_canopy_a], out_dir, smooth_mats=(2, 3, 7), skip_split_mats=(7,))

    # =========================================================================
    # 2. METROPOLITAN DIAGRID COMMERCIAL TOWER (stepped granite podium, cantilevered glass awning, diagrid exoskeleton, sky garden trees, chillers + illuminated crown spire)
    # =========================================================================
    bm = bmesh.new()
    # 0:plinth, 1:precast, 2:glass_cool, 3:glass_warm, 4:dark_alum, 5:canopy, 6:gold_trim, 7:steel
    add_chamfer_box(bm, (0, 0, 0.03), (0.98, 0.94, 0.06), chamfer=0.025, mat_idx=0)
    add_box(bm, (0, 0, -0.03), (0.97, 0.93, 0.06), mat_idx=0)  # deep -0.06 hillside foundation skirt
    # Monumental Ground Lobby Podium + Glass Entrance Canopy
    add_chamfer_box(bm, (0, 0, 0.12), (0.90, 0.84, 0.12), chamfer=0.02, mat_idx=2)
    add_box(bm, (0, -0.46, 0.12), (0.44, 0.12, 0.016), mat_idx=7)  # Cantilever canopy
    add_strut(bm, (-0.18, -0.40, 0.18), (-0.18, -0.50, 0.125), 0.008, segs=5, mat_idx=7)
    add_strut(bm, (0.18, -0.40, 0.18), (0.18, -0.50, 0.125), 0.008, segs=5, mat_idx=7)
    for px in (-0.42, -0.14, 0.14, 0.42):
        add_box(bm, (px, -0.43, 0.12), (0.042, 0.042, 0.12), mat_idx=1)
        add_box(bm, (px, 0.43, 0.12), (0.042, 0.042, 0.12), mat_idx=1)
    add_chamfer_box(bm, (0, 0, 0.19), (0.93, 0.88, 0.026), chamfer=0.02, mat_idx=6)

    # Mid Curtain-Wall Tower + Sleek Structural Corner Columns & Vertical Louver Fins
    add_curtain_wall_mass(bm, (0, 0), 0.20, 0.62, 0.80, 0.76, floors=7, mullion_nx=6, mullion_ny=5, mat_glass=2, mat_glass_lit=3, mat_slab=4, mat_frame=4, seed=202)
    for cx_f in (-0.39, 0.39):
        for cy_f in (-0.37, 0.37):
            add_chamfer_box(bm, (cx_f, cy_f, 0.41), (0.045, 0.045, 0.43), chamfer=0.01, mat_idx=7)  # monumental beveled corner mega-columns
    # Subtle Horizontal Architectural Fin Belts + Corner Diagrid Crown Accent
    add_box(bm, (0, 0, 0.41), (0.83, 0.79, 0.024), mat_idx=6)  # double-height sky-lobby champagne belt

    # Sky Garden Terrace Deck + Organic Greenery + Glass Balustrade
    add_chamfer_box(bm, (0, 0, 0.635), (0.84, 0.80, 0.028), chamfer=0.02, mat_idx=1)
    for side_y in (-0.39, 0.39):
        add_box(bm, (0, side_y, 0.665), (0.80, 0.008, 0.032), mat_idx=2)
    for gx, gy in ((-0.33, -0.30), (0.33, -0.30), (-0.33, 0.30), (0.33, 0.30)):
        add_icosphere_cluster(bm, (gx, gy, 0.675), 0.055, 0.055, 0.042, mat_idx=5, seed=int(abs(gx * 100) + abs(gy * 50)), subdiv=1)

    # Upper Executive Setback Tower + Illuminated Champagne Crown + Dual Rooftop Chillers & Helical Spire
    add_curtain_wall_mass(bm, (0, 0), 0.65, 0.91, 0.62, 0.58, floors=5, mullion_nx=5, mullion_ny=4, mat_glass=2, mat_glass_lit=3, mat_slab=4, mat_frame=6, seed=203)
    add_chamfer_box(bm, (0, 0, 0.925), (0.66, 0.62, 0.032), chamfer=0.02, mat_idx=6)
    add_rooftop_hvac_unit(bm, -0.11, 0.08, 0.94, scale=1.25, mat_body=1, mat_fan=4)
    add_cyl(bm, (-0.18, -0.14, 0.96), 0.05, 0.015, 0.04, segs=12, mat_idx=7)  # parabolic VSAT dish
    add_cyl(bm, (0.14, -0.10, 0.99), 0.024, 0.008, 0.15, segs=10, mat_idx=7)
    add_cyl(bm, (0.14, -0.10, 1.075), 0.008, 0.004, 0.05, segs=8, mat_idx=6)
    finalize_and_export("building_commercial", bm, [m_plinth, m_precast, m_glass_cool, m_glass_warm, m_dark_alum, m_canopy_a, m_copper_gold, m_steel], out_dir, smooth_mats=(2, 3, 5), skip_split_mats=(5,))

    # =========================================================================
    # 3. HERITAGE CIVIC & GOVERNMENT COMPLEX (terraced sandstone plaza, colonnade arcade, roof balusters, carved ribs & copper dome cupola + bronze entrance)
    # =========================================================================
    bm = bmesh.new()
    # 0:plinth, 1:sandstone, 2:glass_warm, 3:glass_cool, 4:copper_gold, 5:brick, 6:canopy
    add_chamfer_box(bm, (0, 0, 0.025), (0.98, 0.94, 0.05), chamfer=0.02, mat_idx=0)
    add_box(bm, (0, 0, -0.03), (0.97, 0.93, 0.06), mat_idx=0)  # deep -0.06 hillside foundation skirt
    add_chamfer_box(bm, (0, 0, 0.068), (0.93, 0.88, 0.04), chamfer=0.02, mat_idx=1)
    add_curtain_wall_mass(bm, (0, 0.04), 0.09, 0.62, 0.84, 0.70, floors=3, mullion_nx=6, mullion_ny=4, mat_glass=3, mat_glass_lit=2, mat_slab=1, mat_frame=1, seed=303)
    # Ceremonial Bronze Portal Frame Center
    add_box(bm, (0, -0.312, 0.21), (0.14, 0.025, 0.22), mat_idx=4)
    # Grand Colonnade Forecourt Columns
    for cx in (-0.36, -0.22, -0.07, 0.07, 0.22, 0.36):
        add_box(bm, (cx, -0.39, 0.105), (0.07, 0.07, 0.03), mat_idx=0)
        add_cyl(bm, (cx, -0.39, 0.35), 0.028, 0.023, 0.46, segs=16, mat_idx=1)
        add_box(bm, (cx, -0.39, 0.595), (0.065, 0.065, 0.025), mat_idx=4)
    add_chamfer_box(bm, (0, -0.39, 0.635), (0.84, 0.12, 0.045), chamfer=0.012, mat_idx=4)
    add_box(bm, (0, -0.39, 0.685), (0.76, 0.10, 0.055), mat_idx=1, taper_top=0.35)
    add_box(bm, (0, 0.03, 0.675), (0.88, 0.76, 0.065), mat_idx=5, taper_top=0.88)
    # Perimeter Roof Parapet Balusters
    for bx in (-0.38, -0.26, -0.14, 0.14, 0.26, 0.38):
        add_box(bm, (bx, -0.34, 0.72), (0.022, 0.022, 0.035), mat_idx=1)
    add_box(bm, (0, -0.34, 0.74), (0.82, 0.028, 0.014), mat_idx=1)
    # Fluted Sandstone Drum + Ribbed Copper Cupola Dome + Finial
    add_cyl(bm, (0, 0.04, 0.77), 0.24, 0.24, 0.12, segs=16, mat_idx=1)
    for k in range(8):
        ang = (math.pi * 2 * k) / 8.0
        add_box(bm, (math.cos(ang) * 0.242, 0.04 + math.sin(ang) * 0.242, 0.77), (0.022, 0.022, 0.115), mat_idx=4, rot_z=ang)
    add_cyl(bm, (0, 0.04, 0.875), 0.23, 0.15, 0.09, segs=24, mat_idx=4)
    add_cyl(bm, (0, 0.04, 0.945), 0.15, 0.03, 0.06, segs=24, mat_idx=4)
    add_cyl(bm, (0, 0.04, 1.005), 0.016, 0.004, 0.07, segs=10, mat_idx=4)
    for ox in (-0.42, 0.42):
        add_icosphere_cluster(bm, (ox, -0.40, 0.18), 0.055, 0.055, 0.06, mat_idx=6, seed=32, subdiv=1)
    finalize_and_export("building_civic", bm, [m_plinth, m_sandstone, m_glass_warm, m_glass_cool, m_copper_gold, m_brick, m_canopy_a], out_dir, smooth_mats=(2, 3, 4, 6))

    # =========================================================================
    # 4. REGIONAL TRAUMA HOSPITAL (Twin clinical towers linked by elevated glass skybridge, ER canopy + parked ambulances, oxygen tanks, steel-trussed Helipad + Medical Helicopter!)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:hosp_white, 2:glass_cool, 3:glass_warm, 4:hosp_red, 5:steel, 6:heli_yellow
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.94, 0.07), chamfer=0.02, mat_idx=0)
    # West & East Clinical Wings + Central Skybridge Atrium
    add_curtain_wall_mass(bm, (-0.23, 0.06), 0.07, 0.84, 0.40, 0.68, floors=5, mullion_nx=4, mullion_ny=5, mat_glass=2, mat_glass_lit=3, mat_slab=1, mat_frame=5, seed=404)
    add_curtain_wall_mass(bm, (0.24, 0.06), 0.07, 0.62, 0.38, 0.66, floors=3, mullion_nx=4, mullion_ny=5, mat_glass=2, mat_glass_lit=3, mat_slab=1, mat_frame=5, seed=405)
    add_box(bm, (0.0, 0.06, 0.44), (0.14, 0.24, 0.16), mat_idx=2)  # Elevated Glass Skybridge
    add_box(bm, (0.0, 0.06, 0.525), (0.16, 0.26, 0.02), mat_idx=1)

    # Emergency Drop-Off Canopy + Illuminated Totem + Parked Ambulance Silhouette
    add_box(bm, (-0.02, -0.37, 0.20), (0.48, 0.18, 0.03), mat_idx=1)
    add_box(bm, (-0.02, -0.37, 0.222), (0.36, 0.07, 0.015), mat_idx=4)
    add_cyl(bm, (-0.22, -0.43, 0.13), 0.018, 0.018, 0.14, segs=8, mat_idx=5)
    add_cyl(bm, (0.18, -0.43, 0.13), 0.018, 0.018, 0.14, segs=8, mat_idx=5)
    add_chamfer_box(bm, (-0.04, -0.39, 0.105), (0.18, 0.085, 0.07), chamfer=0.008, mat_idx=1)  # parked ambulance
    add_box(bm, (-0.04, -0.39, 0.145), (0.03, 0.065, 0.014), mat_idx=4)

    # Cryogenic Liquid Oxygen Tank Yard
    for ox in (-0.32, -0.18):
        add_cyl(bm, (ox, 0.43, 0.18), 0.045, 0.045, 0.20, segs=12, mat_idx=5)

    # Rooftop HVAC + Illuminated Red Cross Beacon on West Tower
    add_rooftop_hvac_unit(bm, -0.24, 0.18, 0.84, scale=1.1, mat_body=5, mat_fan=0)
    add_box(bm, (-0.23, -0.10, 0.90), (0.20, 0.052, 0.065), mat_idx=4)
    add_box(bm, (-0.23, -0.10, 0.90), (0.052, 0.20, 0.065), mat_idx=4)

    # Steel-Trussed Cantilevered Helipad Deck + Bold H Marking + Compact Medevac Helicopter!
    hx, hy, hz = 0.24, 0.06, 0.675
    add_cyl(bm, (hx, hy, hz), 0.22, 0.22, 0.04, segs=24, mat_idx=0)
    add_cyl(bm, (hx, hy, hz + 0.022), 0.195, 0.195, 0.008, segs=24, mat_idx=6)
    add_cyl(bm, (hx, hy, hz + 0.026), 0.175, 0.175, 0.008, segs=24, mat_idx=0)
    add_box(bm, (hx, hy - 0.05, hz + 0.032), (0.12, 0.026, 0.008), mat_idx=1)
    add_box(bm, (hx, hy + 0.05, hz + 0.032), (0.12, 0.026, 0.008), mat_idx=1)
    add_box(bm, (hx, hy, hz + 0.032), (0.026, 0.10, 0.008), mat_idx=1)
    for lx, ly in ((-0.12, -0.12), (0.12, -0.12), (-0.12, 0.12), (0.12, 0.12)):
        add_strut(bm, (hx + lx, hy + ly, 0.62), (hx, hy, hz - 0.01), 0.012, segs=6, mat_idx=5)
    # Medevac Helicopter resting on skids on Helipad!
    add_box(bm, (hx, hy - 0.045, hz + 0.042), (0.14, 0.01, 0.01), mat_idx=5)  # left skid
    add_box(bm, (hx, hy + 0.045, hz + 0.042), (0.14, 0.01, 0.01), mat_idx=5)  # right skid
    add_chamfer_box(bm, (hx + 0.02, hy, hz + 0.088), (0.15, 0.075, 0.068), chamfer=0.015, mat_idx=1)  # chopper cabin
    add_box(bm, (hx + 0.07, hy, hz + 0.095), (0.055, 0.06, 0.045), mat_idx=2)  # cockpit glass
    add_strut(bm, (hx - 0.04, hy, hz + 0.095), (hx - 0.19, hy, hz + 0.105), 0.012, segs=6, mat_idx=4)  # tail boom
    add_cyl(bm, (hx + 0.01, hy, hz + 0.135), 0.012, 0.012, 0.03, segs=8, mat_idx=5)  # rotor mast
    add_box(bm, (hx + 0.01, hy, hz + 0.152), (0.34, 0.014, 0.005), mat_idx=5, rot_z=0.45)  # main rotor blade 1
    add_box(bm, (hx + 0.01, hy, hz + 0.152), (0.34, 0.014, 0.005), mat_idx=5, rot_z=0.45 + 1.57)  # blade 2
    finalize_and_export("infra_hospital", bm, [m_pad_dark, m_hosp_white, m_glass_cool, m_glass_warm, m_hosp_red, m_steel, m_heli_yellow], out_dir, smooth_mats=(2, 3, 4))

    # =========================================================================
    # 5. HIGH-VOLTAGE 220kV ELECTRICAL SUBSTATION (twin finned transformers, conservator drums, 6 stacked porcelain insulators, X-braced lattice portal gantry + HV catenary busbars + control room)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:tx_green, 2:porcelain, 3:steel, 4:precast, 5:copper_gold, 6:hosp_red
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.98, 0.07), chamfer=0.02, mat_idx=0)
    # Twin High-Voltage Radiator Transformers
    for cx in (-0.27, 0.25):
        add_box(bm, (cx, -0.22, 0.09), (0.34, 0.30, 0.04), mat_idx=4)  # oil catch bund curb
        add_chamfer_box(bm, (cx, -0.22, 0.24), (0.24, 0.20, 0.26), chamfer=0.015, mat_idx=1)  # tank core
        add_cyl(bm, (cx - 0.04, -0.14, 0.425), 0.045, 0.045, 0.18, segs=12, mat_idx=1)  # horizontal conservator
        for fi in range(-3, 4):
            if fi == 0:
                continue
            add_box(bm, (cx + fi * 0.044, -0.22, 0.24), (0.010, 0.25, 0.20), mat_idx=3)  # radiator cooling fins
        for bx in (-0.065, 0.0, 0.065):
            for rz in (0.39, 0.435, 0.48, 0.525, 0.57):
                add_cyl(bm, (cx + bx, -0.24, rz), 0.022, 0.014, 0.032, segs=10, mat_idx=2)  # ceramic shed stack
            add_strut(bm, (cx + bx, -0.24, 0.59), (cx + bx, 0.18, 0.72), 0.006, segs=5, mat_idx=5)  # sagging HV cable

    # 3-Tower X-Braced Steel Portal Switchyard Frame + Crossarms + Lightning Spires
    for gx in (-0.41, -0.01, 0.39):
        for dx, dy in ((-0.032, -0.032), (0.032, -0.032), (0.032, 0.032), (-0.032, 0.032)):
            add_strut(bm, (gx + dx, 0.18 + dy, 0.07), (gx + dx * 0.55, 0.18 + dy * 0.55, 0.90), 0.010, segs=6, mat_idx=3)
        for z0, z1 in ((0.12, 0.40), (0.40, 0.68), (0.68, 0.88)):
            add_strut(bm, (gx - 0.028, 0.18, z0), (gx + 0.028, 0.18, z1), 0.006, segs=5, mat_idx=3)
            add_strut(bm, (gx + 0.028, 0.18, z0), (gx - 0.028, 0.18, z1), 0.006, segs=5, mat_idx=3)
        add_cyl(bm, (gx, 0.18, 0.95), 0.012, 0.003, 0.10, segs=6, mat_idx=3)  # lightning finial
    add_box(bm, (-0.01, 0.18, 0.72), (0.86, 0.055, 0.045), mat_idx=3)
    add_box(bm, (-0.01, 0.18, 0.84), (0.86, 0.040, 0.035), mat_idx=3)
    # SCADA Switchgear Control Room + Security Perimeter Posts
    add_curtain_wall_mass(bm, (-0.24, 0.36), 0.07, 0.28, 0.38, 0.18, floors=1, mullion_nx=3, mullion_ny=2, mat_glass=2, mat_glass_lit=5, mat_slab=4, seed=505)
    add_box(bm, (0.20, 0.36, 0.16), (0.14, 0.14, 0.18), mat_idx=6)  # circuit breaker status beacon
    finalize_and_export("infra_substation", bm, [m_pad_dark, m_tx_green, m_porcelain, m_steel, m_precast, m_copper_gold, m_hosp_red], out_dir, smooth_mats=(1, 2, 5))

    # =========================================================================
    # 6. THERMAL POWER GENERATION PLANT (dual true hyperboloid V-strutted cooling towers + corrugated turbine hall + gantry rail + aviation banded stack)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:precast, 2:dark_alum, 3:fire_red, 4:glass_warm, 5:steel
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.98, 0.07), chamfer=0.02, mat_idx=0)
    add_curtain_wall_mass(bm, (-0.16, 0.18), 0.07, 0.45, 0.56, 0.42, floors=2, mullion_nx=5, mullion_ny=3, mat_glass=2, mat_glass_lit=4, mat_slab=1, mat_frame=5, seed=606)
    add_box(bm, (-0.16, 0.18, 0.485), (0.42, 0.22, 0.07), mat_idx=2)  # roof clerestory louver monitor
    for px in (-0.36, 0.04):
        add_strut(bm, (px, -0.02, 0.26), (px, 0.18, 0.26), 0.026, segs=10, mat_idx=5)  # steam manifold headers

    for cx in (-0.24, 0.24):
        add_hyperboloid_tower(bm, cx, -0.22, 0.135, 0.72, r_base=0.185, r_throat=0.115, r_top=0.145, segs=28, rings=10, mat_idx=1, rim_mat=2, pad_mat=0)
    # Banded Smokestack with Inspection Ring Galleries
    for bz, bh, r0, r1, mi in (
        (0.24, 0.34, 0.058, 0.048, 1),
        (0.51, 0.20, 0.048, 0.040, 3),
        (0.71, 0.20, 0.040, 0.033, 1),
        (0.87, 0.12, 0.033, 0.028, 3),
    ):
        add_cyl(bm, (0.31, 0.26, bz), r0, r1, bh, segs=16, mat_idx=mi)
    add_cyl(bm, (0.31, 0.26, 0.62), 0.064, 0.064, 0.02, segs=16, mat_idx=5)  # maintenance walkway ring
    finalize_and_export("infra_power_plant", bm, [m_pad_dark, m_precast, m_dark_alum, m_fire_red, m_glass_warm, m_steel], out_dir, smooth_mats=(1, 2, 3))

    # =========================================================================
    # 7. CLEAN WATER TREATMENT PLANT (dual circular clarifiers with V-notch ring, turquoise subsurface water, trussed scraper catwalks + sand filter cells)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:precast, 2:water_pool, 3:glass_cool, 4:glass_warm, 5:steel
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.98, 0.07), chamfer=0.02, mat_idx=0)
    add_curtain_wall_mass(bm, (-0.22, 0.24), 0.07, 0.40, 0.44, 0.34, floors=2, mullion_nx=4, mullion_ny=2, mat_glass=3, mat_glass_lit=4, mat_slab=1, seed=707)
    # Dual Stepped Circular Clarifiers + Trussed Rotating Rake Catwalks
    for cx, cy in ((0.22, -0.18), (-0.22, -0.22)):
        add_cyl(bm, (cx, cy, 0.19), 0.22, 0.22, 0.24, segs=28, mat_idx=1)
        add_cyl(bm, (cx, cy, 0.24), 0.195, 0.195, 0.16, segs=28, mat_idx=2)
        add_cyl(bm, (cx, cy, 0.29), 0.042, 0.042, 0.20, segs=12, mat_idx=5)
        add_box(bm, (cx, cy, 0.35), (0.44, 0.036, 0.024), mat_idx=5)
        add_box(bm, (cx, cy - 0.018, 0.385), (0.44, 0.008, 0.035), mat_idx=5)  # handrail front
        add_box(bm, (cx, cy + 0.018, 0.385), (0.44, 0.008, 0.035), mat_idx=5)  # handrail back
        add_strut(bm, (cx - 0.20, cy, 0.36), (cx, cy, 0.42), 0.008, segs=5, mat_idx=5)
        add_strut(bm, (cx + 0.20, cy, 0.36), (cx, cy, 0.42), 0.008, segs=5, mat_idx=5)
    # Rapid Sand Filter Basin Array (4 cells)
    add_box(bm, (0.24, 0.24, 0.16), (0.38, 0.34, 0.18), mat_idx=1)
    for fx in (0.14, 0.34):
        for fy in (0.15, 0.33):
            add_box(bm, (fx, fy, 0.24), (0.15, 0.13, 0.04), mat_idx=2)
    finalize_and_export("infra_water_treatment", bm, [m_pad_dark, m_precast, m_water_pool, m_glass_cool, m_glass_warm, m_steel], out_dir, smooth_mats=(1, 2))

    # =========================================================================
    # 8. ELEVATED INTZE OVERHEAD WATER TOWER & BOOSTER STATION
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:precast, 2:steel, 3:water_pool, 4:hosp_white
    add_chamfer_box(bm, (0, 0, 0.035), (0.88, 0.88, 0.07), chamfer=0.02, mat_idx=0)
    col_pts = [(0.24 * math.cos(2 * math.pi * i / 8), 0.24 * math.sin(2 * math.pi * i / 8)) for i in range(8)]
    for i, (cx, cy) in enumerate(col_pts):
        add_strut(bm, (cx, cy, 0.07), (cx * 0.84, cy * 0.84, 0.62), 0.026, segs=8, mat_idx=1)
        nx, ny = col_pts[(i + 1) % 8]
        for rz in (0.25, 0.44):
            f = 1.0 - 0.16 * ((rz - 0.07) / 0.55)
            add_strut(bm, (cx * f, cy * f, rz), (nx * f, ny * f, rz), 0.015, segs=6, mat_idx=1)
    add_cyl(bm, (0, 0, 0.345), 0.068, 0.068, 0.55, segs=14, mat_idx=2)  # riser pipe
    add_cyl(bm, (0, 0, 0.69), 0.20, 0.35, 0.15, segs=28, mat_idx=1)  # conical flare
    add_cyl(bm, (0, 0, 0.855), 0.35, 0.33, 0.19, segs=28, mat_idx=3)  # fluted drum
    add_cyl(bm, (0, 0, 0.855), 0.365, 0.365, 0.025, segs=28, mat_idx=4)  # inspection gallery belt
    add_cyl(bm, (0, 0, 0.97), 0.33, 0.03, 0.07, segs=28, mat_idx=4)  # conical dome
    add_cyl(bm, (0, 0, 1.02), 0.03, 0.03, 0.04, segs=12, mat_idx=2)  # roof vent cap
    finalize_and_export("infra_water_pump", bm, [m_pad_dark, m_precast, m_steel, m_water_pool, m_hosp_white], out_dir, smooth_mats=(1, 2, 3, 4))

    # =========================================================================
    # 9. FLOOD SLUICEWALL & STORMWATER VORTEX PUMPING COMPLEX (twin arched sluice bays, screw-stem gate pedestals, curved siphon discharge mains & surge generator)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:precast, 2:water_pool, 3:steel, 4:glass_warm, 5:fire_red
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.98, 0.07), chamfer=0.02, mat_idx=0)
    # Heavy Concrete Flood Embankment Retaining Wing-Wall + Twin Recessed Sluice Channels
    add_chamfer_box(bm, (0, -0.34, 0.16), (0.94, 0.16, 0.18), chamfer=0.015, mat_idx=1)
    for gx in (-0.22, 0.22):
        add_box(bm, (gx, -0.34, 0.18), (0.20, 0.17, 0.14), mat_idx=2)  # water intake slot
        add_box(bm, (gx, -0.34, 0.20), (0.16, 0.025, 0.18), mat_idx=3)  # vertical iron sluice gate leaf
        add_cyl(bm, (gx, -0.34, 0.34), 0.018, 0.018, 0.16, segs=8, mat_idx=3)  # screw actuator shaft
        add_box(bm, (gx, -0.34, 0.43), (0.06, 0.06, 0.05), mat_idx=5)  # red motor actuator head
    # Brick/Precast Pump Motor Hall + Rooftop Hoist Crane + Siphon Arcing Discharge Pipes
    add_curtain_wall_mass(bm, (0, 0.22), 0.07, 0.45, 0.78, 0.36, floors=2, mullion_nx=4, mullion_ny=2, mat_glass=3, mat_glass_lit=4, mat_slab=1, seed=909)
    add_cyl(bm, (0, -0.06, 0.16), 0.20, 0.20, 0.16, segs=24, mat_idx=1)
    add_cyl(bm, (0, -0.06, 0.19), 0.165, 0.165, 0.12, segs=24, mat_idx=2)
    for px in (-0.24, 0.0, 0.24):
        add_strut(bm, (px, 0.04, 0.38), (px, -0.10, 0.36), 0.030, segs=10, mat_idx=3)
        add_strut(bm, (px, -0.10, 0.36), (px, -0.28, 0.18), 0.030, segs=10, mat_idx=3)
    finalize_and_export("infra_drainage", bm, [m_pad_dark, m_precast, m_water_pool, m_steel, m_glass_warm, m_fire_red], out_dir, smooth_mats=(1, 2, 3))

    # =========================================================================
    # 10. X-BRACED 5G TELECOM LATTICE CORE & BACKUP GENERATOR
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:steel, 2:hosp_white, 3:hosp_red, 4:tx_green
    add_chamfer_box(bm, (0, 0, 0.035), (0.86, 0.86, 0.07), chamfer=0.02, mat_idx=0)
    add_box(bm, (-0.22, -0.20, 0.155), (0.28, 0.26, 0.18), mat_idx=2)  # BTS cabinet
    add_box(bm, (0.24, -0.22, 0.14), (0.22, 0.16, 0.14), mat_idx=4)  # diesel backup generator
    tiers = [(0.07, 0.18), (0.28, 0.145), (0.48, 0.115), (0.68, 0.088), (0.86, 0.062), (0.98, 0.048)]
    for t_i in range(len(tiers) - 1):
        z0, w0 = tiers[t_i]
        z1, w1 = tiers[t_i + 1]
        c0 = [(-w0, -w0, z0), (w0, -w0, z0), (w0, w0, z0), (-w0, w0, z0)]
        c1 = [(-w1, -w1, z1), (w1, -w1, z1), (w1, w1, z1), (-w1, w1, z1)]
        for k in range(4):
            nk = (k + 1) % 4
            add_strut(bm, c0[k], c1[k], 0.012, segs=6, mat_idx=1)
            add_strut(bm, c1[k], c1[nk], 0.008, segs=5, mat_idx=1)
            add_strut(bm, c0[k], c1[nk], 0.006, segs=5, mat_idx=1)
            add_strut(bm, c0[nk], c1[k], 0.006, segs=5, mat_idx=1)
    # Two Microwave Dishes + Tri-Sector 5G MIMO Array + Beacon
    add_cyl(bm, (0.12, 0.0, 0.62), 0.075, 0.01, 0.04, segs=16, mat_idx=2)
    add_cyl(bm, (-0.11, 0.04, 0.74), 0.065, 0.01, 0.035, segs=16, mat_idx=2)
    for ang in (0.0, 2.094, 4.188):
        add_box(bm, (math.cos(ang) * 0.095, math.sin(ang) * 0.095, 0.87), (0.035, 0.068, 0.16), mat_idx=2, rot_z=ang)
    add_cyl(bm, (0, 0, 1.03), 0.024, 0.016, 0.11, segs=10, mat_idx=3)
    finalize_and_export("infra_telecom", bm, [m_pad_dark, m_steel, m_hosp_white, m_hosp_red, m_tx_green], out_dir, smooth_mats=(1, 2, 3))

    # =========================================================================
    # 11. FIRE & RESCUE HEADQUARTERS (brick facade, 3 glazed fire doors + parked pumper truck + brick drill tower)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:hosp_white, 2:fire_red, 3:brick, 4:glass_warm, 5:steel, 6:glass_cool
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.96, 0.07), chamfer=0.02, mat_idx=0)
    add_chamfer_box(bm, (-0.10, 0.06, 0.28), (0.72, 0.56, 0.42), chamfer=0.015, mat_idx=3)  # brick apparatus house
    add_box(bm, (-0.10, 0.06, 0.50), (0.76, 0.60, 0.035), mat_idx=1)  # roof fascia trim
    for gx, is_open in ((-0.32, False), (-0.10, True), (0.12, False)):
        add_box(bm, (gx, -0.222, 0.21), (0.17, 0.02, 0.26), mat_idx=0 if is_open else 2)
        if not is_open:
            add_box(bm, (gx, -0.233, 0.25), (0.13, 0.008, 0.055), mat_idx=4)  # door glass panel
    # Upper Crew Mezzanine Glazing Ribbon
    add_box(bm, (-0.10, -0.222, 0.42), (0.62, 0.018, 0.085), mat_idx=4)
    # Sculpted Mini Fire Engine parked cleanly in front of Open Bay #2
    add_chamfer_box(bm, (-0.10, -0.36, 0.115), (0.11, 0.22, 0.085), chamfer=0.012, mat_idx=2)
    add_box(bm, (-0.10, -0.43, 0.135), (0.102, 0.065, 0.045), mat_idx=6)  # cab windshield
    add_box(bm, (-0.10, -0.33, 0.165), (0.045, 0.16, 0.016), mat_idx=5)  # chrome extension ladder
    # Tall Brick Watch & Hose-Drying Tower
    add_chamfer_box(bm, (0.36, 0.14, 0.50), (0.21, 0.22, 0.86), chamfer=0.015, mat_idx=3)
    add_box(bm, (0.36, 0.028, 0.54), (0.065, 0.015, 0.62), mat_idx=6)  # vertical stair glazing strip
    add_box(bm, (0.36, 0.14, 0.945), (0.25, 0.26, 0.045), mat_idx=2)
    add_cyl(bm, (0.36, 0.14, 1.01), 0.018, 0.018, 0.08, segs=8, mat_idx=2)
    finalize_and_export("infra_fire_station", bm, [m_pad_dark, m_hosp_white, m_fire_red, m_brick, m_glass_warm, m_steel, m_glass_cool], out_dir, smooth_mats=(5, 6))

    # =========================================================================
    # 12. FUEL & EMERGENCY LOGISTICS DEPOT (floating-roof storage tanks in spill bund wall + gantry rack)
    # =========================================================================
    bm = bmesh.new()
    # 0:pad_dark, 1:hosp_white, 2:precast, 3:steel, 4:fire_red, 5:tx_green
    add_chamfer_box(bm, (0, 0, 0.035), (0.98, 0.96, 0.07), chamfer=0.02, mat_idx=0)
    # Spill Containment Bund Wall surrounding dual vertical bulk fuel tanks
    add_box(bm, (-0.18, -0.14, 0.11), (0.56, 0.56, 0.08), mat_idx=2)
    add_box(bm, (-0.18, -0.14, 0.12), (0.50, 0.50, 0.07), mat_idx=0)
    for tx, ty in ((-0.31, -0.24), (-0.05, -0.24), (-0.18, -0.02)):
        add_cyl(bm, (tx, ty, 0.28), 0.11, 0.11, 0.36, segs=22, mat_idx=1)
        add_cyl(bm, (tx, ty, 0.465), 0.114, 0.114, 0.015, segs=22, mat_idx=4)  # red safety tank rim
    # Fuel Tanker Loading Rack + Manifold Pipes
    add_box(bm, (0.28, 0.22, 0.28), (0.30, 0.36, 0.03), mat_idx=3)
    for gx, gy in ((0.16, 0.08), (0.40, 0.08), (0.16, 0.36), (0.40, 0.36)):
        add_cyl(bm, (gx, gy, 0.175), 0.016, 0.016, 0.21, segs=8, mat_idx=3)
    add_chamfer_box(bm, (0.28, 0.22, 0.14), (0.10, 0.24, 0.08), chamfer=0.012, mat_idx=5)  # fuel relief truck
    finalize_and_export("infra_fuel_depot", bm, [m_pad_dark, m_hosp_white, m_precast, m_steel, m_fire_red, m_tx_green], out_dir, smooth_mats=(1, 3))

    # =========================================================================
    # 13. ORGANIC BRANCHED MONSOON STREET TREE (56 feathery sprays + multi-fork hardwood trunk)
    # =========================================================================
    bm = bmesh.new()
    add_organic_tree_canopy(bm, mat_trunk=0, mat_leaf_a=1, mat_leaf_b=2, seed=1201)
    finalize_and_export("foliage_tree", bm, [m_trunk, m_canopy_a, m_canopy_b], out_dir, smooth_mats=(0, 1, 2), skip_split_mats=(1, 2))

    # Build all sculpted Vehicles, Bridges & Street Props!
    build_vehicles_and_props(out_dir)


if __name__ == "__main__":
    args = parse_args()
    build_all(Path(args.out).resolve())
