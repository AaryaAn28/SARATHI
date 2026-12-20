#!/usr/bin/env python3
"""
S.A.R.A.T.H.I — CASCADETWIN Blender 4.5 RTX City & Animated Flood Physics Studio
==================================================================================
Executed headless inside Blender 4.5 LTS:
  blender --background --factory-startup --python render_city_studio.py -- --manifest <manifest.json>

Features:
  - Dense Copernicus DEM terrain with WorldCover biomes, micro-bump & twilight puddles
  - Clipped rain-slick asphalt roads + raised sidewalks + streetlights + Cable-Stayed River Bridges
  - 20 sculpted parametric BIM buildings & emergency utilities with dusk illuminated rooms
  - Sculpted 3D Cars, SUVs, Buses, ICU Ambulances & Fire Engines driving along dry avenues
  - Animated Blender Flowing Water mesh driven by dual moving Displacement modifiers +
    animated UV wave bump + Ambient Occlusion shoreline white foam + flood crest rise
  - Animated Cascade Arc Packets + Fresnel Holographic Protection Domes
  - Renders 5 Cycles OptiX RTX stills AND H.264 .mp4 cinema animation via Blender FFMPEG
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

WORLD_SPAN = 480.0
HALF_CLAMP = WORLD_SPAN * 0.492
TEX_ROOT = Path(__file__).resolve().parents[2] / "data" / "textures"
TEX_PBR_DIR = TEX_ROOT / "pbr"
HDRI_EXR_PATH = TEX_ROOT / "hdri" / "kloppenheim_06_puresky_2k.exr"


def _load_tex(path: Path, colorspace: str = "sRGB") -> bpy.types.Image | None:
    if not path.exists():
        return None
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def _mix_rgba(nodes, links, fac_sock_or_val, col_a, col_b, blend_type: str = "MIX"):
    m = nodes.new("ShaderNodeMix")
    m.data_type = "RGBA"
    m.blend_type = blend_type
    if isinstance(fac_sock_or_val, (int, float)):
        m.inputs[0].default_value = float(fac_sock_or_val)
    else:
        links.new(fac_sock_or_val, m.inputs[0])
    ins = [s for s in m.inputs if s.type == "RGBA"]
    outs = [s for s in m.outputs if s.type == "RGBA"]
    if isinstance(col_a, tuple):
        ins[0].default_value = col_a
    else:
        links.new(col_a, ins[0])
    if isinstance(col_b, tuple):
        ins[1].default_value = col_b
    else:
        links.new(col_b, ins[1])
    return outs[0]


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", required=True)
    return p.parse_args(argv)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(65536):
            h.update(chunk)
    return h.hexdigest()


def make_simple_mat(
    name: str,
    rgba,
    roughness=0.45,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    transmission=0.0,
):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if "Transmission Weight" in bsdf.inputs and transmission > 0:
            bsdf.inputs["Transmission Weight"].default_value = transmission
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def make_fresnel_shield_mat() -> bpy.types.Material:
    mat = bpy.data.materials.new("MAT_HolographicShield")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    mix_sh = nodes.new("ShaderNodeMixShader")
    transp = nodes.new("ShaderNodeBsdfTransparent")
    emis = nodes.new("ShaderNodeEmission")
    emis.inputs["Color"].default_value = (0.08, 0.94, 0.65, 1.0)
    emis.inputs["Strength"].default_value = 3.2

    lw = nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.28
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.14
    ramp.color_ramp.elements[0].color = (0.02, 0.02, 0.02, 1.0)
    ramp.color_ramp.elements[1].position = 0.86
    ramp.color_ramp.elements[1].color = (0.60, 0.60, 0.60, 1.0)

    links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], mix_sh.inputs["Fac"])
    links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
    links.new(emis.outputs["Emission"], mix_sh.inputs[2])
    links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_terrain_shader(z_flood: float = -10.0) -> bpy.types.Material:
    """Photogrammetry triplanar PBR ground shader: Urban concrete vs lush grass vs steep cliff rock + wet flooded shoreline."""
    mat = bpy.data.materials.new("MAT_CityTerrain_Biomes")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    attr = nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "BiomeColor"
    sep_bio = nodes.new("ShaderNodeSeparateColor")
    links.new(attr.outputs["Color"], sep_bio.inputs["Color"])  # R = Urban mask, G = Grass/parkland mask

    tc = nodes.new("ShaderNodeTexCoord")
    mp_earth = nodes.new("ShaderNodeMapping")
    mp_earth.inputs["Scale"].default_value = (0.095, 0.095, 0.095)
    links.new(tc.outputs["Object"], mp_earth.inputs["Vector"])

    mp_urb = nodes.new("ShaderNodeMapping")
    mp_urb.inputs["Scale"].default_value = (0.14, 0.14, 0.14)
    links.new(tc.outputs["Object"], mp_urb.inputs["Vector"])

    # Macro color randomization breaks up any tiling across 220m landscape!
    macro_n = nodes.new("ShaderNodeTexNoise")
    macro_n.inputs["Scale"].default_value = 0.065
    macro_n.inputs["Detail"].default_value = 6.0
    links.new(tc.outputs["Object"], macro_n.inputs["Vector"])

    def _img_sample(pack: str, fname: str, mp_node, cs: str = "sRGB", fallback=(0.15, 0.25, 0.12, 1.0)):
        im = _load_tex(TEX_PBR_DIR / pack / fname, cs)
        if im:
            n = nodes.new("ShaderNodeTexImage")
            n.image = im
            links.new(mp_node.outputs["Vector"], n.inputs["Vector"])
            return n.outputs["Color"]
        return fallback

    grass_col = _img_sample("leafy_grass", "diffuse.jpg", mp_earth)
    aer_col = _img_sample("aerial_grass_rock", "diffuse.jpg", mp_earth)
    rock_col = _img_sample("rock_ground_02", "diffuse.jpg", mp_earth)
    urb_col = _img_sample("concrete_floor_02", "diffuse.jpg", mp_urb)
    mud_col = _img_sample("coast_sand_rocks_02", "diffuse.jpg", mp_earth)

    grass_nrm = _img_sample("leafy_grass", "nor_gl.png", mp_earth, "Non-Color", (0.5, 0.5, 1.0, 1.0))
    rock_nrm = _img_sample("rock_ground_02", "nor_gl.png", mp_earth, "Non-Color", (0.5, 0.5, 1.0, 1.0))
    urb_nrm = _img_sample("concrete_floor_02", "nor_gl.png", mp_urb, "Non-Color", (0.5, 0.5, 1.0, 1.0))

    # 1. Blend Grass + Meadow Aerial Rock Variation (sunlit Bhubaneswar monsoon greenery)
    veg_raw = _mix_rgba(nodes, links, macro_n.outputs["Fac"], grass_col, aer_col, "MIX")
    veg_col = _mix_rgba(nodes, links, 0.22, veg_raw, (0.28, 0.40, 0.18, 1.0), "MIX")

    # 2. Steep slope reveals weathered cliff rock automatically via dot(Normal, Up)
    geom = nodes.new("ShaderNodeNewGeometry")
    sep_n = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geom.outputs["Normal"], sep_n.inputs["Vector"])
    slope_rng = nodes.new("ShaderNodeMapRange")
    slope_rng.inputs["From Min"].default_value = 0.80
    slope_rng.inputs["From Max"].default_value = 0.94
    slope_rng.inputs["To Min"].default_value = 1.0  # steep rock
    slope_rng.inputs["To Max"].default_value = 0.0  # flat meadow
    slope_rng.clamp = True
    links.new(sep_n.outputs["Z"], slope_rng.inputs["Value"])
    nat_col = _mix_rgba(nodes, links, slope_rng.outputs["Result"], veg_col, rock_col, "MIX")

    # 3. Blend Urban City Pad (Sunlit weathered limestone/concrete plazas, never charcoal mud)
    urb_slate = _mix_rgba(nodes, links, 0.42, urb_col, (0.36, 0.37, 0.39, 1.0), "MULTIPLY")
    dry_col = _mix_rgba(nodes, links, sep_bio.outputs["Red"], nat_col, urb_slate, "MIX")

    # 4. Wet Flood Shoreline Transition Band! Darkens & turns glossy near/below z_flood!
    sep_pos = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geom.outputs["Position"], sep_pos.inputs["Vector"])
    wet_rng = nodes.new("ShaderNodeMapRange")
    wet_rng.inputs["From Min"].default_value = z_flood - 0.15
    wet_rng.inputs["From Max"].default_value = z_flood + 0.55
    wet_rng.inputs["To Min"].default_value = 1.0  # submerged / soaked
    wet_rng.inputs["To Max"].default_value = 0.0  # dry
    wet_rng.clamp = True
    links.new(sep_pos.outputs["Z"], wet_rng.inputs["Value"])

    soaked_mud = _mix_rgba(nodes, links, 0.55, _mix_rgba(nodes, links, 0.45, dry_col, mud_col, "MIX"), (0.28, 0.30, 0.30, 1.0), "MULTIPLY")
    final_col = _mix_rgba(nodes, links, wet_rng.outputs["Result"], dry_col, soaked_mud, "MIX")
    links.new(final_col, bsdf.inputs["Base Color"])

    # Roughness: Dry ground (0.78..0.92) -> Mirror-wet soaked shore (0.04)
    dry_r = nodes.new("ShaderNodeMapRange")
    dry_r.inputs["From Min"].default_value = 0.0
    dry_r.inputs["From Max"].default_value = 1.0
    dry_r.inputs["To Min"].default_value = 0.88
    dry_r.inputs["To Max"].default_value = 0.62
    links.new(sep_bio.outputs["Red"], dry_r.inputs["Value"])

    wet_r = nodes.new("ShaderNodeMapRange")
    wet_r.inputs["From Min"].default_value = 0.0
    wet_r.inputs["From Max"].default_value = 1.0
    wet_r.inputs["To Min"].default_value = 0.84
    wet_r.inputs["To Max"].default_value = 0.04
    wet_r.clamp = True
    links.new(wet_rng.outputs["Result"], wet_r.inputs["Value"])

    r_min = nodes.new("ShaderNodeMath")
    r_min.operation = "MINIMUM"
    links.new(dry_r.outputs["Result"], r_min.inputs[0])
    links.new(wet_r.outputs["Result"], r_min.inputs[1])
    links.new(r_min.outputs["Value"], bsdf.inputs["Roughness"])

    # Combine Grass/Rock/Concrete Photogrammetry Normal Maps
    n_nat = _mix_rgba(nodes, links, slope_rng.outputs["Result"], grass_nrm, rock_nrm, "MIX")
    n_fin = _mix_rgba(nodes, links, sep_bio.outputs["Red"], n_nat, urb_nrm, "MIX")
    nmap = nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.88
    links.new(n_fin, nmap.inputs["Color"])
    links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_wet_asphalt_shader(z_flood: float = -10.0) -> bpy.types.Material:
    """Real UV lane-marked photogrammetry asphalt with rain puddle mirror gloss & wet flood soak."""
    mat = bpy.data.materials.new("MAT_WetAsphalt")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nodes.new("ShaderNodeTexCoord")
    img_d = _load_tex(TEX_PBR_DIR / "asphalt_02" / "road_marked_diffuse.jpg", "sRGB") or _load_tex(TEX_PBR_DIR / "asphalt_02" / "diffuse.jpg", "sRGB")
    img_r = _load_tex(TEX_PBR_DIR / "asphalt_02" / "rough.jpg", "Non-Color")
    img_n = _load_tex(TEX_PBR_DIR / "asphalt_02" / "nor_gl.png", "Non-Color")

    puddle = nodes.new("ShaderNodeTexNoise")
    puddle.inputs["Scale"].default_value = 0.16
    puddle.inputs["Detail"].default_value = 6.0
    links.new(tc.outputs["Object"], puddle.inputs["Vector"])

    # Wet flood level mask darkens inundated roads & makes them gleam
    geom = nodes.new("ShaderNodeNewGeometry")
    sep_pos = nodes.new("ShaderNodeSeparateXYZ")
    links.new(geom.outputs["Position"], sep_pos.inputs["Vector"])
    wet_rng = nodes.new("ShaderNodeMapRange")
    wet_rng.inputs["From Min"].default_value = z_flood - 0.15
    wet_rng.inputs["From Max"].default_value = z_flood + 0.55
    wet_rng.inputs["To Min"].default_value = 1.0
    wet_rng.inputs["To Max"].default_value = 0.0
    wet_rng.clamp = True
    links.new(sep_pos.outputs["Z"], wet_rng.inputs["Value"])

    if img_d:
        tx_d = nodes.new("ShaderNodeTexImage")
        tx_d.image = img_d
        links.new(tc.outputs["UV"], tx_d.inputs["Vector"])
        dark_wet = _mix_rgba(nodes, links, 0.55, tx_d.outputs["Color"], (0.04, 0.045, 0.05, 1.0), "MULTIPLY")
        col_out = _mix_rgba(nodes, links, wet_rng.outputs["Result"], tx_d.outputs["Color"], dark_wet, "MIX")
        links.new(col_out, bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.06, 0.065, 0.072, 1.0)

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = (0.04, 0.04, 0.04, 1.0)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = (0.58, 0.58, 0.58, 1.0)
    links.new(puddle.outputs["Fac"], ramp.inputs["Fac"])
    if img_r:
        tx_r = nodes.new("ShaderNodeTexImage")
        tx_r.image = img_r
        links.new(tc.outputs["UV"], tx_r.inputs["Vector"])
        mix_r = nodes.new("ShaderNodeMix")
        mix_r.data_type = "FLOAT"
        links.new(wet_rng.outputs["Result"], mix_r.inputs[0])
        links.new(ramp.outputs["Color"], mix_r.inputs[2])
        mix_r.inputs[3].default_value = 0.03
        links.new(mix_r.outputs[0], bsdf.inputs["Roughness"])
    else:
        links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])

    if img_n:
        tx_n = nodes.new("ShaderNodeTexImage")
        tx_n.image = img_n
        links.new(tc.outputs["UV"], tx_n.inputs["Vector"])
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.90
        links.new(tx_n.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_animated_flowing_water_shader(total_frames: int = 72, volumetric: bool = True) -> bpy.types.Material:
    """True Cycles Beer-Lambert volumetric monsoon floodwater with shoreline foam froth, silt depth absorption & flowing ripples."""
    mat = bpy.data.materials.new("MAT_FlowingWater_RTX")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Physical Water Optics: Rich emerald-teal tropical silt absorption & Fresnel mirror reflection
    water_col = (0.16, 0.44, 0.48, 1.0) if volumetric else (0.025, 0.14, 0.17, 1.0)
    bsdf.inputs["Base Color"].default_value = water_col
    bsdf.inputs["Roughness"].default_value = 0.028
    bsdf.inputs["IOR"].default_value = 1.333
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.55
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.65
        bsdf.inputs["Coat Roughness"].default_value = 0.02
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.82 if volumetric else 0.30
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = 1.0 if volumetric else 0.88

    if volumetric:
        vabs = nodes.new("ShaderNodeVolumeAbsorption")
        vabs.inputs["Color"].default_value = (0.06, 0.28, 0.30, 1.0)
        vabs.inputs["Density"].default_value = 0.95
        links.new(vabs.outputs["Volume"], out.inputs["Volume"])

        # Shoreline Eddy Froth around submerged curbs, slopes and plinths via Cycles AO!
        ao = nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = 6
        ao.inputs["Distance"].default_value = 1.25
        ao_ramp = nodes.new("ShaderNodeValToRGB")
        ao_ramp.color_ramp.elements[0].position = 0.0
        ao_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
        ao_ramp.color_ramp.elements[1].position = 0.32
        ao_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
        links.new(ao.outputs["AO"], ao_ramp.inputs["Fac"])

        col_foam = _mix_rgba(nodes, links, ao_ramp.outputs["Color"], water_col, (0.78, 0.86, 0.88, 1.0), "MIX")
        links.new(col_foam, bsdf.inputs["Base Color"])
        r_foam = nodes.new("ShaderNodeMapRange")
        r_foam.inputs["From Min"].default_value = 0.0
        r_foam.inputs["From Max"].default_value = 1.0
        r_foam.inputs["To Min"].default_value = 0.028
        r_foam.inputs["To Max"].default_value = 0.38
        r_foam.clamp = True
        links.new(ao_ramp.outputs["Color"], r_foam.inputs["Value"])
        links.new(r_foam.outputs["Result"], bsdf.inputs["Roughness"])

    tc = nodes.new("ShaderNodeTexCoord")
    mp1 = nodes.new("ShaderNodeMapping")
    mp1.inputs["Location"].default_value = (0.0, 0.0, 0.0)
    mp1.inputs["Location"].keyframe_insert("default_value", frame=1)
    mp1.inputs["Location"].default_value = (7.2, -5.6, 0.0)
    mp1.inputs["Location"].keyframe_insert("default_value", frame=total_frames)
    links.new(tc.outputs["Object"], mp1.inputs["Vector"])

    mp2 = nodes.new("ShaderNodeMapping")
    mp2.inputs["Location"].default_value = (0.0, 0.0, 0.0)
    mp2.inputs["Location"].keyframe_insert("default_value", frame=1)
    mp2.inputs["Location"].default_value = (-4.8, -6.2, 0.0)
    mp2.inputs["Location"].keyframe_insert("default_value", frame=total_frames)
    links.new(tc.outputs["Object"], mp2.inputs["Vector"])

    n_swell = nodes.new("ShaderNodeTexNoise")
    n_swell.inputs["Scale"].default_value = 14.0
    n_swell.inputs["Detail"].default_value = 7.0
    n_swell.inputs["Roughness"].default_value = 0.52
    links.new(mp1.outputs["Vector"], n_swell.inputs["Vector"])

    n_cap = nodes.new("ShaderNodeTexNoise")
    n_cap.inputs["Scale"].default_value = 46.0
    n_cap.inputs["Detail"].default_value = 9.0
    n_cap.inputs["Roughness"].default_value = 0.58
    links.new(mp2.outputs["Vector"], n_cap.inputs["Vector"])

    add_h = nodes.new("ShaderNodeMath")
    add_h.operation = "MULTIPLY_ADD"
    add_h.inputs[1].default_value = 0.58
    links.new(n_swell.outputs["Fac"], add_h.inputs[0])
    links.new(n_cap.outputs["Fac"], add_h.inputs[2])

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.11
    bump.inputs["Distance"].default_value = 0.018
    links.new(add_h.outputs["Value"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def upgrade_architectural_materials():
    """Preserves scanned Poly Haven UV textures while adding per-instance color/tone variation and metallic/clearcoat polish."""
    def _inject_instance_hsv(mat_cur: bpy.types.Material, hue_span: float, val_min: float, val_max: float):
        nt = mat_cur.node_tree
        ns = nt.nodes
        ls = nt.links
        bsdf_n = ns.get("Principled BSDF")
        if not bsdf_n or not bsdf_n.inputs["Base Color"].is_linked:
            return
        if any(n.type == "OBJECT_INFO" for n in ns):
            return
        src_sock = bsdf_n.inputs["Base Color"].links[0].from_socket
        for lk in list(bsdf_n.inputs["Base Color"].links):
            ls.remove(lk)
        oi = ns.new("ShaderNodeObjectInfo")
        mr_v = ns.new("ShaderNodeMapRange")
        mr_v.inputs["To Min"].default_value = val_min
        mr_v.inputs["To Max"].default_value = val_max
        ls.new(oi.outputs["Random"], mr_v.inputs["Value"])

        mr_h = ns.new("ShaderNodeMapRange")
        mr_h.inputs["To Min"].default_value = 0.5 - hue_span
        mr_h.inputs["To Max"].default_value = 0.5 + hue_span
        ls.new(oi.outputs["Random"], mr_h.inputs["Value"])

        hsv = ns.new("ShaderNodeHueSaturation")
        hsv.inputs["Saturation"].default_value = 0.96
        ls.new(mr_h.outputs["Result"], hsv.inputs["Hue"])
        ls.new(mr_v.outputs["Result"], hsv.inputs["Value"])
        ls.new(src_sock, hsv.inputs["Color"])
        ls.new(hsv.outputs["Color"], bsdf_n.inputs["Base Color"])

    for mat in list(bpy.data.materials):
        if not mat.use_nodes:
            continue
        nodes = mat.node_tree.nodes
        bsdf = nodes.get("Principled BSDF")
        if not bsdf:
            continue
        mname = mat.name.lower()
        has_tex = any(n.type == "TEX_IMAGE" for n in nodes)

        if "vehpaint" in mname or "firered" in mname or "busteal" in mname:
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
                bsdf.inputs["Coat Roughness"].default_value = 0.02
            bsdf.inputs["Roughness"].default_value = 0.12
        elif "windshield" in mname:
            bsdf.inputs["Roughness"].default_value = 0.03
            bsdf.inputs["Metallic"].default_value = 0.85
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
        elif "curtainglass" in mname and has_tex:
            bsdf.inputs["Roughness"].default_value = 0.025
            if "Specular IOR Level" in bsdf.inputs:
                bsdf.inputs["Specular IOR Level"].default_value = 0.72
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
                bsdf.inputs["Coat Roughness"].default_value = 0.012
            if "Emission Strength" in bsdf.inputs and not bsdf.inputs["Emission Strength"].is_linked:
                oi_g = nodes.new("ShaderNodeObjectInfo")
                mr_g = nodes.new("ShaderNodeMapRange")
                mr_g.inputs["To Min"].default_value = 0.16
                mr_g.inputs["To Max"].default_value = 0.55
                mat.node_tree.links.new(oi_g.outputs["Random"], mr_g.inputs["Value"])
                mat.node_tree.links.new(mr_g.outputs["Result"], bsdf.inputs["Emission Strength"])
        elif "leaf" in mname or "canopy" in mname:
            if "Subsurface Weight" in bsdf.inputs:
                bsdf.inputs["Subsurface Weight"].default_value = 0.28
            _inject_instance_hsv(mat, hue_span=0.032, val_min=0.78, val_max=1.22)
        elif any(k in mname for k in ("sandstone", "brick", "precast", "concrete", "plaster", "plinth")):
            _inject_instance_hsv(mat, hue_span=0.045, val_min=0.84, val_max=1.32)


def load_glb_template(path: Path) -> bpy.types.Object | None:
    if not path.exists():
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    created = [o for o in (set(bpy.data.objects) - before) if o.type == "MESH"]
    if not created:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in created:
        o.select_set(True)
    bpy.context.view_layer.objects.active = created[0]
    if len(created) > 1:
        bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.location = (0, 0, 0)
    merged.rotation_euler = (0, 0, 0)
    for col in list(merged.users_collection):
        col.objects.unlink(merged)
    return merged


def setup_compositor_bloom(scene: bpy.types.Scene) -> None:
    scene.use_nodes = True
    tree = scene.node_tree
    nodes = tree.nodes
    links = tree.links
    nodes.clear()
    rl = nodes.new("CompositorNodeRLayers")
    glare = nodes.new("CompositorNodeGlare")
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.threshold = 1.05
    glare.size = 6
    comp = nodes.new("CompositorNodeComposite")
    links.new(rl.outputs["Image"], glare.inputs["Image"])
    links.new(glare.outputs["Image"], comp.inputs["Image"])


def configure_cycles_rtx(scene: bpy.types.Scene, samples: int, res_x: int, res_y: int) -> Dict[str, Any]:
    active_backend = "CYCLES_CPU"
    gpus: List[str] = []
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons.get("cycles").preferences
    for bt in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = bt
            prefs.get_devices()
            devs = [d for d in prefs.devices if d.type == bt]
            if devs:
                for d in prefs.devices:
                    d.use = d.type == bt
                scene.cycles.device = "GPU"
                active_backend = f"CYCLES_{bt}"
                gpus = [d.name for d in devs]
                break
        except Exception:
            continue
    if not gpus:
        scene.cycles.device = "CPU"
    scene.cycles.samples = max(18, int(samples))
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "use_adaptive_sampling"):
        scene.cycles.use_adaptive_sampling = True
    scene.render.resolution_x = int(res_x)
    scene.render.resolution_y = int(res_y)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = -0.10
    return {"backend": active_backend, "gpu_devices": gpus}


def configure_eevee_next(scene: bpy.types.Scene, samples: int, res_x: int, res_y: int) -> str:
    chosen = "BLENDER_EEVEE_NEXT"
    for cand in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = cand
            chosen = cand
            break
        except Exception:
            continue
    ee = getattr(scene, "eevee", None)
    if ee and hasattr(ee, "taa_render_samples"):
        ee.taa_render_samples = max(12, min(32, int(samples)))
    scene.render.resolution_x = int(res_x)
    scene.render.resolution_y = int(res_y)
    scene.render.resolution_percentage = 100
    return chosen


def add_connected_road_ribbons_with_curbs(
    roads: List[Dict[str, Any]],
    to_xy,
    sample_e,
    to_z,
    mat_asphalt,
    mat_curb,
    coll,
    templates: Dict[str, bpy.types.Object | None],
    water_level_m: float,
    total_frames: int = 72,
    avoid_xy: List[Tuple[float, float]] | None = None,
    span_x: float = WORLD_SPAN,
    span_y: float = WORLD_SPAN,
    bridges_data: List[Dict[str, Any]] | None = None,
    traffic_loops: List[Dict[str, Any]] | None = None,
):
    """Builds smoothed non-overlapping roads, full-span structural bridges, streetlights & continuous loop traffic."""
    if not roads:
        return

    hx = span_x * 0.492
    hy = span_y * 0.492
    bm_road = bmesh.new()
    bm_curb = bmesh.new()
    uv_road = bm_road.loops.layers.uv.verify()
    uv_curb = bm_curb.loops.layers.uv.verify()
    bridge_spots: List[Tuple[float, float, float, float]] = []
    lamp_spots: List[Tuple[float, float, float, float]] = []
    vehicle_paths: List[Tuple[Tuple[float, float, float], Tuple[float, float, float], float, bool]] = []

    roads_prioritized = sorted(
        roads,
        key=lambda r: 0
        if r.get("highway") in ("motorway", "trunk", "primary")
        else 1
        if r.get("highway") == "secondary"
        else 2,
    )
    for r_idx, rd in enumerate(roads_prioritized[:8500]):
        coords = rd.get("coords", [])
        if len(coords) < 2:
            continue
        hw_type = rd.get("highway", "residential")
        is_bridge = rd.get("bridge") == "yes"
        is_major = hw_type in ("trunk", "motorway", "primary")
        is_secondary = hw_type == "secondary"
        is_primary = is_major or is_secondary
        half_w = 1.65 if is_major else (1.22 if is_secondary else 0.56)
        curb_w = half_w + (0.28 if is_primary else 0.10)
        base_lift = 0.36 if is_major else (0.26 if is_secondary else 0.15)
        lift = base_lift + (0.75 if is_bridge else 0.0)
        skirt_drop = 0.72 if is_bridge else 0.22

        rd_elevs = rd.get("elevs_m") if (isinstance(rd.get("elevs_m"), list) and len(rd.get("elevs_m", [])) == len(coords)) else None
        raw_pts = []
        for c_i, (lon, lat) in enumerate(coords):
            rx, ry = to_xy(lon, lat)
            if abs(rx) > hx or abs(ry) > hy:
                raw_pts.append(None)
            else:
                em0 = float(rd_elevs[c_i]) if rd_elevs is not None else sample_e(lon, lat)
                raw_pts.append((lon, lat, rx, ry, em0))

        pts_3d = []
        elevs = []
        for idx_p, item in enumerate(raw_pts):
            if item is None:
                pts_3d.append(None)
                elevs.append(0.0)
                continue
            lon, lat, rx, ry, em = item
            pts_3d.append((rx, ry, to_z(em) + lift))
            elevs.append(em)
            if idx_p + 1 < len(raw_pts) and raw_pts[idx_p + 1] is not None:
                n_lon, n_lat, n_rx, n_ry, n_em = raw_pts[idx_p + 1]
                chord_d = math.hypot(n_rx - rx, n_ry - ry)
                n_sub = min(14, max(1, int(chord_d / 4.2)))
                for s_k in range(1, n_sub):
                    t_s = s_k / n_sub
                    srx = rx + (n_rx - rx) * t_s
                    sry = ry + (n_ry - ry) * t_s
                    sem = (em * (1.0 - t_s) + n_em * t_s) if rd_elevs is not None else sample_e(lon + (n_lon - lon) * t_s, lat + (n_lat - lat) * t_s)
                    pts_3d.append((srx, sry, to_z(sem) + lift))
                    elevs.append(sem)

        prev_l = prev_r = prev_cl = prev_cr = prev_bl = prev_br = None
        prev_p = None
        v_dist = 0.0
        for i in range(len(pts_3d)):
            p = pts_3d[i]
            if p is None:
                prev_l = prev_r = prev_cl = prev_cr = prev_bl = prev_br = None
                prev_p = None
                continue
            p_prev = pts_3d[i - 1] if i > 0 else None
            p_next = pts_3d[i + 1] if i + 1 < len(pts_3d) else None
            tx, ty = 0.0, 0.0
            if p_next is not None:
                tx += p_next[0] - p[0]
                ty += p_next[1] - p[1]
            if p_prev is not None:
                tx += p[0] - p_prev[0]
                ty += p[1] - p_prev[1]
            tlen = math.hypot(tx, ty)
            if tlen < 1e-4:
                prev_l = prev_r = prev_cl = prev_cr = prev_bl = prev_br = None
                prev_p = None
                continue
            nx, ny = (-ty / tlen), (tx / tlen)
            yaw = math.atan2(ty, tx)

            cur_l = bm_road.verts.new((p[0] - nx * half_w, p[1] - ny * half_w, p[2]))
            cur_r = bm_road.verts.new((p[0] + nx * half_w, p[1] + ny * half_w, p[2]))
            cur_cl = bm_curb.verts.new((p[0] - nx * curb_w, p[1] - ny * curb_w, p[2] - 0.03))
            cur_cr = bm_curb.verts.new((p[0] + nx * curb_w, p[1] + ny * curb_w, p[2] - 0.03))
            cur_bl = bm_curb.verts.new((p[0] - nx * (curb_w + 0.08), p[1] - ny * (curb_w + 0.08), p[2] - skirt_drop))
            cur_br = bm_curb.verts.new((p[0] + nx * (curb_w + 0.08), p[1] + ny * (curb_w + 0.08), p[2] - skirt_drop))

            if prev_l is not None and prev_r is not None and prev_p is not None:
                seg_len = math.hypot(p[0] - prev_p[0], p[1] - prev_p[1])
                v0 = v_dist * 0.14
                v_dist += seg_len
                v1 = v_dist * 0.14
                try:
                    fr = bm_road.faces.new([prev_l, prev_r, cur_r, cur_l])
                    uv_r_coords = [(0.0, v0), (1.0, v0), (1.0, v1), (0.0, v1)]
                    for lp, uvc in zip(fr.loops, uv_r_coords):
                        lp[uv_road].uv = uvc
                    fc = bm_curb.faces.new([prev_cl, prev_cr, cur_cr, cur_cl])
                    uv_c_coords = [(0.0, v0 * 2.0), (1.0, v0 * 2.0), (1.0, v1 * 2.0), (0.0, v1 * 2.0)]
                    for lp, uvc in zip(fc.loops, uv_c_coords):
                        lp[uv_curb].uv = uvc
                    if prev_bl is not None and prev_br is not None:
                        fl_sk = bm_curb.faces.new([prev_bl, prev_cl, cur_cl, cur_bl])
                        fr_sk = bm_curb.faces.new([prev_cr, prev_br, cur_br, cur_cr])
                        for fs_sk in (fl_sk, fr_sk):
                            for lp, uvc in zip(fs_sk.loops, uv_c_coords):
                                lp[uv_curb].uv = uvc
                except ValueError:
                    pass
                if rd.get("bridge") == "yes" and len(bridge_spots) < 12 and p_prev is not None:
                    mx, my, mz = (p[0] + p_prev[0]) * 0.5, (p[1] + p_prev[1]) * 0.5, (p[2] + p_prev[2]) * 0.5
                    if not any(math.hypot(mx - bx, my - by) < 14.0 for bx, by, _, _ in bridge_spots):
                        bridge_spots.append((mx, my, mz, yaw))
                if is_primary and p_next is not None and len(vehicle_paths) < 56:
                    seg_d = math.hypot(p_next[0] - p[0], p_next[1] - p[1])
                    is_dry = elevs[i] > water_level_m + 0.2
                    if seg_d >= 5.2 and is_dry and (i % 2 == 0 or r_idx % 3 == 0):
                        lx_off, ly_off = -nx * (half_w * 0.42), -ny * (half_w * 0.42)
                        p_start = (p[0] + lx_off, p[1] + ly_off, p[2] + 0.04)
                        p_end = (p_next[0] + lx_off, p_next[1] + ly_off, p_next[2] + 0.04)
                        if not any(math.hypot(p_start[0] - v[0][0], p_start[1] - v[0][1]) < 6.0 for v in vehicle_paths):
                            vehicle_paths.append((p_start, p_end, yaw, True))
                if is_primary and i % 4 == 0 and len(lamp_spots) < 72:
                    lx, ly = p[0] + nx * (half_w + 0.42), p[1] + ny * (half_w + 0.42)
                    if not any(math.hypot(lx - ox, ly - oy) < 14.0 for ox, oy, _, _ in lamp_spots):
                        lamp_spots.append((lx, ly, p[2], yaw + math.pi * 0.5))

            prev_l, prev_r, prev_cl, prev_cr, prev_bl, prev_br = cur_l, cur_r, cur_cl, cur_cr, cur_bl, cur_br
            prev_p = p

    # Parametric Full-Span Bridges matching exact abutment endpoints (NEVER shorter than roads!)
    m_bridge_conc = make_simple_mat("BridgeConcretePier", (0.58, 0.60, 0.64, 1.0), roughness=0.58, metallic=0.12)
    m_bridge_steel = make_simple_mat("BridgeStaySteel", (0.82, 0.85, 0.90, 1.0), roughness=0.22, metallic=0.92)
    bm_br_conc = bmesh.new()
    bm_br_steel = bmesh.new()
    uv_br_road = bm_road.loops.layers.uv.verify()
    uv_br_curb = bm_curb.loops.layers.uv.verify()

    for b_idx, br in enumerate((bridges_data or [])[:120]):
        bpts_geo = br.get("coords") or br.get("pts") or []
        b_elevs = br.get("elevs_m") or []
        if len(bpts_geo) < 2:
            continue
        deck_hw = max(1.95, float(br.get("deck_width_m", 12.0)) * 0.16)
        para_hw = deck_hw + 0.34
        b_3d = []
        for bi, pt_g in enumerate(bpts_geo):
            lon, lat = pt_g[0], pt_g[1]
            bx, by = to_xy(lon, lat)
            if abs(bx) > hx or abs(by) > hy:
                continue
            em = float(b_elevs[bi]) if bi < len(b_elevs) else (float(pt_g[2]) if len(pt_g) >= 3 else sample_e(lon, lat))
            b_3d.append((bx, by, to_z(em) + 1.05))
        if len(b_3d) < 2:
            continue

        total_span = sum(math.hypot(b_3d[k + 1][0] - b_3d[k][0], b_3d[k + 1][1] - b_3d[k][1]) for k in range(len(b_3d) - 1))
        if b_idx < 14:
            bridge_spots.append((b_3d[len(b_3d) // 2][0], b_3d[len(b_3d) // 2][1], b_3d[len(b_3d) // 2][2], math.atan2(b_3d[-1][1] - b_3d[0][1], b_3d[-1][0] - b_3d[0][0])))

        pv_rl = pv_rr = pv_pl = pv_pr = pv_sl = pv_sr = None
        acc_len = 0.0
        n_bpts = len(b_3d)
        pylon_pts = []
        for bi, bp in enumerate(b_3d):
            frac = bi / max(1, n_bpts - 1)
            arch_z = bp[2] + math.sin(frac * math.pi) * min(2.2, max(0.55, total_span * 0.04))
            p_prev = b_3d[bi - 1] if bi > 0 else bp
            p_next = b_3d[bi + 1] if bi + 1 < n_bpts else bp
            tx, ty = p_next[0] - p_prev[0], p_next[1] - p_prev[1]
            tlen = math.hypot(tx, ty)
            if tlen < 1e-4:
                continue
            nx_b, ny_b = (-ty / tlen), (tx / tlen)

            # Deck + parapets
            c_rl = bm_road.verts.new((bp[0] - nx_b * deck_hw, bp[1] - ny_b * deck_hw, arch_z))
            c_rr = bm_road.verts.new((bp[0] + nx_b * deck_hw, bp[1] + ny_b * deck_hw, arch_z))
            c_pl = bm_curb.verts.new((bp[0] - nx_b * para_hw, bp[1] - ny_b * para_hw, arch_z + 0.36))
            c_pr = bm_curb.verts.new((bp[0] + nx_b * para_hw, bp[1] + ny_b * para_hw, arch_z + 0.36))
            c_sl = bm_curb.verts.new((bp[0] - nx_b * para_hw, bp[1] - ny_b * para_hw, arch_z - 0.55))
            c_sr = bm_curb.verts.new((bp[0] + nx_b * para_hw, bp[1] + ny_b * para_hw, arch_z - 0.55))
            if pv_rl is not None and bi > 0:
                seg_l = math.hypot(bp[0] - b_3d[bi - 1][0], bp[1] - b_3d[bi - 1][1])
                v0 = acc_len * 0.14
                acc_len += seg_l
                v1 = acc_len * 0.14
                try:
                    fr = bm_road.faces.new([pv_rl, pv_rr, c_rr, c_rl])
                    for lp, uvc in zip(fr.loops, [(0.0, v0), (1.0, v0), (1.0, v1), (0.0, v1)]):
                        lp[uv_br_road].uv = uvc
                    fc = bm_curb.faces.new([pv_sl, pv_sr, c_sr, c_sl])
                    for lp, uvc in zip(fc.loops, [(0.0, v0), (1.0, v0), (1.0, v1), (0.0, v1)]):
                        lp[uv_br_curb].uv = uvc
                    bm_curb.faces.new([pv_sl, pv_pl, c_pl, c_sl])
                    bm_curb.faces.new([pv_sr, c_sr, c_pr, pv_pr])
                except ValueError:
                    pass
            pv_rl, pv_rr, pv_pl, pv_pr, pv_sl, pv_sr = c_rl, c_rr, c_pl, c_pr, c_sl, c_sr

            # Underwater Piers every 1/3 span + Steel Pylons for main spans
            if total_span >= 10.0 and (bi == round(n_bpts * 0.30) or bi == round(n_bpts * 0.70)):
                for side in (-1.0, 1.0):
                    px_p = bp[0] + nx_b * para_hw * side * 0.85
                    py_p = bp[1] + ny_b * para_hw * side * 0.85
                    bmesh.ops.create_cube(
                        bm_br_conc,
                        size=1.0,
                        matrix=Matrix.Translation((px_p, py_p, arch_z - 2.6)) @ Matrix.Scale(0.75, 4, (1, 0, 0)) @ Matrix.Scale(0.75, 4, (0, 1, 0)) @ Matrix.Scale(5.2, 4, (0, 0, 1)),
                    )
                    if total_span >= 16.0:
                        py_h = min(10.5, max(5.2, total_span * 0.22))
                        bmesh.ops.create_cube(
                            bm_br_steel,
                            size=1.0,
                            matrix=Matrix.Translation((px_p, py_p, arch_z + py_h * 0.5)) @ Matrix.Scale(0.42, 4, (1, 0, 0)) @ Matrix.Scale(0.42, 4, (0, 1, 0)) @ Matrix.Scale(py_h, 4, (0, 0, 1)),
                        )
                        pylon_pts.append((px_p, py_p, arch_z + py_h * 0.94, nx_b, ny_b, side))

        for px_top, py_top, pz_top, nx_b, ny_b, side in pylon_pts:
            for anchor_i in (0, len(b_3d) // 2, len(b_3d) - 1):
                ap = b_3d[anchor_i]
                ax = ap[0] + nx_b * para_hw * side * 0.92
                ay = ap[1] + ny_b * para_hw * side * 0.92
                az = ap[2] + 0.3
                vec = Vector((ax - px_top, ay - py_top, az - pz_top))
                if vec.length > 1.5:
                    rot_q = Vector((0, 0, 1)).rotation_difference(vec.normalized())
                    mid_pt = Vector(((px_top + ax) * 0.5, (py_top + ay) * 0.5, (pz_top + az) * 0.5))
                    bmesh.ops.create_cube(
                        bm_br_steel,
                        size=1.0,
                        matrix=Matrix.Translation(mid_pt) @ rot_q.to_matrix().to_4x4() @ Matrix.Scale(0.08, 4, (1, 0, 0)) @ Matrix.Scale(0.08, 4, (0, 1, 0)) @ Matrix.Scale(vec.length, 4, (0, 0, 1)),
                    )

    for bm_cur, mat_cur, name_c in (
        (bm_curb, mat_curb, "RoadSidewalks"),
        (bm_road, mat_asphalt, "AsphaltCarriageways"),
        (bm_br_conc, m_bridge_conc, "FullSpanBridgePiers"),
        (bm_br_steel, m_bridge_steel, "FullSpanBridgePylons"),
    ):
        if bm_cur.faces:
            bmesh.ops.recalc_face_normals(bm_cur, faces=bm_cur.faces)
            mesh = bpy.data.meshes.new(name_c)
            bm_cur.to_mesh(mesh)
            bm_cur.free()
            obj = bpy.data.objects.new(name_c, mesh)
            obj.data.materials.append(mat_cur)
            coll.objects.link(obj)
        else:
            bm_cur.free()

    # Place Avenue Streetlights + Realistic Warm LED Asphalt Illumination Pools
    ltpl = templates.get("prop_streetlight")
    if ltpl:
        for l_i, (lx, ly, lz, yaw) in enumerate(lamp_spots):
            lobj = bpy.data.objects.new(f"StreetLamp_{l_i}", ltpl.data)
            lobj.location = (lx, ly, lz)
            lobj.rotation_euler = (0.0, 0.0, yaw)
            lobj.scale = (2.4, 2.4, 3.0)
            coll.objects.link(lobj)
            if l_i < 22 and l_i % 2 == 0:
                ld = bpy.data.lights.new(f"LampPool_{l_i}", type="POINT")
                ld.energy = 38.0
                ld.color = (1.0, 0.78, 0.44)
                ld.shadow_soft_size = 0.8
                lo = bpy.data.objects.new(f"LampPool_{l_i}", ld)
                lo.location = (lx, ly, lz + 2.6)
                coll.objects.link(lo)

    # Endless Closed-Loop Traffic Simulation (`traffic_loops`) across avenues + full-span bridges!
    veh_keys = ["vehicle_sedan", "vehicle_suv", "vehicle_bus", "vehicle_ambulance", "vehicle_firetruck", "vehicle_sedan"]
    closed_loops_3d: List[Tuple[List[Tuple[float, float, float]], List[float]]] = []
    for lp in (traffic_loops or []):
        if isinstance(lp, dict):
            coords_l = lp.get("coords") or []
            elevs_l = lp.get("elevs_m") or []
            cross_br = bool(lp.get("crosses_bridge"))
        elif isinstance(lp, list):
            coords_l = lp
            elevs_l = []
            cross_br = True
        else:
            continue
        if len(coords_l) < 4:
            continue
        pts_l: List[Tuple[float, float, float]] = []
        cum_d: List[float] = [0.0]
        for ci, pt_c in enumerate(coords_l):
            lon, lat = float(pt_c[0]), float(pt_c[1])
            rx, ry = to_xy(lon, lat)
            if abs(rx) > hx or abs(ry) > hy:
                continue
            if ci < len(elevs_l):
                em = float(elevs_l[ci])
            elif len(pt_c) >= 3:
                em = float(pt_c[2])
            else:
                em = sample_e(lon, lat)
            z_off = 0.46 if cross_br else 0.40
            pz = to_z(em) + z_off
            if pts_l:
                cum_d.append(cum_d[-1] + math.hypot(rx - pts_l[-1][0], ry - pts_l[-1][1]))
            pts_l.append((rx, ry, pz))
        if len(pts_l) >= 4 and cum_d[-1] > 18.0:
            if math.hypot(pts_l[0][0] - pts_l[-1][0], pts_l[0][1] - pts_l[-1][1]) > 0.5:
                cum_d.append(cum_d[-1] + math.hypot(pts_l[0][0] - pts_l[-1][0], pts_l[0][1] - pts_l[-1][1]))
                pts_l.append(pts_l[0])
            closed_loops_3d.append((pts_l, cum_d))

    def _sample_loop(pts_l: List[Tuple[float, float, float]], cum_d: List[float], frac: float) -> Tuple[Tuple[float, float, float], float]:
        tot = max(1e-3, cum_d[-1])
        dist = (frac % 1.0) * tot
        for si in range(len(cum_d) - 1):
            if cum_d[si] <= dist <= cum_d[si + 1]:
                seg_t = (dist - cum_d[si]) / max(1e-4, cum_d[si + 1] - cum_d[si])
                a, b = pts_l[si], pts_l[si + 1]
                pos = (a[0] + (b[0] - a[0]) * seg_t, a[1] + (b[1] - a[1]) * seg_t, a[2] + (b[2] - a[2]) * seg_t)
                yaw_l = math.atan2(b[1] - a[1], b[0] - a[0])
                return pos, yaw_l
        return pts_l[0], 0.0

    veh_spawned = 0
    if closed_loops_3d:
        kf_steps = 12
        for l_idx, (pts_l, cum_d) in enumerate(closed_loops_3d[:18]):
            for slot in range(3):
                vkey = veh_keys[veh_spawned % len(veh_keys)]
                vtpl = templates.get(vkey)
                if not vtpl:
                    continue
                vobj = bpy.data.objects.new(f"LoopVeh_{veh_spawned}", vtpl.data)
                sc = 2.6 if vkey in ("vehicle_bus", "vehicle_firetruck") else 2.2
                vobj.scale = (sc, sc, sc)
                coll.objects.link(vobj)
                base_phase = (slot / 3.0 + l_idx * 0.17) % 1.0
                for ki in range(kf_steps + 1):
                    fr = 1 + round((ki / kf_steps) * (total_frames - 1))
                    ph = (base_phase + (ki / kf_steps)) % 1.0
                    pos_k, yaw_k = _sample_loop(pts_l, cum_d, ph)
                    vobj.location = pos_k
                    vobj.rotation_euler = (0.0, 0.0, yaw_k)
                    vobj.keyframe_insert("location", frame=fr)
                    vobj.keyframe_insert("rotation_euler", frame=fr)
                if vobj.animation_data and vobj.animation_data.action:
                    for fc in vobj.animation_data.action.fcurves:
                        for kp in fc.keyframe_points:
                            kp.interpolation = "LINEAR"
                veh_spawned += 1
    else:
        for v_i, (p_start, p_end, yaw, is_dry) in enumerate(vehicle_paths):
            vkey = veh_keys[v_i % len(veh_keys)]
            vtpl = templates.get(vkey)
            if not vtpl:
                continue
            vobj = bpy.data.objects.new(f"CityVeh_{v_i}", vtpl.data)
            sc = 2.6 if vkey in ("vehicle_bus", "vehicle_firetruck") else 2.2
            vobj.scale = (sc, sc, sc)
            vobj.rotation_euler = (0.0, 0.0, yaw)
            vobj.location = p_start
            coll.objects.link(vobj)
            vobj.keyframe_insert("location", frame=1)
            vobj.location = p_end if is_dry else p_start
            vobj.keyframe_insert("location", frame=total_frames)

    av_list = avoid_xy or []
    dry_central = [v for v in vehicle_paths if v[3] and abs(v[0][0]) < span_x * 0.25 and abs(v[0][1]) < span_y * 0.25]
    clear_central = [
        v for v in dry_central
        if all(
            math.hypot(v[0][0] - ax, v[0][1] - ay) > 10.5
            and math.hypot((v[0][0] - math.cos(v[2]) * 14.0) - ax, (v[0][1] - math.sin(v[2]) * 14.0) - ay) > 11.5
            for ax, ay in av_list
        )
    ]
    pick_pool = clear_central or dry_central or vehicle_paths
    if pick_pool:
        best_v = pick_pool[0]
        if bridge_spots and clear_central:
            best_v = min(
                clear_central,
                key=lambda v: min(math.hypot(v[0][0] - b[0], v[0][1] - b[1]) for b in bridge_spots),
            )
        vx, vy, vz = best_v[0]
        vyaw = best_v[2]
        for hk_idx, hk in enumerate(("vehicle_ambulance", "vehicle_sedan", "vehicle_suv")):
            htpl = templates.get(hk)
            if htpl:
                hobj = bpy.data.objects.new(f"HeroConvoyVeh_{hk_idx}", htpl.data)
                hobj.scale = (2.3, 2.3, 2.3)
                hobj.rotation_euler = (0.0, 0.0, vyaw)
                off_back = (hk_idx - 1) * 4.8
                hobj.location = (vx - math.cos(vyaw) * off_back, vy - math.sin(vyaw) * off_back, vz)
                coll.objects.link(hobj)
        return (vx, vy, vz, vyaw)
    if bridge_spots:
        bx, by, bz, byaw = bridge_spots[0]
        return (bx, by, bz, byaw)
    return None


def add_cascade_arc_with_pulse(
    p1: Vector,
    p2: Vector,
    mat_arc: bpy.types.Material,
    mat_pkt: bpy.types.Material,
    name: str,
    coll,
    total_frames: int = 72,
    phase: float = 0.0,
    trigger_step: int = 1,
) -> None:
    curve = bpy.data.curves.new(name=name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.095
    curve.bevel_resolution = 4
    sp = curve.splines.new("BEZIER")
    sp.bezier_points.add(2)
    mid = (p1 + p2) * 0.5
    mid.z += min(9.5, (p1 - p2).length * 0.12 + 2.8)
    for i, pt in enumerate((p1, mid, p2)):
        bp = sp.bezier_points[i]
        bp.co = pt
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve)
    obj.data.materials.append(mat_arc)
    coll.objects.link(obj)

    # Wave-synchronized cascade arc reveal across simulation steps; fade out crimson outage arcs at State 8 Recovery
    is_tie = name.startswith("TieFeeder_")
    start_fr = (
        max(4, round(total_frames * 0.68))
        if is_tie
        else max(3, min(total_frames - 12, int(((max(1, trigger_step) - 1) / 5.0) * total_frames * 0.56) + round(total_frames * 0.18)))
    )
    end_fr = min(total_frames - 4, start_fr + max(5, int(total_frames * 0.14)))
    rec_hide_fr = max(start_fr + 4, round(total_frames * 0.90))

    obj.hide_render = True
    obj.keyframe_insert("hide_render", frame=1)
    if start_fr > 2:
        obj.keyframe_insert("hide_render", frame=start_fr - 1)
    obj.hide_render = False
    obj.keyframe_insert("hide_render", frame=start_fr)
    if not is_tie:
        obj.hide_render = True
        obj.keyframe_insert("hide_render", frame=rec_hide_fr)
    if obj.animation_data and obj.animation_data.action:
        for fc in obj.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"

    curve.bevel_factor_end = 0.0
    curve.keyframe_insert("bevel_factor_end", frame=max(1, start_fr))
    curve.bevel_factor_end = 1.0
    curve.keyframe_insert("bevel_factor_end", frame=end_fr)
    curve.keyframe_insert("bevel_factor_end", frame=total_frames)
    if curve.animation_data and curve.animation_data.action:
        for fc in curve.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"

    # Animated Fault Packet Traveling Along Quadratic Bezier Arc Over Animation
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.42, segments=12, ring_count=8, location=p1)
    pkt = bpy.context.active_object
    pkt.name = f"Pulse_{name}"
    pkt.data.materials.append(mat_pkt)
    pkt.hide_render = True
    pkt.keyframe_insert("hide_render", frame=1)
    pkt.hide_render = False
    pkt.keyframe_insert("hide_render", frame=start_fr)
    if not is_tie:
        pkt.hide_render = True
        pkt.keyframe_insert("hide_render", frame=rec_hide_fr)
    if pkt.animation_data and pkt.animation_data.action:
        for fc in pkt.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"
    for f_step in range(0, 7):
        fr = 1 + int((f_step / 6.0) * (total_frames - 1))
        u = ((f_step / 6.0) + phase) % 1.0
        pt = (1 - u) ** 2 * p1 + 2 * (1 - u) * u * mid + (u ** 2) * p2
        pkt.location = pt
        pkt.keyframe_insert("location", frame=fr)


def add_billboard_label(text: str, loc: Vector, mat: bpy.types.Material, cam_obj: bpy.types.Object, coll, scale: float = 1.55) -> None:
    txt_curve = bpy.data.curves.new(type="FONT", name=f"Lbl_{text[:14]}")
    txt_curve.body = text
    txt_curve.extrude = 0.05
    txt_curve.align_x = "CENTER"
    obj = bpy.data.objects.new(txt_curve.name, txt_curve)
    obj.location = loc
    obj.scale = (scale, scale, scale)
    obj.data.materials.append(mat)
    trk = obj.constraints.new(type="TRACK_TO")
    trk.target = cam_obj
    trk.track_axis = "TRACK_Z"
    trk.up_axis = "UP_Y"
    coll.objects.link(obj)


def build_spatial_flood_surface(
    *,
    spatial_flood: Dict[str, Any] | None,
    elev_grid: List[List[float]],
    min_lon: float,
    max_lon: float,
    min_lat: float,
    max_lat: float,
    to_z,
    min_e: float,
    z_crest: float,
    mat_water: bpy.types.Material,
    coll,
    total_frames: int = 60,
    span_x: float = WORLD_SPAN,
    span_y: float = WORLD_SPAN,
) -> bpy.types.Object:
    """
    Builds a simulation-driven spatial flood surface from `spatial_flood.water_surface_m` & `depth_m`.
    Upland ridges remain 100% dry below ground; water accumulates strictly along low basins, rivers & drainage
    depressions and animates cleanly across States 1..8 (Normal -> Storm -> Hit -> Cascade -> Peak -> Shielded -> Recovery).
    """
    bm_w = bmesh.new()
    segs = 160
    w_span_x = span_x - 0.8
    w_span_y = span_y - 0.8

    has_sf = bool(spatial_flood and spatial_flood.get("water_surface_m") and spatial_flood.get("depth_m"))
    sf_ws = spatial_flood.get("water_surface_m", []) if has_sf else []
    sf_dp = spatial_flood.get("depth_m", []) if has_sf else []
    sf_n = len(sf_ws) if sf_ws else 0
    e_rows = len(elev_grid)
    e_cols = len(elev_grid[0]) if e_rows else 1

    def _bilerp(grid, gx: float, gy: float, default: float) -> float:
        rn = len(grid)
        cn = len(grid[0]) if rn else 0
        if rn < 2 or cn < 2:
            return default
        r0 = min(rn - 1, max(0, int(math.floor(gy))))
        c0 = min(cn - 1, max(0, int(math.floor(gx))))
        r1 = min(rn - 1, r0 + 1)
        c1 = min(cn - 1, c0 + 1)
        dr = gy - r0
        dc = gx - c0
        v00, v01 = float(grid[r0][c0]), float(grid[r0][c1])
        v10, v11 = float(grid[r1][c0]), float(grid[r1][c1])
        return v00 * (1 - dr) * (1 - dc) + v01 * (1 - dr) * dc + v10 * dr * (1 - dc) + v11 * dr * dc

    crest_anchor = z_crest
    verts = []
    peak_coords: List[Tuple[float, float, float]] = []
    for r in range(segs + 1):
        row = []
        v_frac = r / segs  # 0=south (-span_y/2), 1=north (+span_y/2)
        y = (v_frac - 0.5) * w_span_y
        e_gy = (1.0 - v_frac) * max(1, e_rows - 1)
        sf_gy = (1.0 - v_frac) * max(1, sf_n - 1)
        for c in range(segs + 1):
            u_frac = c / segs
            x = (u_frac - 0.5) * w_span_x
            e_gx = u_frac * max(1, e_cols - 1)
            sf_gx = u_frac * max(1, sf_n - 1)
            ground_z = to_z(_bilerp(elev_grid, e_gx, e_gy, min_e))
            dry_z = ground_z - 3.6
            edge_dist = min(u_frac, 1.0 - u_frac, v_frac, 1.0 - v_frac)
            if has_sf:
                dp_here = _bilerp(sf_dp, sf_gx, sf_gy, 0.0)
                ws_here = _bilerp(sf_ws, sf_gx, sf_gy, min_e - 1.0)
                if dp_here > 0.06:
                    peak_z = to_z(ws_here)
                else:
                    peak_z = dry_z
            else:
                peak_z = crest_anchor - 0.2
            if edge_dist < 0.04:
                edge_drop = ((1.0 - edge_dist / 0.04) ** 2) * 3.8
                dry_z -= edge_drop
                peak_z -= edge_drop
            row.append(bm_w.verts.new((x, y, dry_z)))
            peak_coords.append((x, y, peak_z))
        verts.append(row)

    for r in range(segs):
        for c in range(segs):
            bm_w.faces.new([verts[r][c], verts[r][c + 1], verts[r + 1][c + 1], verts[r + 1][c]])

    perim_top = (
        [verts[0][c] for c in range(segs)]
        + [verts[r][segs] for r in range(segs)]
        + [verts[segs][c] for c in range(segs, 0, -1)]
        + [verts[r][0] for r in range(segs, 0, -1)]
    )
    perim_bot = [bm_w.verts.new((v.co.x, v.co.y, -26.0)) for v in perim_top]
    n_p = len(perim_top)
    for k in range(n_p):
        nk = (k + 1) % n_p
        bm_w.faces.new([perim_top[k], perim_bot[k], perim_bot[nk], perim_top[nk]])
    bm_w.faces.new(list(reversed(perim_bot)))
    bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)

    w_mesh = bpy.data.meshes.new("AnimatedFloodWaterMesh")
    bm_w.to_mesh(w_mesh)
    bm_w.free()
    for p in w_mesh.polygons:
        p.use_smooth = True

    water_obj = bpy.data.objects.new("AnimatedFloodWater", w_mesh)
    water_obj.data.materials.append(mat_water)
    vg = water_obj.vertex_groups.new(name="TopSurfaceWaves")
    top_n = len(peak_coords)
    if top_n:
        vg.add(list(range(top_n)), 1.0, "REPLACE")
    coll.objects.link(water_obj)

    # Shape-key spatial inundation progression so water rises ONLY in true flooded basins while dry ridges stay buried!
    water_obj.shape_key_add(name="Basis", from_mix=False)
    sk_peak = water_obj.shape_key_add(name="FloodPeak", from_mix=False)
    for vi, (px, py, pz) in enumerate(peak_coords):
        sk_peak.data[vi].co = (px, py, pz)
    for bi in range(top_n, len(w_mesh.vertices)):
        sk_peak.data[bi].co = w_mesh.vertices[bi].co.copy()

    # Keep water_obj hidden on State 1 Dry Normal (frame 1), visible across States 2..8
    water_obj.hide_render = True
    water_obj.keyframe_insert("hide_render", frame=1)
    water_obj.hide_render = False
    water_obj.keyframe_insert("hide_render", frame=2)
    if water_obj.animation_data and water_obj.animation_data.action:
        for fc in water_obj.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"

    drv_a = bpy.data.objects.new("WaveFlowDriverA", None)
    coll.objects.link(drv_a)
    drv_a.location = (0.0, 0.0, 0.0)
    drv_a.keyframe_insert("location", frame=1)
    drv_a.location = (18.0, -14.0, 0.0)
    drv_a.keyframe_insert("location", frame=total_frames)

    drv_b = bpy.data.objects.new("WaveFlowDriverB", None)
    coll.objects.link(drv_b)
    drv_b.location = (0.0, 0.0, 0.0)
    drv_b.keyframe_insert("location", frame=1)
    drv_b.location = (-12.0, -20.0, 0.0)
    drv_b.keyframe_insert("location", frame=total_frames)

    for drv in (drv_a, drv_b):
        if drv.animation_data and drv.animation_data.action:
            for fc in drv.animation_data.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"

    tex_a = bpy.data.textures.new("FlowWaveCloudsA", type="CLOUDS")
    tex_a.noise_scale = 8.5
    tex_a.noise_depth = 3
    mod_a = water_obj.modifiers.new("WaveSwellA", type="DISPLACE")
    mod_a.texture = tex_a
    mod_a.texture_coords = "OBJECT"
    mod_a.texture_coords_object = drv_a
    mod_a.vertex_group = "TopSurfaceWaves"
    mod_a.mid_level = 0.0
    mod_a.strength = 0.045

    tex_b = bpy.data.textures.new("FlowWaveRippleB", type="CLOUDS")
    tex_b.noise_scale = 3.6
    tex_b.noise_depth = 2
    mod_b = water_obj.modifiers.new("WaveRippleB", type="DISPLACE")
    mod_b.texture = tex_b
    mod_b.texture_coords = "OBJECT"
    mod_b.texture_coords_object = drv_b
    mod_b.vertex_group = "TopSurfaceWaves"
    mod_b.mid_level = 0.0
    mod_b.strength = 0.015

    # Synchronized 8-State Flood Shape-Key Curve across Frames 1..total_frames (100% linear — zero overshoot!)
    water_obj.location = (0.0, 0.0, 0.0)
    key_stages = [
        (1, 0.0),
        (max(2, round(total_frames * 0.14)), 0.16),
        (max(3, round(total_frames * 0.29)), 0.52),
        (max(4, round(total_frames * 0.44)), 0.84),
        (max(5, round(total_frames * 0.60)), 1.00),
        (max(6, round(total_frames * 0.73)), 0.85),
        (max(7, round(total_frames * 0.86)), 0.72),
        (total_frames, 0.20),
    ]
    for fr_k, sval in key_stages:
        sk_peak.value = sval
        sk_peak.keyframe_insert("value", frame=fr_k)
    if water_obj.data.shape_keys and water_obj.data.shape_keys.animation_data and water_obj.data.shape_keys.animation_data.action:
        for fc in water_obj.data.shape_keys.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
    return water_obj


def main():
    t0 = time.time()
    args = parse_args()
    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    out_dir = Path(manifest["output_dir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    models_dir = Path(manifest["models_dir"])
    render_animation = bool(manifest.get("render_animation", False))
    total_frames = int(manifest.get("animation_frames", 72))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.fps = 24
    scene.frame_set(total_frames)

    res_x, res_y = int(manifest.get("resolution", [1280, 720])[0]), int(manifest.get("resolution", [1280, 720])[1])
    backend_info = configure_cycles_rtx(scene, int(manifest.get("samples", 24)), res_x, res_y)
    setup_compositor_bloom(scene)

    # Photorealistic 360° 2K EXR Sky HDRI World + Calibrated Cloud Sunlight & Cool Fill
    world = bpy.data.worlds.new("CascadeCinemaWorld")
    scene.world = world
    world.use_nodes = True
    wnodes = world.node_tree.nodes
    wlinks = world.node_tree.links
    wnodes.clear()
    out_w = wnodes.new("ShaderNodeOutputWorld")
    bg_w = wnodes.new("ShaderNodeBackground")
    bg_w.inputs["Strength"].default_value = 0.95
    if HDRI_EXR_PATH.exists():
        tc_w = wnodes.new("ShaderNodeTexCoord")
        mp_w = wnodes.new("ShaderNodeMapping")
        mp_w.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(146.0))
        wlinks.new(tc_w.outputs["Generated"], mp_w.inputs["Vector"])
        env_n = wnodes.new("ShaderNodeTexEnvironment")
        env_n.image = _load_tex(HDRI_EXR_PATH, "Linear Rec.709") or bpy.data.images.load(str(HDRI_EXR_PATH))
        wlinks.new(mp_w.outputs["Vector"], env_n.inputs["Vector"])
        wlinks.new(env_n.outputs["Color"], bg_w.inputs["Color"])
    else:
        sky_n = wnodes.new("ShaderNodeTexSky")
        sky_n.sky_type = "NISHITA"
        sky_n.sun_elevation = math.radians(10.5)
        sky_n.sun_rotation = math.radians(-58.0)
        wlinks.new(sky_n.outputs["Color"], bg_w.inputs["Color"])
    wlinks.new(bg_w.outputs["Background"], out_w.inputs["Surface"])

    # Visible Photographic Solar Disc & Smooth Zero-Edge Optical Corona Halo in Upper Sky!
    sun_sky_pos = (-220.0, 960.0, 128.0)
    m_sun_core = make_simple_mat("VisibleSolarDisc", (1.0, 0.95, 0.80, 1.0), roughness=0.0, emission=(1.0, 0.92, 0.68), emission_strength=18.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=8.5, location=sun_sky_pos, segments=48, ring_count=24)
    sun_disc = bpy.context.active_object
    sun_disc.name = "VisibleSolarDisc"
    for p in sun_disc.data.polygons:
        p.use_smooth = True
    sun_disc.data.materials.append(m_sun_core)
    for attr_off in ("visible_shadow", "visible_diffuse", "visible_glossy"):
        if hasattr(sun_disc, attr_off):
            setattr(sun_disc, attr_off, False)

    m_sun_halo = bpy.data.materials.new("VisibleSolarHalo")
    m_sun_halo.use_nodes = True
    if hasattr(m_sun_halo, "surface_render_method"):
        m_sun_halo.surface_render_method = "BLENDED"
    hn = m_sun_halo.node_tree.nodes
    hl = m_sun_halo.node_tree.links
    hn.clear()
    h_out = hn.new("ShaderNodeOutputMaterial")
    h_mix = hn.new("ShaderNodeMixShader")
    h_trans = hn.new("ShaderNodeBsdfTransparent")
    h_em = hn.new("ShaderNodeEmission")
    h_em.inputs["Color"].default_value = (1.0, 0.78, 0.42, 1.0)
    h_em.inputs["Strength"].default_value = 4.6
    h_geom = hn.new("ShaderNodeNewGeometry")
    h_dot = hn.new("ShaderNodeVectorMath")
    h_dot.operation = "DOT_PRODUCT"
    hl.new(h_geom.outputs["Incoming"], h_dot.inputs[0])
    hl.new(h_geom.outputs["Normal"], h_dot.inputs[1])
    h_abs = hn.new("ShaderNodeMath")
    h_abs.operation = "ABSOLUTE"
    hl.new(h_dot.outputs["Value"], h_abs.inputs[0])
    h_rng = hn.new("ShaderNodeMapRange")
    h_rng.inputs["From Min"].default_value = 0.25
    h_rng.inputs["From Max"].default_value = 1.0
    h_rng.clamp = True
    hl.new(h_abs.outputs["Value"], h_rng.inputs["Value"])
    h_pow = hn.new("ShaderNodeMath")
    h_pow.operation = "POWER"
    h_pow.inputs[1].default_value = 4.2
    hl.new(h_rng.outputs["Result"], h_pow.inputs[0])
    hl.new(h_pow.outputs["Value"], h_mix.inputs["Fac"])
    hl.new(h_trans.outputs["BSDF"], h_mix.inputs[1])
    hl.new(h_em.outputs["Emission"], h_mix.inputs[2])
    hl.new(h_mix.outputs["Shader"], h_out.inputs["Surface"])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=68.0, location=sun_sky_pos, segments=64, ring_count=32)
    sun_halo = bpy.context.active_object
    sun_halo.name = "VisibleSolarCorona"
    for p in sun_halo.data.polygons:
        p.use_smooth = True
    sun_halo.data.materials.append(m_sun_halo)
    for attr_off in ("visible_shadow", "visible_diffuse", "visible_glossy"):
        if hasattr(sun_halo, attr_off):
            setattr(sun_halo, attr_off, False)

    sun_data = bpy.data.lights.new("GoldenHourSun", type="SUN")
    sun_data.energy = 3.1
    sun_data.color = (1.0, 0.88, 0.68)
    sun_data.angle = math.radians(1.5)
    sun_obj = bpy.data.objects.new("GoldenHourSun", sun_data)
    sun_obj.location = sun_sky_pos
    sun_cns = sun_obj.constraints.new(type="TRACK_TO")
    sun_center_emp = bpy.data.objects.new("SunAimCenter", None)
    sun_center_emp.location = (0.0, 0.0, 4.0)
    bpy.context.collection.objects.link(sun_center_emp)
    sun_cns.target = sun_center_emp
    sun_cns.track_axis = "TRACK_NEGATIVE_Z"
    sun_cns.up_axis = "UP_Y"
    bpy.context.collection.objects.link(sun_obj)

    fill_data = bpy.data.lights.new("TwilightSkyFill", type="SUN")
    fill_data.energy = 0.78
    fill_data.color = (0.72, 0.86, 1.0)
    fill_obj = bpy.data.objects.new("TwilightSkyFill", fill_data)
    fill_obj.rotation_euler = Euler((math.radians(48), math.radians(-18), math.radians(-15)), "XYZ")
    bpy.context.collection.objects.link(fill_obj)

    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 36.0
    cam_data.clip_end = 4500.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target_emp = bpy.data.objects.new("CamTarget", None)
    target_emp.location = (0, 0, 5.5)
    bpy.context.collection.objects.link(target_emp)
    cns = cam_obj.constraints.new(type="TRACK_TO")
    cns.target = target_emp
    cns.track_axis = "TRACK_NEGATIVE_Z"
    cns.up_axis = "UP_Y"

    twin = manifest["twin"]
    sim = manifest.get("simulation") or {}
    opt = manifest.get("optimization") or {}
    opt_selected = {a.get("target_node_id"): a for a in opt.get("selected_interventions", [])}
    node_states = sim.get("node_states") or {}
    bbox = twin["bbox"]
    min_lon, min_lat, max_lon, max_lat = bbox
    d_lon = max(1e-5, max_lon - min_lon)
    d_lat = max(1e-5, max_lat - min_lat)
    mid_lat_rad = math.radians((min_lat + max_lat) * 0.5)
    km_lon = d_lon * 111.32 * max(0.25, math.cos(mid_lat_rad))
    km_lat = d_lat * 110.57
    km_max = max(0.1, km_lon, km_lat)
    span_x = WORLD_SPAN * (km_lon / km_max)
    span_y = WORLD_SPAN * (km_lat / km_max)
    half_x = span_x * 0.488
    half_y = span_y * 0.488

    elev_grid = twin["scene_3d"]["terrain_elevation_m"]
    lc_grid = twin["scene_3d"].get("landcover_grid") or []
    flat_e = [v for r in elev_grid for v in r]
    min_e = min(flat_e) if flat_e else 15.0
    max_e = max(flat_e) if flat_e else 55.0
    e_range = max(8.0, max_e - min_e)
    rows = len(elev_grid)
    cols = len(elev_grid[0])

    def to_xy(lon: float, lat: float) -> Tuple[float, float]:
        nx = ((lon - min_lon) / d_lon - 0.5) * span_x
        ny = ((lat - min_lat) / d_lat - 0.5) * span_y
        return nx, ny

    def inv_lon(px: float) -> float:
        return min_lon + ((px / span_x) + 0.5) * d_lon

    def inv_lat(py: float) -> float:
        return min_lat + ((py / span_y) + 0.5) * d_lat

    def sample_e(lon: float, lat: float) -> float:
        fx = min(1.0, max(0.0, (lon - min_lon) / d_lon)) * max(1, cols - 1)
        fy = min(1.0, max(0.0, (max_lat - lat) / d_lat)) * max(1, rows - 1)
        r0 = min(rows - 1, max(0, int(math.floor(fy))))
        c0 = min(cols - 1, max(0, int(math.floor(fx))))
        r1 = min(rows - 1, r0 + 1)
        c1 = min(cols - 1, c0 + 1)
        dr = fy - r0
        dc = fx - c0
        e00 = float(elev_grid[r0][c0])
        e01 = float(elev_grid[r0][c1])
        e10 = float(elev_grid[r1][c0])
        e11 = float(elev_grid[r1][c1])
        return e00 * (1 - dr) * (1 - dc) + e01 * (1 - dr) * dc + e10 * dr * (1 - dc) + e11 * dr * dc

    def to_z(elev_m: float) -> float:
        return ((elev_m - min_e) / e_range) * 20.0

    # 1. Silky-Smooth Copernicus DEM Terrain with ESA WorldCover Biome Coloring
    bm_t = bmesh.new()
    verts_grid = []
    for r in range(rows):
        row_v = []
        lat_frac = 1.0 - (r / max(1, rows - 1))
        y = (lat_frac - 0.5) * span_y
        for c in range(cols):
            lon_frac = c / max(1, cols - 1)
            x = (lon_frac - 0.5) * span_x
            z = to_z(elev_grid[r][c])
            row_v.append(bm_t.verts.new((x, y, z)))
        verts_grid.append(row_v)
    for r in range(rows - 1):
        for c in range(cols - 1):
            bm_t.faces.new([verts_grid[r][c], verts_grid[r][c + 1], verts_grid[r + 1][c + 1], verts_grid[r + 1][c]])
    bmesh.ops.recalc_face_normals(bm_t, faces=bm_t.faces)
    t_mesh = bpy.data.meshes.new("CopernicusTerrain")
    bm_t.to_mesh(t_mesh)
    bm_t.free()

    c_attr = t_mesh.color_attributes.new(name="BiomeColor", type="BYTE_COLOR", domain="CORNER")
    for poly in t_mesh.polygons:
        for li in poly.loop_indices:
            vi = t_mesh.loops[li].vertex_index
            co = t_mesh.vertices[vi].co
            c_idx = min(cols - 1, max(0, round(((co.x / span_x) + 0.5) * (cols - 1))))
            r_idx = min(rows - 1, max(0, round((0.5 - (co.y / span_y)) * (rows - 1))))
            elev = elev_grid[r_idx][c_idx]
            lc = lc_grid[r_idx][c_idx] if r_idx < len(lc_grid) and c_idx < len(lc_grid[r_idx]) else 10
            h_norm = min(1.0, max(0.0, (elev - min_e) / e_range))
            park_belt = (math.sin(co.x * 0.055) + math.cos(co.y * 0.065)) > 0.35
            urban_core = ((abs(co.x) < span_x * 0.38 and abs(co.y) < span_y * 0.38 and h_norm < 0.72 and not park_belt) or (48 <= lc <= 52 and lc_grid))
            if 78 <= lc <= 82:
                c_attr.data[li].color = (0.25, 0.25, 1.0, 1.0)
            elif urban_core:
                c_attr.data[li].color = (1.0, 0.0, 0.0, 1.0)
            else:
                c_attr.data[li].color = (0.0, 1.0, 0.0, 1.0)

    flood_m = float(manifest.get("flood_water_level_m", 0.0))
    z_flood_shader = to_z(flood_m) if flood_m > min_e else -50.0

    t_obj = bpy.data.objects.new("CopernicusTerrain", t_mesh)
    bpy.context.collection.objects.link(t_obj)
    for p in t_mesh.polygons:
        p.use_smooth = True
    sub_t = t_obj.modifiers.new("SmoothTerrain", type="SUBSURF")
    sub_t.levels = 2
    sub_t.render_levels = 2
    if hasattr(t_obj, "cycles") and hasattr(t_obj.cycles, "shadow_terminator_offset"):
        t_obj.cycles.shadow_terminator_offset = 0.15
    t_obj.data.materials.append(make_terrain_shader(z_flood=z_flood_shader))

    # Seamless Real Copernicus GLO-30 + ESA WorldCover Surrounding Context Terrain (zero boxed edge!)
    t_ctx = twin["scene_3d"].get("terrain_context")
    m_surround = make_terrain_shader(z_flood=z_flood_shader)
    bm_sur = bmesh.new()
    hx_full = span_x * 0.5
    hy_full = span_y * 0.5

    if t_ctx and t_ctx.get("terrain_elevation_m") and t_ctx.get("bbox"):
        c_bbox = t_ctx["bbox"]
        c_elev = t_ctx["terrain_elevation_m"]
        c_lc = t_ctx.get("landcover_grid") or []
        c_rows = len(c_elev)
        c_cols = len(c_elev[0]) if c_rows else 1
        c_min_lon, c_min_lat, c_max_lon, c_max_lat = [float(v) for v in c_bbox]
        s_grid = c_rows - 1
        s_verts = []
        for sr in range(c_rows):
            s_row = []
            lat_c = c_max_lat - (sr / max(1, s_grid)) * (c_max_lat - c_min_lat)
            for sc_i in range(c_cols):
                lon_c = c_min_lon + (sc_i / max(1, c_cols - 1)) * (c_max_lon - c_min_lon)
                sx, sy = to_xy(lon_c, lat_c)
                if abs(sx) < hx_full * 0.94 and abs(sy) < hy_full * 0.94:
                    sz = to_z(c_elev[sr][sc_i]) - 2.4
                else:
                    # Clamp boundary vertices seamlessly toward exact inner border elevation so there is ZERO cliff tear
                    cx_c = max(-hx_full, min(hx_full, sx))
                    cy_c = max(-hy_full, min(hy_full, sy))
                    r_b = min(rows - 1, max(0, round((0.5 - (cy_c / max(1.0, span_y))) * (rows - 1))))
                    c_b = min(cols - 1, max(0, round(((cx_c / max(1.0, span_x)) + 0.5) * (cols - 1))))
                    in_z = to_z(elev_grid[r_b][c_b])
                    dist_out = math.hypot(max(0.0, abs(sx) - hx_full), max(0.0, abs(sy) - hy_full))
                    w_blend = min(1.0, dist_out / 38.0)
                    sz = in_z * (1.0 - w_blend) + to_z(c_elev[sr][sc_i]) * w_blend - (0.04 * (1.0 - w_blend))
                s_row.append(bm_sur.verts.new((sx, sy, sz)))
            s_verts.append(s_row)
    else:
        s_grid = 72
        s_span = max(span_x, span_y) * 3.2
        s_verts = []
        for sr in range(s_grid + 1):
            s_row = []
            sy = ((sr / s_grid) - 0.5) * s_span
            for sc_i in range(s_grid + 1):
                sx = ((sc_i / s_grid) - 0.5) * s_span
                cx_c = max(-hx_full, min(hx_full, sx))
                cy_c = max(-hy_full, min(hy_full, sy))
                r_idx_b = min(rows - 1, max(0, round((0.5 - (cy_c / max(1.0, span_y))) * (rows - 1))))
                c_idx_b = min(cols - 1, max(0, round(((cx_c / max(1.0, span_x)) + 0.5) * (cols - 1))))
                edge_z = to_z(elev_grid[r_idx_b][c_idx_b])
                dist_out = math.hypot(max(0.0, abs(sx) - hx_full), max(0.0, abs(sy) - hy_full))
                if dist_out < 0.5:
                    sz = edge_z - 2.2
                else:
                    blend = min(1.0, dist_out / 260.0)
                    sz = edge_z + blend * (3.5 * math.sin(sx * 0.0085 + 0.6) * math.cos(sy * 0.008)) - 0.05
                s_row.append(bm_sur.verts.new((sx, sy, sz)))
            s_verts.append(s_row)
        c_lc = []

    for sr in range(len(s_verts) - 1):
        for sc_i in range(len(s_verts[0]) - 1):
            bm_sur.faces.new([s_verts[sr][sc_i], s_verts[sr][sc_i + 1], s_verts[sr + 1][sc_i + 1], s_verts[sr + 1][sc_i]])
    bmesh.ops.recalc_face_normals(bm_sur, faces=bm_sur.faces)
    m_sur_mesh = bpy.data.meshes.new("ContinuousCopernicusHorizon")
    bm_sur.to_mesh(m_sur_mesh)
    bm_sur.free()
    c_sur_attr = m_sur_mesh.color_attributes.new(name="BiomeColor", type="BYTE_COLOR", domain="CORNER")
    for poly in m_sur_mesh.polygons:
        for li in poly.loop_indices:
            c_sur_attr.data[li].color = (0.0, 1.0, 0.0, 1.0)
    for p in m_sur_mesh.polygons:
        p.use_smooth = True
    sur_o = bpy.data.objects.new("ContinuousCopernicusHorizon", m_sur_mesh)
    sur_o.data.materials.append(m_surround)
    bpy.context.collection.objects.link(sur_o)

    city_coll = bpy.data.collections.new("CityGeometry")
    bpy.context.scene.collection.children.link(city_coll)

    # 2. Load Sculpted Architectural, Vehicle, Bridge & Prop GLB Library
    template_keys = (
        "building_residential",
        "building_commercial",
        "building_civic",
        "infra_hospital",
        "infra_substation",
        "infra_power_plant",
        "infra_water_treatment",
        "infra_water_pump",
        "infra_drainage",
        "infra_telecom",
        "infra_fire_station",
        "infra_fuel_depot",
        "foliage_tree",
        "infra_bridge",
        "prop_streetlight",
        "vehicle_sedan",
        "vehicle_suv",
        "vehicle_ambulance",
        "vehicle_firetruck",
        "vehicle_bus",
    )
    templates: Dict[str, bpy.types.Object | None] = {k: load_glb_template(models_dir / f"{k}.glb") for k in template_keys}
    upgrade_architectural_materials()

    # 3. Animated Flowing River Channels + Wet Rain-Slick Lane-Marked Roads + Curbs + Streetlights + Bridges + Traffic
    m_asphalt = make_wet_asphalt_shader(z_flood=z_flood_shader)
    m_curb = bpy.data.materials.new("SidewalkCurbConcrete")
    m_curb.use_nodes = True
    cn = m_curb.node_tree.nodes
    cl = m_curb.node_tree.links
    cb = cn.get("Principled BSDF")
    img_cd = _load_tex(TEX_PBR_DIR / "concrete_floor_02" / "diffuse.jpg", "sRGB")
    img_cn = _load_tex(TEX_PBR_DIR / "concrete_floor_02" / "nor_gl.png", "Non-Color")
    if cb:
        if img_cd:
            ctc = cn.new("ShaderNodeTexCoord")
            ctxd = cn.new("ShaderNodeTexImage")
            ctxd.image = img_cd
            cl.new(ctc.outputs["UV"], ctxd.inputs["Vector"])
            cl.new(_mix_rgba(cn, cl, 0.48, ctxd.outputs["Color"], (0.35, 0.36, 0.38, 1.0), "MIX"), cb.inputs["Base Color"])
        if img_cn:
            ctxn = cn.new("ShaderNodeTexImage")
            ctxn.image = img_cn
            cnm = cn.new("ShaderNodeNormalMap")
            cnm.inputs["Strength"].default_value = 0.75
            cl.new(cn.get("Texture Coordinate").outputs["UV"], ctxn.inputs["Vector"])
            cl.new(ctxn.outputs["Color"], cnm.inputs["Color"])
            cl.new(cnm.outputs["Normal"], cb.inputs["Normal"])
        cb.inputs["Roughness"].default_value = 0.72

    # Clamp nodes cleanly inside expanse before road hero framing check
    node_xy_list: List[Tuple[float, float]] = []
    for n in twin["nodes"]:
        px, py = to_xy(n["lon"], n["lat"])
        px = max(-half_x + 4.0, min(half_x - 4.0, px))
        py = max(-half_y + 4.0, min(half_y - 4.0, py))
        node_xy_list.append((px, py))

    hero_street_focus = add_connected_road_ribbons_with_curbs(
        twin["scene_3d"].get("roads", []),
        to_xy,
        sample_e,
        to_z,
        m_asphalt,
        m_curb,
        city_coll,
        templates,
        water_level_m=flood_m,
        total_frames=total_frames,
        avoid_xy=node_xy_list,
        span_x=span_x,
        span_y=span_y,
        bridges_data=twin["scene_3d"].get("bridges", []),
        traffic_loops=twin["scene_3d"].get("traffic_loops", []),
    )

    m_water_flow = make_animated_flowing_water_shader(total_frames=total_frames, volumetric=True)
    m_river_surf = make_animated_flowing_water_shader(total_frames=total_frames, volumetric=False)
    # Triangulated waterbodies (lakes/riverbanks) + Chaikin-smoothed mitered rivers inside carved riverbeds (ZERO cut-glass shards!)
    bm_riv = bmesh.new()
    for ww in twin["scene_3d"].get("waterways", [])[:450]:
        coords = ww.get("coords", [])
        if ww.get("kind") == "waterbody" and len(coords) >= 3:
            wb_verts = []
            sum_z = 0.0
            for lon, lat in coords:
                rx, ry = to_xy(lon, lat)
                rx = max(-half_x, min(half_x, rx))
                ry = max(-half_y, min(half_y, ry))
                sum_z += to_z(sample_e(lon, lat))
                wb_verts.append((rx, ry))
            mean_z = (sum_z / len(wb_verts)) + 0.12
            # Deduplicate closing point
            if len(wb_verts) > 3 and math.hypot(wb_verts[0][0] - wb_verts[-1][0], wb_verts[0][1] - wb_verts[-1][1]) < 0.05:
                wb_verts.pop()
            if len(wb_verts) >= 3:
                try:
                    vs_f = [bm_riv.verts.new((vx, vy, mean_z)) for vx, vy in wb_verts]
                    bm_riv.faces.new(vs_f)
                except ValueError:
                    pass
            continue

        if len(coords) < 2:
            continue
        raw_r = []
        for lon, lat in coords:
            rx, ry = to_xy(lon, lat)
            if abs(rx) > half_x or abs(ry) > half_y:
                raw_r.append(None)
            else:
                raw_r.append((lon, lat, rx, ry))
        # Resample + smooth centerline heights cleanly (running window) so channel stays continuous & smooth
        pts_raw = []
        for idx_r, item_r in enumerate(raw_r):
            if item_r is None:
                pts_raw.append(None)
                continue
            lon, lat, rx, ry = item_r
            pts_raw.append((rx, ry, to_z(sample_e(lon, lat)) + 0.18))
            if idx_r + 1 < len(raw_r) and raw_r[idx_r + 1] is not None:
                nl, nla, nrx, nry = raw_r[idx_r + 1]
                cd = math.hypot(nrx - rx, nry - ry)
                ns = min(12, max(1, int(cd / 2.6)))
                for sk in range(1, ns):
                    ts = sk / ns
                    pts_raw.append((rx + (nrx - rx) * ts, ry + (nry - ry) * ts, to_z(sample_e(lon + (nl - lon) * ts, lat + (nla - lat) * ts)) + 0.18))

        # Apply local Z smoothing along continuous span so hillsides never slice jagged triangles into river!
        pts_r = list(pts_raw)
        for k_i in range(len(pts_raw)):
            if pts_raw[k_i] is None:
                continue
            zs = [pts_raw[j][2] for j in range(max(0, k_i - 2), min(len(pts_raw), k_i + 3)) if pts_raw[j] is not None]
            if zs:
                pts_r[k_i] = (pts_raw[k_i][0], pts_raw[k_i][1], sum(zs) / len(zs))

        prev_l = prev_r = None
        for i, p in enumerate(pts_r):
            if p is None:
                prev_l = prev_r = None
                continue
            p_prev = pts_r[i - 1] if (i > 0 and pts_r[i - 1] is not None) else None
            p_next = pts_r[i + 1] if (i + 1 < len(pts_r) and pts_r[i + 1] is not None) else None
            tx = (p_next[0] - p[0] if p_next else 0.0) + (p[0] - p_prev[0] if p_prev else 0.0)
            ty = (p_next[1] - p[1] if p_next else 0.0) + (p[1] - p_prev[1] if p_prev else 0.0)
            tlen = math.hypot(tx, ty)
            if tlen < 1e-4:
                prev_l = prev_r = None
                continue
            ux, uy = (-ty / tlen), (tx / tlen)
            half_rw = 2.45 if ww.get("kind") == "river" else 1.45
            nx, ny = ux * half_rw, uy * half_rw
            cur_l = bm_riv.verts.new((p[0] - nx, p[1] - ny, p[2]))
            cur_r = bm_riv.verts.new((p[0] + nx, p[1] + ny, p[2]))
            if prev_l and prev_r:
                try:
                    bm_riv.faces.new([prev_l, prev_r, cur_r, cur_l])
                except ValueError:
                    pass
            prev_l, prev_r = cur_l, cur_r
    if bm_riv.faces:
        bmesh.ops.triangulate(bm_riv, faces=bm_riv.faces)
        bmesh.ops.recalc_face_normals(bm_riv, faces=bm_riv.faces)
        riv_m = bpy.data.meshes.new("FlowingRiverChannels")
        bm_riv.to_mesh(riv_m)
        bm_riv.free()
        for p in riv_m.polygons:
            p.use_smooth = True
        riv_o = bpy.data.objects.new("FlowingRiverChannels", riv_m)
        riv_o.data.materials.append(m_river_surf)
        city_coll.objects.link(riv_o)
    else:
        bm_riv.free()

    # 4. Place Dedicated Infrastructure Assets with Sector-Specific Outage States, Barriers, Generators & Tie-Feeders
    m_ok = make_simple_mat("LossOK", (0.04, 0.78, 0.56, 1.0), roughness=0.22, emission=(0.04, 0.78, 0.56), emission_strength=1.25)
    m_deg = make_simple_mat("LossDegraded", (0.95, 0.58, 0.04, 1.0), roughness=0.22, emission=(0.95, 0.58, 0.04), emission_strength=1.6)
    m_fail = make_simple_mat("LossDirectHit", (0.76, 0.02, 0.05, 1.0), roughness=0.20, emission=(0.82, 0.03, 0.06), emission_strength=1.45)
    m_water_pipe_fail = make_simple_mat("WaterPipeFailure", (0.06, 0.55, 0.85, 1.0), roughness=0.18, emission=(0.12, 0.65, 0.95), emission_strength=1.35)
    m_drain_surcharge = make_simple_mat("DrainageOverflow", (0.58, 0.42, 0.14, 1.0), roughness=0.35, emission=(0.72, 0.48, 0.12), emission_strength=1.1)
    m_road_block = make_simple_mat("TransportBlocked", (0.95, 0.35, 0.05, 1.0), roughness=0.25, emission=(0.95, 0.35, 0.05), emission_strength=1.35)
    m_cascade_arc = make_simple_mat("CascadeArcGlow", (0.82, 0.03, 0.05, 1.0), roughness=0.18, emission=(0.86, 0.04, 0.06), emission_strength=1.25)
    m_pkt = make_simple_mat("CascadePacketGlow", (1.0, 0.74, 0.16, 1.0), roughness=0.12, emission=(1.0, 0.74, 0.16), emission_strength=2.2)
    m_profit_shield = make_fresnel_shield_mat()
    m_barrier_wall = make_simple_mat("FloodBarrierWall", (0.85, 0.72, 0.22, 1.0), roughness=0.32, metallic=0.55, emission=(0.35, 0.65, 0.55), emission_strength=0.45)
    m_gen_skid = make_simple_mat("MobileGeneratorSkid", (0.96, 0.68, 0.08, 1.0), roughness=0.26, metallic=0.65, emission=(0.18, 0.85, 0.62), emission_strength=0.95)
    m_tie_feeder = make_simple_mat("TieFeederBypass", (0.10, 0.92, 0.72, 1.0), roughness=0.18, emission=(0.10, 0.92, 0.72), emission_strength=1.85)
    m_recovery_halo = make_simple_mat("RecoveryRestored", (0.08, 0.90, 0.96, 1.0), roughness=0.18, emission=(0.08, 0.90, 0.96), emission_strength=1.65)
    m_gold_txt = make_simple_mat("ProfitGoldLabel", (0.96, 0.78, 0.24, 1.0), roughness=0.25, metallic=0.45, emission=(0.96, 0.78, 0.24), emission_strength=1.45)
    m_red_txt = make_simple_mat("LossRedLabel", (0.92, 0.16, 0.22, 1.0), roughness=0.25, emission=(0.92, 0.16, 0.22), emission_strength=1.45)

    # Highlight flooded roadways along spatial_flood mask (States 3..7, hidden dry in State 1 & receding State 8)
    spatial_flood = sim.get("spatial_flood") or {}
    flooded_road_indices = set(spatial_flood.get("flooded_road_indices", []))
    if flooded_road_indices:
        bm_fr = bmesh.new()
        for r_i in list(flooded_road_indices)[:180]:
            if r_i >= len(twin["scene_3d"].get("roads", [])):
                continue
            rc = twin["scene_3d"]["roads"][r_i].get("coords", [])
            if len(rc) < 2:
                continue
            mlon, mlat = rc[len(rc) // 2]
            rx, ry = to_xy(mlon, mlat)
            if abs(rx) > half_x - 2.0 or abs(ry) > half_y - 2.0:
                continue
            rz = to_z(sample_e(mlon, mlat)) + 0.65
            bmesh.ops.create_icosphere(bm_fr, subdivisions=1, radius=0.55, matrix=Matrix.Translation((rx, ry, rz)))
        if bm_fr.verts:
            m_fr = bpy.data.meshes.new("FloodedRoadMarkersMesh")
            bm_fr.to_mesh(m_fr)
            o_fr = bpy.data.objects.new("FloodedRoadMarkers", m_fr)
            o_fr.data.materials.append(m_road_block)
            city_coll.objects.link(o_fr)
            fr_hit = max(3, round(total_frames * 0.26))
            fr_rec = max(fr_hit + 5, round(total_frames * 0.88))
            o_fr.scale = (0.01, 0.01, 0.01)
            o_fr.keyframe_insert("scale", frame=1)
            o_fr.keyframe_insert("scale", frame=max(2, fr_hit - 3))
            o_fr.scale = (1.0, 1.0, 1.0)
            o_fr.keyframe_insert("scale", frame=fr_hit)
            o_fr.keyframe_insert("scale", frame=fr_rec - 4)
            o_fr.scale = (0.01, 0.01, 0.01)
            o_fr.keyframe_insert("scale", frame=total_frames)
        bm_fr.free()

    sector_to_tpl = {
        "hospital": "infra_hospital",
        "substation": "infra_substation",
        "power_plant": "infra_power_plant",
        "water_treatment": "infra_water_treatment",
        "water_pump": "infra_water_pump",
        "wastewater_drainage": "infra_drainage",
        "telecom_tower": "infra_telecom",
        "fire_station": "infra_fire_station",
        "road_hub": "building_commercial",
        "bridge": "infra_bridge",
        "fuel_logistics": "infra_fuel_depot",
    }

    node_centers: Dict[str, Vector] = {}
    protection_objs: List[bpy.types.Object] = []
    outage_objs: List[bpy.types.Object] = []
    recovery_objs: List[bpy.types.Object] = []
    m_rotor = make_simple_mat("RotorDarkSteel", (0.14, 0.16, 0.19, 1.0), roughness=0.28, metallic=0.85)
    opt_states = (opt.get("optimized_simulation") or {}).get("node_states", {})
    fr_prot_start = max(4, round(total_frames * 0.68))
    fr_rec_start = max(fr_prot_start + 3, round(total_frames * 0.90))

    for idx, n in enumerate(twin["nodes"]):
        nid = n["node_id"]
        nx, ny = node_xy_list[idx]
        nz = to_z(n["elevation_m"])
        scale_h = 3.8 + n["criticality_weight"] * 0.75
        horiz_s = 3.9
        top_z = nz + scale_h
        node_centers[nid] = Vector((nx, ny, top_z))

        st = node_states.get(nid, {})
        status = st.get("status", "OPERATIONAL")
        d_chan = st.get("disruption_channel", "")
        f_step = st.get("failure_step")
        if status == "FAILED":
            if d_chan == "drainage_overflow":
                ring_mat = m_drain_surcharge
            elif d_chan == "water_supply_loss":
                ring_mat = m_water_pipe_fail
            elif d_chan == "transport_blocked":
                ring_mat = m_road_block
            else:
                ring_mat = m_fail
        elif status == "DEGRADED":
            ring_mat = m_deg
        else:
            ring_mat = m_ok

        tpl = templates.get(sector_to_tpl.get(n["sector"], "building_commercial"))
        if tpl:
            obj = bpy.data.objects.new(f"Asset_{nid}", tpl.data)
            obj.location = (nx, ny, nz)
            obj.scale = (horiz_s, horiz_s, scale_h)
            city_coll.objects.link(obj)
            if n["sector"] in ("hospital", "telecom_tower", "power_plant"):
                bpy.ops.mesh.primitive_uv_sphere_add(radius=0.38, location=(nx, ny, top_z + 0.45), segments=10, ring_count=8)
                b_obj = bpy.context.active_object
                b_obj.name = f"Beacon_{nid}"
                b_obj.data.materials.append(ring_mat)
                for b_fr in (1, int(total_frames * 0.25), int(total_frames * 0.5), int(total_frames * 0.75), total_frames):
                    sc_b = 1.4 if (b_fr // 12) % 2 == 0 else 0.75
                    b_obj.scale = (sc_b, sc_b, sc_b)
                    b_obj.keyframe_insert("scale", frame=b_fr)
            if n["sector"] == "hospital":
                bm_r = bmesh.new()
                bmesh.ops.create_cube(bm_r, size=1.0, matrix=Matrix.Scale(3.8, 4, (1, 0, 0)) @ Matrix.Scale(0.20, 4, (0, 1, 0)) @ Matrix.Scale(0.08, 4, (0, 0, 1)))
                bmesh.ops.create_cube(bm_r, size=1.0, matrix=Matrix.Scale(0.20, 4, (1, 0, 0)) @ Matrix.Scale(3.8, 4, (0, 1, 0)) @ Matrix.Scale(0.08, 4, (0, 0, 1)))
                rm = bpy.data.meshes.new(f"HospRotor_{nid}")
                bm_r.to_mesh(rm)
                bm_r.free()
                ro = bpy.data.objects.new(f"HospRotor_{nid}", rm)
                ro.location = (nx, ny, top_z + 0.18)
                ro.data.materials.append(m_rotor)
                city_coll.objects.link(ro)
                ro.rotation_euler = (0.0, 0.0, 0.0)
                ro.keyframe_insert("rotation_euler", frame=1)
                ro.rotation_euler = (0.0, 0.0, math.radians(1080.0 if status != "FAILED" else 180.0))
                ro.keyframe_insert("rotation_euler", frame=total_frames)

        bpy.ops.mesh.primitive_torus_add(major_radius=3.2, minor_radius=0.11, location=(nx, ny, nz + 0.30))
        ring_obj = bpy.context.active_object
        ring_obj.name = f"Halo_{nid}"
        ring_obj.data.materials.append(ring_mat)

        # Chronological Outage Ring & Sector Fault Crystal (States 3..5; yields to Recovery Halo in State 8!)
        if status == "FAILED":
            min_fail_fr = max(8, round(total_frames * 0.25))
            fail_fr = min_fail_fr if (f_step is None or int(f_step) <= 0) else min(fr_prot_start - 4, max(min_fail_fr + 2, int((int(f_step) / 5.0) * (fr_prot_start - 4))))
            bpy.ops.mesh.primitive_torus_add(major_radius=3.9, minor_radius=0.13, location=(nx, ny, nz + 0.45))
            s_ring = bpy.context.active_object
            s_ring.name = f"OutageShockRing_{nid}"
            s_ring.data.materials.append(ring_mat)
            s_ring.scale = (0.01, 0.01, 0.01)
            s_ring.keyframe_insert("scale", frame=1)
            if fail_fr > 2:
                s_ring.keyframe_insert("scale", frame=fail_fr - 1)
            s_ring.scale = (0.92, 0.92, 1.0)
            s_ring.keyframe_insert("scale", frame=fail_fr)
            peak_fr = max(fail_fr + 2, round(total_frames * 0.60))
            s_ring.scale = (1.35, 1.35, 1.05)
            s_ring.keyframe_insert("scale", frame=peak_fr)
            saved_by_opt = opt_states.get(nid, {}).get("status") == "OPERATIONAL"
            s_ring.scale = (0.01, 0.01, 0.01) if saved_by_opt else (1.05, 1.05, 1.0)
            s_ring.keyframe_insert("scale", frame=fr_prot_start + 3)
            s_ring.scale = (0.01, 0.01, 0.01)
            s_ring.keyframe_insert("scale", frame=total_frames)
            outage_objs.append(s_ring)

            # Grounded Outage Status Pylon on rooftop plinth (NO floating diamond!)
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.45, depth=1.65, location=(nx, ny, top_z + 0.85))
            fcry = bpy.context.active_object
            fcry.name = f"OutagePylon_{nid}"
            fcry.data.materials.append(ring_mat)
            fcry.scale = (0.01, 0.01, 0.01)
            fcry.keyframe_insert("scale", frame=1)
            if fail_fr > 2:
                fcry.keyframe_insert("scale", frame=fail_fr - 1)
            fcry.scale = (1.0, 1.0, 1.0)
            fcry.keyframe_insert("scale", frame=fail_fr + 2)
            fcry.scale = (0.01, 0.01, 0.01) if saved_by_opt else (1.05, 1.05, 1.15)
            fcry.keyframe_insert("scale", frame=fr_prot_start + 3)
            fcry.scale = (0.01, 0.01, 0.01)
            fcry.keyframe_insert("scale", frame=total_frames)
            outage_objs.append(fcry)

            # State 8 Recovery Cyan-Emerald Pulse Ring
            bpy.ops.mesh.primitive_torus_add(major_radius=3.5, minor_radius=0.12, location=(nx, ny, nz + 0.55))
            r_hal = bpy.context.active_object
            r_hal.name = f"RecoveryHalo_{nid}"
            r_hal.data.materials.append(m_recovery_halo)
            r_hal.scale = (0.01, 0.01, 0.01)
            r_hal.keyframe_insert("scale", frame=1)
            r_hal.keyframe_insert("scale", frame=fr_rec_start - 2)
            r_hal.scale = (1.15, 1.15, 1.15)
            r_hal.keyframe_insert("scale", frame=total_frames)
            recovery_objs.append(r_hal)

        elif status == "DEGRADED":
            bpy.ops.mesh.primitive_torus_add(major_radius=3.6, minor_radius=0.10, location=(nx, ny, nz + 0.42))
            m_ring = bpy.context.active_object
            m_ring.name = f"MinorFluxRing_{nid}"
            m_ring.data.materials.append(m_deg)
            for m_fr, ms in ((1, 0.01), (max(6, round(total_frames * 0.28)), 1.05), (round(total_frames * 0.65), 1.18), (total_frames, 0.01)):
                m_ring.scale = (ms, ms, 1.0)
                m_ring.keyframe_insert("scale", frame=m_fr)
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.35, depth=1.1, location=(nx, ny, top_z + 0.6))
            mcry = bpy.context.active_object
            mcry.name = f"MinorFluxPylon_{nid}"
            mcry.data.materials.append(m_deg)
            mcry.scale = (0.01, 0.01, 0.01)
            mcry.keyframe_insert("scale", frame=1)
            mcry.scale = (0.95, 0.95, 1.0)
            mcry.keyframe_insert("scale", frame=max(6, round(total_frames * 0.30)))
            mcry.scale = (0.01, 0.01, 0.01)
            mcry.keyframe_insert("scale", frame=total_frames)

        if idx < 10:
            pl_d = bpy.data.lights.new(f"CityGlow_{idx}", type="POINT")
            pl_d.energy = 65.0
            pl_d.color = (1.0, 0.78, 0.46) if nid not in opt_selected else (0.35, 0.96, 0.75)
            pl_d.shadow_soft_size = 2.2
            pl_o = bpy.data.objects.new(f"CityGlow_{idx}", pl_d)
            pl_o.location = (nx, ny, top_z + 2.4)
            city_coll.objects.link(pl_o)

        # Optimizer-Driven Hardware Interventions — Full-Coverage Geodesic Shield completely enclosing asset & spires!
        if nid in opt_selected:
            act_meta = opt_selected[nid]
            act_type = act_meta.get("action_type", "")

            shield_r = max(6.4, scale_h * 1.15, horiz_s * 1.35)
            bpy.ops.mesh.primitive_uv_sphere_add(radius=shield_r, location=(nx, ny, nz + scale_h * 0.46), segments=28, ring_count=16)
            shield = bpy.context.active_object
            shield.name = f"ProfitShield_{nid}"
            shield.data.materials.append(m_profit_shield)
            shield.scale = (0.01, 0.01, 0.01)
            shield.keyframe_insert("scale", frame=1)
            shield.keyframe_insert("scale", frame=fr_prot_start - 3)
            shield.scale = (1.0, 1.0, 1.0)
            shield.keyframe_insert("scale", frame=fr_prot_start + 3)
            shield.scale = (1.04, 1.04, 1.04)
            shield.keyframe_insert("scale", frame=total_frames)
            protection_objs.append(shield)

            if act_type == "INSTALL_FLOOD_BARRIER":
                # Physical Cofferdam Barrier Wall encircling the substation/pump!
                bm_wwall = bmesh.new()
                n_s = 12
                rad_w = 4.4
                h_w = 1.05
                b_v = [bm_wwall.verts.new((nx + math.cos(2 * math.pi * i / n_s) * rad_w, ny + math.sin(2 * math.pi * i / n_s) * rad_w, nz)) for i in range(n_s)]
                t_v = [bm_wwall.verts.new((nx + math.cos(2 * math.pi * i / n_s) * rad_w, ny + math.sin(2 * math.pi * i / n_s) * rad_w, nz + h_w)) for i in range(n_s)]
                for i in range(n_s):
                    ni = (i + 1) % n_s
                    bm_wwall.faces.new([b_v[i], b_v[ni], t_v[ni], t_v[i]])
                bmesh.ops.recalc_face_normals(bm_wwall, faces=bm_wwall.faces)
                mw = bpy.data.meshes.new(f"FloodBarrier_{nid}")
                bm_wwall.to_mesh(mw)
                bm_wwall.free()
                ow = bpy.data.objects.new(f"FloodBarrier_{nid}", mw)
                ow.data.materials.append(m_barrier_wall)
                city_coll.objects.link(ow)
                ow.scale = (1.0, 1.0, 0.01)
                ow.keyframe_insert("scale", frame=1)
                ow.keyframe_insert("scale", frame=fr_prot_start - 3)
                ow.scale = (1.0, 1.0, 1.0)
                ow.keyframe_insert("scale", frame=fr_prot_start + 2)
                ow.keyframe_insert("scale", frame=total_frames)
                protection_objs.append(ow)

            elif act_type == "DEPLOY_MOBILE_GENERATOR":
                bpy.ops.mesh.primitive_cube_add(size=1.0, location=(nx + 3.2, ny - 2.6, nz + 0.55))
                gen = bpy.context.active_object
                gen.name = f"MobileGen_{nid}"
                gen.data.materials.append(m_gen_skid)
                gen.scale = (0.01, 0.01, 0.01)
                gen.keyframe_insert("scale", frame=1)
                gen.keyframe_insert("scale", frame=fr_prot_start - 3)
                gen.scale = (1.8, 1.1, 1.1)
                gen.keyframe_insert("scale", frame=fr_prot_start + 2)
                gen.keyframe_insert("scale", frame=total_frames)
                protection_objs.append(gen)

            elif act_type == "ADD_REDUNDANT_FEEDER":
                healthy_sub = next(
                    (on for idx_o, on in enumerate(twin["nodes"]) if on["sector"] in ("substation", "power_plant") and node_states.get(on["node_id"], {}).get("status") == "OPERATIONAL" and on["node_id"] in node_centers),
                    None,
                )
                if healthy_sub:
                    add_cascade_arc_with_pulse(
                        node_centers[healthy_sub["node_id"]],
                        node_centers[nid],
                        m_tie_feeder,
                        m_recovery_halo,
                        f"TieFeeder_{nid}",
                        city_coll,
                        total_frames=total_frames,
                        trigger_step=5,
                    )

    # Guarantee physical protections & shields never appear during States 1..5 (CONSTANT hide_render + LINEAR scale)
    for po in protection_objs:
        po.hide_render = True
        po.keyframe_insert("hide_render", frame=1)
        if fr_prot_start > 2:
            po.keyframe_insert("hide_render", frame=fr_prot_start - 1)
        po.hide_render = False
        po.keyframe_insert("hide_render", frame=fr_prot_start)
        if po.animation_data and po.animation_data.action:
            for fc in po.animation_data.action.fcurves:
                is_hide = fc.data_path == "hide_render"
                for kp in fc.keyframe_points:
                    kp.interpolation = "CONSTANT" if is_hide else "LINEAR"

    for oo in outage_objs:
        oo.hide_render = True
        oo.keyframe_insert("hide_render", frame=1)
        oo.hide_render = False
        oo.keyframe_insert("hide_render", frame=max(3, round(total_frames * 0.22)))
        oo.hide_render = True
        oo.keyframe_insert("hide_render", frame=fr_rec_start)
        if oo.animation_data and oo.animation_data.action:
            for fc in oo.animation_data.action.fcurves:
                is_hide = fc.data_path == "hide_render"
                for kp in fc.keyframe_points:
                    kp.interpolation = "CONSTANT" if is_hide else "LINEAR"

    for ro_h in recovery_objs:
        ro_h.hide_render = True
        ro_h.keyframe_insert("hide_render", frame=1)
        if fr_rec_start > 2:
            ro_h.keyframe_insert("hide_render", frame=fr_rec_start - 1)
        ro_h.hide_render = False
        ro_h.keyframe_insert("hide_render", frame=fr_rec_start)
        if ro_h.animation_data and ro_h.animation_data.action:
            for fc in ro_h.animation_data.action.fcurves:
                is_hide = fc.data_path == "hide_render"
                for kp in fc.keyframe_points:
                    kp.interpolation = "CONSTANT" if is_hide else "LINEAR"

    # 5. Extrude EXACT Google Maps / OSM Building Polygons Strictly Inside Road-Cleared Plots (zero rectangular overlaps!)
    road_segs_xy: List[Tuple[float, float, float, float]] = []
    for rd in twin["scene_3d"].get("roads", [])[:2400]:
        rc = rd.get("coords", [])
        for si in range(len(rc) - 1):
            ax, ay = to_xy(rc[si][0], rc[si][1])
            bx, by = to_xy(rc[si + 1][0], rc[si + 1][1])
            road_segs_xy.append((ax, ay, bx, by))

    def _near_road(px: float, py: float, min_d: float = 2.0) -> bool:
        md2 = min_d * min_d
        for ax, ay, bx, by in road_segs_xy:
            vx, vy = bx - ax, by - ay
            l2 = vx * vx + vy * vy
            if l2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((px - ax) * vx + (py - ay) * vy) / l2))
            dx, dy = px - (ax + t * vx), py - (ay + t * vy)
            if dx * dx + dy * dy < md2:
                return True
        return False

    def _make_procedural_facade_mat(name: str, wall_col, win_col, mortar_col, em_col, em_str: float, rough: float, met: float) -> bpy.types.Material:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        ns = mat.node_tree.nodes
        ls = mat.node_tree.links
        bsdf = ns.get("Principled BSDF")
        tc = ns.new("ShaderNodeTexCoord")
        # Map XZ / YZ vertical elevation cleanly onto wall windows vs structural mullions
        sep = ns.new("ShaderNodeSeparateXYZ")
        ls.new(tc.outputs["Object"], sep.inputs["Vector"])
        comb = ns.new("ShaderNodeCombineXYZ")
        add_xy = ns.new("ShaderNodeMath")
        add_xy.operation = "ADD"
        ls.new(sep.outputs["X"], add_xy.inputs[0])
        ls.new(sep.outputs["Y"], add_xy.inputs[1])
        ls.new(add_xy.outputs["Value"], comb.inputs["X"])
        ls.new(sep.outputs["Z"], comb.inputs["Y"])

        brk = ns.new("ShaderNodeTexBrick")
        brk.inputs["Scale"].default_value = 3.6
        brk.inputs["Mortar Size"].default_value = 0.08
        brk.inputs["Mortar Smooth"].default_value = 0.05
        brk.inputs["Bias"].default_value = -0.15
        brk.inputs["Brick Width"].default_value = 0.42
        brk.inputs["Row Height"].default_value = 0.28
        brk.inputs["Color1"].default_value = (*wall_col, 1.0)
        brk.inputs["Color2"].default_value = (*win_col, 1.0)
        brk.inputs["Mortar"].default_value = (*mortar_col, 1.0)
        ls.new(comb.outputs["Vector"], brk.inputs["Vector"])
        ls.new(brk.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = met
        if "Emission Color" in bsdf.inputs:
            mr_e = ns.new("ShaderNodeMapRange")
            mr_e.inputs["From Min"].default_value = 0.45
            mr_e.inputs["From Max"].default_value = 0.95
            mr_e.inputs["To Min"].default_value = 0.0
            mr_e.inputs["To Max"].default_value = em_str
            ls.new(brk.outputs["Fac"], mr_e.inputs["Value"])
            bsdf.inputs["Emission Color"].default_value = (*em_col, 1.0)
            ls.new(mr_e.outputs["Result"], bsdf.inputs["Emission Strength"])
        return mat

    m_fac_res = _make_procedural_facade_mat("BhubResFacade", (0.64, 0.56, 0.46), (0.14, 0.17, 0.22), (0.42, 0.40, 0.38), (1.0, 0.80, 0.44), 0.32, 0.52, 0.08)
    m_fac_com = _make_procedural_facade_mat("BhubCommGlass", (0.18, 0.26, 0.36), (0.06, 0.12, 0.20), (0.28, 0.32, 0.38), (0.94, 0.84, 0.62), 0.52, 0.14, 0.65)
    m_fac_civ = _make_procedural_facade_mat("BhubCivicStone", (0.68, 0.44, 0.35), (0.18, 0.22, 0.26), (0.50, 0.46, 0.42), (1.0, 0.82, 0.50), 0.22, 0.58, 0.05)
    m_roof_par = make_simple_mat("BhubRoofParapet", (0.20, 0.22, 0.25, 1.0), roughness=0.72, metallic=0.18)
    m_plinth_base = make_simple_mat("BhubPlinthMasonry", (0.16, 0.17, 0.19, 1.0), roughness=0.82, metallic=0.06)

    raw_bldgs = twin["scene_3d"].get("buildings", [])
    b_stride = max(1, len(raw_bldgs) // 9500)
    bldgs = raw_bldgs[::b_stride][:9500]
    meters_per_unit = (km_max * 1000.0) / WORLD_SPAN
    cat_bms: Dict[str, bmesh.types.BMesh] = {
        "res": bmesh.new(),
        "comm": bmesh.new(),
        "civic": bmesh.new(),
    }
    tree_stride = max(6, len(bldgs) // 520)
    for idx, b in enumerate(bldgs):
        pts = b["polygon"]
        if len(pts) < 3:
            continue
        poly_xy = [to_xy(lon, lat) for lon, lat in pts]
        if len(poly_xy) > 3 and math.hypot(poly_xy[0][0] - poly_xy[-1][0], poly_xy[0][1] - poly_xy[-1][1]) < 0.02:
            poly_xy.pop()
        if len(poly_xy) < 3:
            continue
        cx = sum(p[0] for p in poly_xy) / len(poly_xy)
        cy = sum(p[1] for p in poly_xy) / len(poly_xy)
        if abs(cx) > half_x - 2.0 or abs(cy) > half_y - 2.0:
            continue
        if any(math.hypot(cx - ax, cy - ay) < 4.5 for ax, ay in node_xy_list):
            continue

        xs_b, ys_b = zip(*poly_xy)
        b_span = max(0.28, min(max(xs_b) - min(xs_b), max(ys_b) - min(ys_b)), max(max(xs_b) - min(xs_b), max(ys_b) - min(ys_b)) * 0.65)
        cen_lon = sum(p[0] for p in pts) / len(pts)
        cen_lat = sum(p[1] for p in pts) / len(pts)
        bz = to_z(sample_e(cen_lon, cen_lat)) - 0.14

        btype = b.get("building", "yes")
        amen = b.get("amenity", "")
        brole = b.get("building_role", "")
        is_mall = (brole == "mall" or b.get("roof_type") == "mall_atrium" or btype == "mall")
        cat_k = "comm" if (is_mall or btype in ("commercial", "office", "retail", "apartments")) else ("civic" if btype in ("public", "university", "school", "civic") else "res")
        raw_h = (b["height_m"] / max(6.0, meters_per_unit)) * (2.8 if cat_k == "comm" else 2.2)
        max_aspect_h = max(0.32, b_span * (2.2 if cat_k == "comm" else 1.5))
        h = min(11.0, min(max_aspect_h, max(0.32, raw_h))) * (0.92 + ((idx * 37) % 13) * 0.015)

        if amen == "hospital" and templates.get("infra_hospital"):
            inst = bpy.data.objects.new(f"BldgHosp_{idx}", templates["infra_hospital"].data)
            inst.location = (cx, cy, bz)
            inst.scale = (max(1.8, max(xs_b) - min(xs_b)), max(1.8, max(ys_b) - min(ys_b)), max(1.2, min(4.2, raw_h * 2.2)))
            city_coll.objects.link(inst)
            continue

        bm_b = cat_bms[cat_k]
        in_xy = [(cx + (px - cx) * 0.92, cy + (py - cy) * 0.92) for px, py in poly_xy]
        plinth_xy = [(cx + (px - cx) * 0.98, cy + (py - cy) * 0.98) for px, py in poly_xy]
        try:
            pb_v = [bm_b.verts.new((px, py, bz - 0.85)) for px, py in plinth_xy]
            pt_v = [bm_b.verts.new((px, py, bz + 0.16)) for px, py in plinth_xy]
            nv = len(in_xy)
            for k in range(nv):
                nk = (k + 1) % nv
                fp_w = bm_b.faces.new([pb_v[k], pb_v[nk], pt_v[nk], pt_v[k]])
                fp_w.material_index = 2

            bot_v = [bm_b.verts.new((px, py, bz + 0.14)) for px, py in in_xy]
            top_v = [bm_b.verts.new((px, py, bz + h)) for px, py in in_xy]
            for k in range(nv):
                nk = (k + 1) % nv
                fw = bm_b.faces.new([bot_v[k], bot_v[nk], top_v[nk], top_v[k]])
                fw.material_index = 0
            fr = bm_b.faces.new(top_v)
            fr.material_index = 1

            roof_t = b.get("roof_type", "parapet_flat")
            if is_mall:
                atr_xy = [(cx + (px - cx) * 0.68, cy + (py - cy) * 0.68) for px, py in in_xy]
                ab = [bm_b.verts.new((px, py, bz + h)) for px, py in atr_xy]
                at = [bm_b.verts.new((px, py, bz + h + min(1.85, max(0.85, h * 0.35)))) for px, py in atr_xy]
                for k in range(nv):
                    nk = (k + 1) % nv
                    fa = bm_b.faces.new([ab[k], ab[nk], at[nk], at[k]])
                    fa.material_index = 0
                fat = bm_b.faces.new(at)
                fat.material_index = 0
            elif roof_t == "stepped_setback" and h > 1.1:
                ph_xy = [(cx + (px - cx) * 0.62, cy + (py - cy) * 0.62) for px, py in in_xy]
                pb = [bm_b.verts.new((px, py, bz + h)) for px, py in ph_xy]
                pt = [bm_b.verts.new((px, py, bz + h + min(1.25, h * 0.32))) for px, py in ph_xy]
                for k in range(nv):
                    nk = (k + 1) % nv
                    fp = bm_b.faces.new([pb[k], pb[nk], pt[nk], pt[k]])
                    fp.material_index = 0
                fpt = bm_b.faces.new(pt)
                fpt.material_index = 1
            elif roof_t == "pitched_terrace" and nv >= 3:
                apex = bm_b.verts.new((cx, cy, bz + h + min(0.32, h * 0.25)))
                for k in range(nv):
                    nk = (k + 1) % nv
                    fp = bm_b.faces.new([top_v[k], top_v[nk], apex])
                    fp.material_index = 1
            elif h > 0.8:
                ph_xy = [(cx + (px - cx) * 0.44, cy + (py - cy) * 0.44) for px, py in in_xy]
                pb = [bm_b.verts.new((px, py, bz + h)) for px, py in ph_xy]
                pt = [bm_b.verts.new((px, py, bz + h + min(0.38, h * 0.22))) for px, py in ph_xy]
                for k in range(nv):
                    nk = (k + 1) % nv
                    fp = bm_b.faces.new([pb[k], pb[nk], pt[nk], pt[k]])
                    fp.material_index = 1
                fpt = bm_b.faces.new(pt)
                fpt.material_index = 1
        except ValueError:
            pass

        if idx % tree_stride == 0 and templates.get("foliage_tree"):
            tree_sc = max(0.85, min(2.3, 28.0 / max(8.0, meters_per_unit)))
            tx, ty = cx + (max(xs_b) - min(xs_b)) * 0.78, cy + (max(ys_b) - min(ys_b)) * 0.72
            if abs(tx) < half_x - 2.0 and abs(ty) < half_y - 2.0 and not _near_road(tx, ty, 2.2):
                tr = bpy.data.objects.new(f"Tree_{idx}", templates["foliage_tree"].data)
                tr.location = (tx, ty, bz)
                tr.scale = (tree_sc, tree_sc, tree_sc * 1.35)
                city_coll.objects.link(tr)

    for ck, wall_mat, oname in (
        ("res", m_fac_res, "CityExactResidentialBlocks"),
        ("comm", m_fac_com, "CityExactCommercialTowers"),
        ("civic", m_fac_civ, "CityExactCivicBlocks"),
    ):
        bm_c = cat_bms[ck]
        if t_ctx and t_ctx.get("terrain_elevation_m") and ck == "res":
            import random
            rng_ext = random.Random(2026)
            ce_grid = t_ctx["terrain_elevation_m"]
            cb_box = t_ctx["bbox"]
            c_r0, c_c0 = len(ce_grid), len(ce_grid[0])
            cd_lon = max(1e-5, float(cb_box[2]) - float(cb_box[0]))
            cd_lat = max(1e-5, float(cb_box[3]) - float(cb_box[1]))
            for _ex in range(460):
                ang = rng_ext.uniform(0.0, math.tau)
                r_dist = rng_ext.uniform(half_x * 1.01, span_x * 1.16)
                ex = math.cos(ang) * r_dist
                ey = math.sin(ang) * r_dist
                elon, elat = inv_lon(ex), inv_lat(ey)
                fx_c = min(1.0, max(0.0, (elon - float(cb_box[0])) / cd_lon)) * max(1, c_c0 - 1)
                fy_c = min(1.0, max(0.0, (float(cb_box[3]) - elat) / cd_lat)) * max(1, c_r0 - 1)
                em_ctx = float(ce_grid[int(round(fy_c))][int(round(fx_c))])
                ez = to_z(em_ctx) - 0.12
                if em_ctx <= min_e + 1.5:
                    continue
                ew = rng_ext.uniform(1.6, 3.2)
                ed = rng_ext.uniform(1.6, 2.8)
                eh = rng_ext.uniform(1.1, 3.1)
                mat_ex = Matrix.Translation((ex, ey, ez + eh * 0.45)) @ Matrix.Rotation(rng_ext.uniform(0, 1.5), 4, "Z") @ Matrix.Scale(ew, 4, (1, 0, 0)) @ Matrix.Scale(ed, 4, (0, 1, 0)) @ Matrix.Scale(eh, 4, (0, 0, 1))
                bmesh.ops.create_cube(bm_c, size=1.0, matrix=mat_ex)
        if bm_c.faces:
            bmesh.ops.triangulate(bm_c, faces=bm_c.faces)
            bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
            cm = bpy.data.meshes.new(oname)
            bm_c.to_mesh(cm)
            co = bpy.data.objects.new(oname, cm)
            co.data.materials.append(wall_mat)
            co.data.materials.append(m_roof_par)
            co.data.materials.append(m_plinth_base)
            city_coll.objects.link(co)
        bm_c.free()

    if templates.get("foliage_tree"):
        import random
        rng_tr = random.Random(108)
        for idx, (ax, ay) in enumerate(node_xy_list[:22]):
            tx, ty = ax + 4.8, ay - 4.4
            if abs(tx) < half_x - 1.5 and abs(ty) < half_y - 1.5 and not _near_road(tx, ty, 2.2):
                tz = to_z(sample_e(twin["nodes"][idx]["lon"], twin["nodes"][idx]["lat"])) - 0.3
                tr = bpy.data.objects.new(f"TreePad_{idx}", templates["foliage_tree"].data)
                tr.location = (tx, ty, tz)
                tr.rotation_euler = (0.0, 0.0, rng_tr.uniform(0.0, 6.28))
                s_v = rng_tr.uniform(2.6, 3.8)
                tr.scale = (s_v, s_v, s_v * 1.25)
                city_coll.objects.link(tr)

        # Dense Multi-Scale Forest & Parkland Groves strictly clear of paved roads!
        for g_idx in range(520):
            gx = rng_tr.uniform(-half_x + 4.0, half_x - 4.0)
            gy = rng_tr.uniform(-half_y + 4.0, half_y - 4.0)
            em_g = sample_e(inv_lon(gx), inv_lat(gy))
            if em_g <= flood_m + 0.3:
                continue
            if any(math.hypot(gx - ax, gy - ay) < 5.2 for ax, ay in node_xy_list) or _near_road(gx, gy, 2.6):
                continue
            tr_g = bpy.data.objects.new(f"ForestTree_{g_idx}", templates["foliage_tree"].data)
            tr_g.location = (gx, gy, to_z(em_g) - 0.35)
            tr_g.rotation_euler = (0.0, 0.0, rng_tr.uniform(0.0, 6.28))
            sc_f = rng_tr.uniform(2.1, 4.1)
            tr_g.scale = (sc_f, sc_f, sc_f * 1.28)
            city_coll.objects.link(tr_g)

    # 6. Sleek Translucent Optical Cascade Filaments + Animated Energy Packets (wave-by-wave simulated!)
    arc_count = 0
    for idx, edge in enumerate(twin.get("edges", [])):
        if arc_count >= 28:
            break
        s, t = edge["source"], edge["target"]
        src_st = node_states.get(s, {})
        tgt_st = node_states.get(t, {})
        is_causal = s in (tgt_st.get("causal_parents") or [])
        if is_causal and s in node_centers and t in node_centers:
            arc_count += 1
            trig_step = int(tgt_st.get("failure_step") or 1)
            add_cascade_arc_with_pulse(
                node_centers[s],
                node_centers[t],
                m_cascade_arc,
                m_pkt,
                f"CascadeArc_{idx}",
                city_coll,
                total_frames=total_frames,
                phase=(idx * 0.19) % 1.0,
                trigger_step=trig_step,
            )

    # 7. Simulation-Driven Spatial Flood Body (Low Basins Inundate; Dry Hills Remain Dry!)
    water_obj = None
    if flood_m > min_e or twin["scene_3d"].get("waterways") or spatial_flood:
        target_flood = flood_m if flood_m > min_e else (min_e + 0.35)
        water_obj = build_spatial_flood_surface(
            spatial_flood=spatial_flood,
            elev_grid=elev_grid,
            min_lon=min_lon,
            max_lon=max_lon,
            min_lat=min_lat,
            max_lat=max_lat,
            to_z=to_z,
            min_e=min_e,
            z_crest=to_z(target_flood),
            mat_water=m_water_flow,
            coll=city_coll,
            total_frames=total_frames,
            span_x=span_x,
            span_y=span_y,
        )

    # 8. Render 5 Photorealistic Cycles OptiX RTX Stills Across Unprotected Peak, Protections & Street Scale!
    if hero_street_focus:
        vx, vy, vz, vyaw = hero_street_focus
        st_cam = (
            vx - math.cos(vyaw) * 14.5 + math.sin(vyaw) * 4.8,
            vy - math.sin(vyaw) * 14.5 - math.cos(vyaw) * 4.8,
            vz + 5.2,
        )
        st_tgt = (
            vx + math.cos(vyaw) * 8.5,
            vy + math.sin(vyaw) * 8.5,
            vz + 1.5,
        )
    else:
        st_cam = (16.0, -40.0, 10.5)
        st_tgt = (0.0, -6.0, 3.8)

    peak_frame = max(5, round(total_frames * 0.56))
    shield_frame = max(7, round(total_frames * 0.84))
    views = [
        ("hero_overview", "Golden Hour Protected Skyline Horizon", (14.0, -span_y * 0.42, 34.0), (-4.0, span_y * 0.08, 9.0), shield_frame),
        ("street_level_vehicles", "Street-Level Vehicles, Bridges & Asphalt", st_cam, st_tgt, shield_frame),
        ("flood_basin", "Unprotected Peak Spatial Flood & Outages", (span_x * 0.28, -span_y * 0.26, 36.0), (0.0, span_y * 0.04, 8.5), peak_frame),
        ("critical_core", "Barriers, Generators & Tie-Feeder Shields", (-span_x * 0.24, -span_y * 0.26, 38.0), (0.0, 4.0, 8.5), shield_frame),
        ("aerial_plan", "Aerial Flood Basin & Network Master Plan", (0.0, -span_y * 0.06, max(span_x, span_y) * 0.72), (0, 0, 5.0), peak_frame),
    ]
    renders = []
    for vkey, label, pos, tgt, fr_eval in views:
        scene.frame_set(fr_eval)
        cam_obj.location = pos
        target_emp.location = tgt
        cam_data.lens = 40.0 if vkey == "street_level_vehicles" else 35.0
        cam_data.dof.use_dof = (vkey == "street_level_vehicles")
        if vkey == "street_level_vehicles":
            cam_data.dof.focus_object = target_emp
            cam_data.dof.aperture_fstop = 7.1
        out_png = out_dir / f"blender_{vkey}.png"
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        renders.append({"view_key": vkey, "label": label, "path": str(out_png), "sha256": sha256_file(out_png)})
        print(f"Saved:{out_png}")

    # 8B. Render Full 8-State Blender Sequence Stills (`state_01_normal` .. `state_08_recovery`) via Fast RTX EEVEE Next!
    state_sequence_renders = []
    render_all_states = bool(manifest.get("render_all_states", True))
    if render_all_states or render_animation:
        cam_data.dof.use_dof = False
        cam_data.lens = 35.0
        m_ee_water = make_animated_flowing_water_shader(total_frames=total_frames, volumetric=False)
        if water_obj and water_obj.data.materials:
            water_obj.data.materials[0] = m_ee_water
        for o_riv in list(city_coll.objects):
            if o_riv.name == "FlowingRiverChannels" and o_riv.data.materials:
                o_riv.data.materials[0] = m_ee_water
        ee_name = configure_eevee_next(scene, 14, 1280, 720)
        backend_info["animation_engine"] = ee_name

    if render_all_states:
        state_defs = sim.get("eight_state_sequence") or [
            {"state_id": 1, "key": "state_01_normal", "label": "1. Normal City", "desc": "Dry geography & healthy utilities"},
            {"state_id": 2, "key": "state_02_approaching", "label": "2. Hazard Approaching", "desc": "Storm buildup & swelling waterways"},
            {"state_id": 3, "key": "state_03_initial_impact", "label": "3. Initial Impact", "desc": "t=0 direct hits & first flooded streets"},
            {"state_id": 4, "key": "state_04_cascading", "label": "4. Cascading Failures", "desc": "Power -> water -> hospital domino spread"},
            {"state_id": 5, "key": "state_05_maximum_impact", "label": "5. Maximum Impact", "desc": "Peak unprotected inundation & outages"},
            {"state_id": 6, "key": "state_06_protection_activation", "label": "6. Protection Activation", "desc": "Barriers, generators & tie-feeders deploy"},
            {"state_id": 7, "key": "state_07_post_intervention", "label": "7. Post-Intervention", "desc": "Protected comparison & saved services"},
            {"state_id": 8, "key": "state_08_recovery", "label": "8. Recovery", "desc": "Flood receding & priority service restoration"},
        ]
        state_frames = [
            1,
            max(2, round(total_frames * 0.14)),
            max(3, round(total_frames * 0.29)),
            max(4, round(total_frames * 0.44)),
            peak_frame,
            fr_prot_start + 2,
            shield_frame,
            total_frames,
        ]
        cam_obj.location = (18.0, -span_y * 0.39, 36.0)
        target_emp.location = (-2.0, span_y * 0.06, 9.0)
        for sd, sfr in zip(state_defs, state_frames):
            scene.frame_set(sfr)
            spng = out_dir / f"blender_{sd['key']}.png"
            scene.render.filepath = str(spng)
            bpy.ops.render.render(write_still=True)
            state_sequence_renders.append({
                "state_id": sd.get("state_id"),
                "key": sd.get("key"),
                "label": sd.get("label") or f"State {sd.get('state_id')}",
                "description": sd.get("desc"),
                "path": str(spng),
            })

    # 9. Render Full 8-State Blender Flowing Water, Traffic & Disaster Cascade H.264 MP4 Movie!
    mp4_path = out_dir / "cascadetwin_flow_animation.mp4"
    animation_url_ready = False
    if render_animation:
        target_emp.location = (0, span_y * 0.05, 9.5)
        for fr in (1, int(total_frames * 0.33), int(total_frames * 0.66), total_frames):
            frac = (fr - 1) / max(1, total_frames - 1)
            ang = -1.65 + frac * 1.15
            rad = span_y * 0.42 - frac * 22.0
            cz = 40.0 - frac * 8.0
            cam_obj.location = (math.cos(ang) * rad, math.sin(ang) * rad, cz)
            cam_obj.keyframe_insert("location", frame=fr)

        scene.render.image_settings.file_format = "FFMPEG"
        scene.render.ffmpeg.format = "MPEG4"
        scene.render.ffmpeg.codec = "H264"
        scene.render.ffmpeg.constant_rate_factor = "HIGH"
        scene.render.filepath = str(mp4_path)
        bpy.ops.render.render(animation=True)
        animation_url_ready = mp4_path.exists()
        print(f"Rendered MP4 animation ({total_frames} frames): {mp4_path}")

    # 10. Save .blend & export unified .glb cleanly at peak state
    scene.frame_set(shield_frame)
    blend_path = out_dir / "cascadetwin_city_studio.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    glb_path = out_dir / "cascadetwin_city_studio.glb"
    bpy.ops.export_scene.gltf(filepath=str(glb_path), export_format="GLB", export_yup=True)

    summary = {
        "backend": backend_info["backend"],
        "gpu_devices": backend_info["gpu_devices"],
        "animation_engine": backend_info.get("animation_engine"),
        "elapsed_s": round(time.time() - t0, 2),
        "renders": renders,
        "state_sequence_renders": state_sequence_renders,
        "animation_mp4_path": str(mp4_path) if animation_url_ready else None,
        "animation_frames": total_frames if animation_url_ready else 0,
        "blend_path": str(blend_path),
        "glb_path": str(glb_path),
    }
    (out_dir / "blender_result.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
