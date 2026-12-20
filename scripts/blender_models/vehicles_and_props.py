"""Sculpted Aerodynamic Blender 4.5 Vehicles, Cable-Stayed Bridges & Street Props."""

from __future__ import annotations

import math
from pathlib import Path
from typing import List, Tuple

import bmesh

from primitives import (
    add_box,
    add_chamfer_box,
    add_cyl,
    add_strut,
    finalize_and_export,
    make_mat,
    make_pbr_tex_mat,
)


def _add_extruded_side_profile(
    bm: bmesh.types.BMesh,
    xz_pts: List[Tuple[float, float]],
    y_half: float,
    taper_top_y: float = 0.85,
    mat_idx: int = 0,
    bevel_offset: float = 0.014,
):
    """Builds an automotive-chamfered vehicle body loft from a 2D (x, z) silhouette with optional smooth bevel."""
    n = len(xz_pts)
    max_z = max(z for _, z in xz_pts) or 1.0
    min_z = min(z for _, z in xz_pts)
    span_z = max(1e-4, max_z - min_z)

    v_left, v_right = [], []
    for x, z in xz_pts:
        t = (z - min_z) / span_z
        hy = y_half * (1.0 - (1.0 - taper_top_y) * (t * t))
        v_left.append(bm.verts.new((x, -hy, z)))
        v_right.append(bm.verts.new((x, hy, z)))

    faces_made = []
    f_l = bm.faces.new(list(reversed(v_left)))
    f_l.material_index = mat_idx
    faces_made.append(f_l)
    f_r = bm.faces.new(v_right)
    f_r.material_index = mat_idx
    faces_made.append(f_r)
    for i in range(n):
        ni = (i + 1) % n
        fs = bm.faces.new([v_left[i], v_left[ni], v_right[ni], v_right[i]])
        fs.material_index = mat_idx
        faces_made.append(fs)

    if bevel_offset > 0:
        edges_b = list({e for f in faces_made for e in f.edges})
        try:
            bmesh.ops.bevel(
                bm,
                geom=edges_b,
                offset=bevel_offset,
                offset_type="OFFSET",
                segments=2,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
        except Exception:
            pass


def _add_wheels(bm: bmesh.types.BMesh, x_positions, y_track: float, r_wheel: float, z_wheel: float, mat_tire: int, mat_rim: int):
    segs = 28
    half_w = r_wheel * 0.44
    r_hub = r_wheel * 0.62
    r_center = r_wheel * 0.22
    for wx in x_positions:
        for side in (-1.0, 1.0):
            wy = side * y_track
            # Inner fender-arch backing disc (dark wheel well depth)
            arch_pts = [
                bm.verts.new((wx + math.cos(2.0 * math.pi * i / 18) * (r_wheel * 1.15), wy - side * (half_w * 0.72), z_wheel + math.sin(2.0 * math.pi * i / 18) * (r_wheel * 1.15)))
                for i in range(18)
            ]
            f_arch = bm.faces.new(arch_pts if side < 0 else list(reversed(arch_pts)))
            f_arch.material_index = mat_tire

            pts_l, pts_r = [], []
            hub_l, hub_r = [], []
            ctr_l, ctr_r = [], []
            for i in range(segs):
                a = (2.0 * math.pi * i) / segs
                ca, sa = math.cos(a), math.sin(a)
                pts_l.append(bm.verts.new((wx + ca * r_wheel, wy - half_w, z_wheel + sa * r_wheel)))
                pts_r.append(bm.verts.new((wx + ca * r_wheel, wy + half_w, z_wheel + sa * r_wheel)))
                hub_l.append(bm.verts.new((wx + ca * r_hub, wy - half_w - 0.004, z_wheel + sa * r_hub)))
                hub_r.append(bm.verts.new((wx + ca * r_hub, wy + half_w + 0.004, z_wheel + sa * r_hub)))
                ctr_l.append(bm.verts.new((wx + ca * r_center, wy - half_w - 0.009, z_wheel + sa * r_center)))
                ctr_r.append(bm.verts.new((wx + ca * r_center, wy + half_w + 0.009, z_wheel + sa * r_center)))
            bm.faces.new(list(reversed(pts_l))).material_index = mat_tire
            bm.faces.new(pts_r).material_index = mat_tire
            bm.faces.new(list(reversed(hub_l))).material_index = mat_rim
            bm.faces.new(hub_r).material_index = mat_rim
            bm.faces.new(list(reversed(ctr_l))).material_index = mat_tire
            bm.faces.new(ctr_r).material_index = mat_tire
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new([pts_l[i], pts_l[ni], pts_r[ni], pts_r[i]]).material_index = mat_tire
            # Sculpted 5-spoke lug bars across outer rim
            for sp in range(5):
                sa_ang = (2.0 * math.pi * sp) / 5.0
                cx = wx + math.cos(sa_ang) * (r_hub * 0.55)
                cz = z_wheel + math.sin(sa_ang) * (r_hub * 0.55)
                add_box(bm, (cx, wy + side * (half_w + 0.006), cz), (r_hub * 0.42, 0.008, r_hub * 0.14), mat_idx=mat_rim)


def build_vehicles_and_props(out_dir: Path):
    m_tire = make_mat("VehRubberTire", (0.035, 0.035, 0.04, 1.0), roughness=0.88)
    m_alloy = make_mat("VehAlloyRim", (0.76, 0.79, 0.84, 1.0), roughness=0.18, metallic=0.94)
    m_glass = make_mat("VehWindshield", (0.03, 0.07, 0.12, 1.0), roughness=0.04, metallic=0.82, coat=1.0)
    m_headlight = make_mat("VehHeadlight", (1.0, 0.94, 0.80, 1.0), roughness=0.1, emission=(1.0, 0.92, 0.72), emission_strength=2.2)
    m_taillight = make_mat("VehTaillight", (0.82, 0.03, 0.04, 1.0), roughness=0.12, emission=(0.86, 0.04, 0.05), emission_strength=1.4)
    m_siren_blue = make_mat("VehSirenBlue", (0.06, 0.36, 0.96, 1.0), roughness=0.12, emission=(0.08, 0.42, 0.98), emission_strength=2.2)

    m_car_silver = make_mat("VehPaintSilver", (0.58, 0.62, 0.68, 1.0), roughness=0.14, metallic=0.72, coat=1.0)
    m_car_navy = make_mat("VehPaintNavy", (0.06, 0.14, 0.30, 1.0), roughness=0.14, metallic=0.68, coat=1.0)
    m_white = make_mat("VehBodyWhite", (0.90, 0.92, 0.95, 1.0), roughness=0.22, metallic=0.15, coat=0.9)
    m_fire_red = make_mat("VehFireRed", (0.74, 0.04, 0.05, 1.0), roughness=0.16, metallic=0.35, coat=1.0)
    m_bus_teal = make_mat("VehTransitTeal", (0.08, 0.38, 0.34, 1.0), roughness=0.24, metallic=0.28, coat=0.85)

    m_concrete = make_pbr_tex_mat("BridgeConcrete", "concrete_floor_02", tint=(0.82, 0.85, 0.88, 1.0), uv_scale=2.4, normal_strength=0.9)
    m_asphalt = make_pbr_tex_mat("BridgeAsphalt", "asphalt_02", diffuse_name="road_marked_diffuse.jpg", tint=(0.85, 0.86, 0.88, 1.0), uv_scale=2.0, normal_strength=0.95)
    m_cable = make_mat("BridgeSteelCable", (0.76, 0.79, 0.83, 1.0), roughness=0.26, metallic=0.90)
    m_pole = make_pbr_tex_mat("StreetSteelPole", "corrugated_iron", tint=(0.35, 0.39, 0.44, 1.0), uv_scale=3.0, metallic=0.86, roughness_override=0.30)
    m_lamp_glow = make_mat("StreetLampLED", (1.0, 0.82, 0.44, 1.0), roughness=0.12, emission=(1.0, 0.80, 0.42), emission_strength=2.8)

    # 1. Aerodynamic Sculpted Sports Sedan (beveled hood, sloped coupe roofline, bumpers, side mirrors, 5-spoke alloys)
    bm = bmesh.new()
    # 0:paint, 1:tire, 2:alloy, 3:glass, 4:headlight, 5:taillight
    sedan_body = [(-0.46, 0.072), (0.45, 0.070), (0.485, 0.125), (0.455, 0.175), (0.20, 0.205), (-0.42, 0.215), (-0.485, 0.155)]
    _add_extruded_side_profile(bm, sedan_body, y_half=0.208, taper_top_y=0.92, mat_idx=0, bevel_offset=0.016)
    sedan_cabin = [(-0.34, 0.198), (0.21, 0.198), (0.07, 0.312), (-0.19, 0.312)]
    _add_extruded_side_profile(bm, sedan_cabin, y_half=0.176, taper_top_y=0.80, mat_idx=3, bevel_offset=0.012)
    add_box(bm, (-0.06, 0.0, 0.316), (0.25, 0.286, 0.014), mat_idx=0)  # painted panoramic roof frame
    add_box(bm, (-0.445, 0.0, 0.228), (0.055, 0.34, 0.012), mat_idx=0)  # subtle rear trunk lip spoiler
    add_box(bm, (0.482, 0.0, 0.095), (0.03, 0.39, 0.034), mat_idx=1)  # front splitter bumper
    add_box(bm, (-0.482, 0.0, 0.105), (0.03, 0.39, 0.038), mat_idx=1)  # rear diffuser bumper
    add_box(bm, (0.470, -0.135, 0.142), (0.025, 0.075, 0.026), mat_idx=4)
    add_box(bm, (0.470, 0.135, 0.142), (0.025, 0.075, 0.026), mat_idx=4)
    add_box(bm, (-0.472, 0.0, 0.180), (0.022, 0.35, 0.022), mat_idx=5)  # full-width LED tail light bar
    add_box(bm, (0.478, 0.0, 0.125), (0.02, 0.18, 0.040), mat_idx=2)  # chrome kidney grille
    add_box(bm, (0.12, -0.218, 0.21), (0.035, 0.048, 0.022), mat_idx=0)
    add_box(bm, (0.12, 0.218, 0.21), (0.035, 0.048, 0.022), mat_idx=0)
    _add_wheels(bm, (-0.28, 0.28), 0.188, 0.076, 0.076, mat_tire=1, mat_rim=2)
    finalize_and_export("vehicle_sedan", bm, [m_car_silver, m_tire, m_alloy, m_glass, m_headlight, m_taillight], out_dir)

    # 2. Modern Urban SUV (chamfered fenders, wheel-arch cladding, roof rack rails, alloy rims)
    bm = bmesh.new()
    suv_body = [(-0.46, 0.085), (0.46, 0.085), (0.485, 0.155), (0.455, 0.215), (0.18, 0.238), (-0.44, 0.242), (-0.475, 0.17)]
    _add_extruded_side_profile(bm, suv_body, y_half=0.224, taper_top_y=0.93, mat_idx=0, bevel_offset=0.016)
    suv_cabin = [(-0.415, 0.23), (0.205, 0.23), (0.08, 0.368), (-0.365, 0.368)]
    _add_extruded_side_profile(bm, suv_cabin, y_half=0.195, taper_top_y=0.84, mat_idx=3, bevel_offset=0.012)
    add_box(bm, (-0.14, 0.0, 0.372), (0.43, 0.33, 0.016), mat_idx=0)
    add_box(bm, (-0.14, -0.14, 0.388), (0.38, 0.018, 0.018), mat_idx=2)
    add_box(bm, (-0.14, 0.14, 0.388), (0.38, 0.018, 0.018), mat_idx=2)
    add_box(bm, (0.482, 0.0, 0.11), (0.032, 0.42, 0.044), mat_idx=1)  # skid bumper
    add_box(bm, (0.480, 0.0, 0.165), (0.022, 0.20, 0.048), mat_idx=2)  # chrome SUV grille
    add_box(bm, (0.475, -0.145, 0.168), (0.024, 0.08, 0.032), mat_idx=4)
    add_box(bm, (0.475, 0.145, 0.168), (0.024, 0.08, 0.032), mat_idx=4)
    add_box(bm, (-0.472, -0.145, 0.190), (0.022, 0.08, 0.036), mat_idx=5)
    add_box(bm, (-0.472, 0.145, 0.190), (0.022, 0.08, 0.036), mat_idx=5)
    _add_wheels(bm, (-0.29, 0.29), 0.202, 0.086, 0.086, mat_tire=1, mat_rim=2)
    finalize_and_export("vehicle_suv", bm, [m_car_navy, m_tire, m_alloy, m_glass, m_headlight, m_taillight], out_dir)

    # 3. Emergency ICU Ambulance (aerodynamic sloped front cab + crisp medical box + red livery + siren bar)
    bm = bmesh.new()
    # 0:white, 1:tire, 2:alloy, 3:glass, 4:headlight, 5:taillight(red), 6:siren_blue
    amb_cab = [(0.08, 0.085), (0.46, 0.085), (0.48, 0.16), (0.43, 0.225), (0.28, 0.235), (0.18, 0.365), (0.08, 0.365)]
    _add_extruded_side_profile(bm, amb_cab, y_half=0.205, taper_top_y=0.90, mat_idx=0)
    add_box(bm, (0.235, 0.0, 0.295), (0.16, 0.37, 0.10), mat_idx=3)  # cab windshield & side windows
    amb_box = [(-0.46, 0.09), (0.09, 0.09), (0.09, 0.39), (-0.46, 0.39)]
    _add_extruded_side_profile(bm, amb_box, y_half=0.23, taper_top_y=0.98, mat_idx=0)
    add_box(bm, (-0.185, -0.232, 0.225), (0.50, 0.012, 0.042), mat_idx=5)  # crimson side band
    add_box(bm, (-0.185, 0.232, 0.225), (0.50, 0.012, 0.042), mat_idx=5)
    add_box(bm, (0.14, -0.07, 0.405), (0.055, 0.12, 0.032), mat_idx=5)  # siren red
    add_box(bm, (0.14, 0.07, 0.405), (0.055, 0.12, 0.032), mat_idx=6)  # siren blue
    add_box(bm, (0.475, -0.14, 0.155), (0.02, 0.075, 0.036), mat_idx=4)
    add_box(bm, (0.475, 0.14, 0.155), (0.02, 0.075, 0.036), mat_idx=4)
    _add_wheels(bm, (-0.28, 0.29), 0.205, 0.084, 0.084, mat_tire=1, mat_rim=2)
    finalize_and_export("vehicle_ambulance", bm, [m_white, m_tire, m_alloy, m_glass, m_headlight, m_taillight, m_siren_blue], out_dir)

    # 4. Heavy Fire Engine Pumper (sleek angled cab, chrome bumper, pump control bay, articulated roof ladder)
    bm = bmesh.new()
    fire_cab = [(0.14, 0.09), (0.46, 0.09), (0.48, 0.25), (0.43, 0.355), (0.14, 0.355)]
    _add_extruded_side_profile(bm, fire_cab, y_half=0.22, taper_top_y=0.95, mat_idx=0)
    add_box(bm, (0.462, 0.0, 0.285), (0.035, 0.38, 0.095), mat_idx=3)  # panorama windshield
    add_box(bm, (0.482, 0.0, 0.16), (0.02, 0.28, 0.07), mat_idx=2)  # chrome radiator grille
    add_box(bm, (0.48, 0.0, 0.095), (0.035, 0.44, 0.03), mat_idx=2)  # chrome bumper
    fire_rear = [(-0.48, 0.09), (0.13, 0.09), (0.13, 0.34), (-0.48, 0.34)]
    _add_extruded_side_profile(bm, fire_rear, y_half=0.22, taper_top_y=0.98, mat_idx=0)
    add_box(bm, (-0.18, 0.0, 0.215), (0.44, 0.448, 0.16), mat_idx=2)  # brushed roller bay shutters
    # Chrome Extension Ladder Rack
    add_box(bm, (-0.16, -0.07, 0.36), (0.58, 0.024, 0.028), mat_idx=2)
    add_box(bm, (-0.16, 0.07, 0.36), (0.58, 0.024, 0.028), mat_idx=2)
    for rx in (-0.40, -0.28, -0.16, -0.04, 0.08):
        add_box(bm, (rx, 0.0, 0.36), (0.018, 0.14, 0.02), mat_idx=2)
    add_box(bm, (0.28, -0.08, 0.37), (0.055, 0.12, 0.032), mat_idx=5)
    add_box(bm, (0.28, 0.08, 0.37), (0.055, 0.12, 0.032), mat_idx=6)
    add_box(bm, (0.485, -0.16, 0.165), (0.02, 0.065, 0.035), mat_idx=4)
    add_box(bm, (0.485, 0.16, 0.165), (0.02, 0.065, 0.035), mat_idx=4)
    _add_wheels(bm, (-0.30, 0.30), 0.21, 0.088, 0.088, mat_tire=1, mat_rim=2)
    finalize_and_export("vehicle_firetruck", bm, [m_fire_red, m_tire, m_alloy, m_glass, m_headlight, m_taillight, m_siren_blue], out_dir)

    # 5. Smart City Low-Floor Transit Bus
    bm = bmesh.new()
    bus_prof = [(-0.48, 0.085), (0.48, 0.085), (0.495, 0.22), (0.47, 0.37), (-0.48, 0.37)]
    _add_extruded_side_profile(bm, bus_prof, y_half=0.205, taper_top_y=0.96, mat_idx=0)
    add_box(bm, (0.04, 0.0, 0.265), (0.88, 0.415, 0.125), mat_idx=3)  # flush passenger glazing
    add_box(bm, (0.485, 0.0, 0.255), (0.02, 0.36, 0.15), mat_idx=3)  # front windscreen
    add_box(bm, (-0.12, 0.0, 0.382), (0.22, 0.24, 0.03), mat_idx=2)
    add_box(bm, (0.18, 0.0, 0.382), (0.22, 0.24, 0.03), mat_idx=2)
    add_box(bm, (0.49, -0.13, 0.145), (0.018, 0.07, 0.032), mat_idx=4)
    add_box(bm, (0.49, 0.13, 0.145), (0.018, 0.07, 0.032), mat_idx=4)
    _add_wheels(bm, (-0.30, 0.32), 0.198, 0.082, 0.082, mat_tire=1, mat_rim=2)
    finalize_and_export("vehicle_bus", bm, [m_bus_teal, m_tire, m_alloy, m_glass, m_headlight], out_dir)

    # 6. Cable-Stayed River Crossing Bridge
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.20), (0.98, 0.46, 0.045), mat_idx=0)
    add_box(bm, (0, 0, 0.226), (0.98, 0.36, 0.015), mat_idx=1)
    for sy in (-0.21, 0.21):
        add_box(bm, (0, sy, 0.248), (0.98, 0.026, 0.052), mat_idx=0)
    for px in (-0.24, 0.24):
        add_box(bm, (px, 0, 0.09), (0.08, 0.42, 0.18), mat_idx=0)
        for py in (-0.20, 0.20):
            add_strut(bm, (px, py, 0.22), (px, py * 0.65, 0.86), 0.022, segs=8, mat_idx=0)
        add_box(bm, (px, 0, 0.82), (0.045, 0.28, 0.04), mat_idx=0)
        add_box(bm, (px, 0, 0.54), (0.04, 0.34, 0.03), mat_idx=0)
        for cy_side in (-1.0, 1.0):
            for k in (0.10, 0.17, 0.24):
                p_top = (px, cy_side * 0.13, 0.80 - (k - 0.10) * 0.45)
                add_strut(bm, p_top, (px - k, cy_side * 0.20, 0.24), 0.004, segs=5, mat_idx=2)
                add_strut(bm, p_top, (px + k, cy_side * 0.20, 0.24), 0.004, segs=5, mat_idx=2)
    for lx in (-0.36, 0.0, 0.36):
        add_cyl(bm, (lx, -0.21, 0.33), 0.008, 0.006, 0.14, segs=6, mat_idx=2)
        add_box(bm, (lx, -0.17, 0.395), (0.024, 0.06, 0.012), mat_idx=3)
    finalize_and_export("infra_bridge", bm, [m_concrete, m_asphalt, m_cable, m_lamp_glow], out_dir)

    # 7. City Avenue Streetlamp
    bm = bmesh.new()
    add_cyl(bm, (0, 0, 0.05), 0.08, 0.055, 0.10, segs=8, mat_idx=0)
    add_cyl(bm, (0, 0, 0.48), 0.035, 0.022, 0.84, segs=8, mat_idx=0)
    add_strut(bm, (0, 0, 0.88), (0.24, 0, 0.96), 0.016, segs=6, mat_idx=0)
    add_box(bm, (0.26, 0, 0.965), (0.14, 0.075, 0.026), mat_idx=0)
    add_box(bm, (0.26, 0, 0.948), (0.11, 0.055, 0.012), mat_idx=1)
    finalize_and_export("prop_streetlight", bm, [m_pole, m_lamp_glow], out_dir)
