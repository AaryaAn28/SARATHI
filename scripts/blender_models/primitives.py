"""Shared high-detail procedural architectural BIM/CAD geometry helpers for Blender 4.5 LTS."""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Dict, List, Tuple

import bmesh
import bpy
from mathutils import Matrix, Vector

TEX_PBR_DIR = Path(__file__).resolve().parents[2] / "data" / "textures" / "pbr"
_PACKED_IMG_CACHE: Dict[str, bpy.types.Image] = {}


def _load_image_cached(path: Path, colorspace: str = "sRGB", max_dim: int = 256) -> bpy.types.Image | None:
    if not path.exists():
        return None
    key = f"{path.resolve()}::{colorspace}::{max_dim}"
    if key in _PACKED_IMG_CACHE:
        img = _PACKED_IMG_CACHE[key]
        if img and img.name in bpy.data.images:
            return img
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    if max_dim > 0 and max(img.size[0], img.size[1]) > max_dim:
        img.scale(max_dim, max_dim)
    try:
        if not img.packed_file:
            img.pack()
    except Exception:
        pass
    _PACKED_IMG_CACHE[key] = img
    return img


def make_mat(
    name: str,
    rgba: Tuple[float, float, float, float],
    roughness: float = 0.5,
    metallic: float = 0.0,
    emission: Tuple[float, float, float] | None = None,
    emission_strength: float = 0.0,
    coat: float = 0.0,
    subsurface: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if subsurface > 0.0 and "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_pbr_tex_mat(
    name: str,
    pack_dir: str,
    *,
    tint: Tuple[float, float, float, float] = (1.0, 1.0, 1.0, 1.0),
    uv_scale: float = 2.4,
    roughness_override: float | None = None,
    metallic: float = 0.0,
    coat: float = 0.0,
    coat_roughness: float = 0.04,
    normal_strength: float = 0.95,
    diffuse_name: str = "diffuse.jpg",
    emissive_name: str | None = None,
    emission_strength: float = 0.0,
    tinted_override: str | None = None,
) -> bpy.types.Material:
    """Builds a direct glTF-2.0 & Cycles-compatible scanned PBR material (zero intermediate Mix nodes)."""
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    pdir = TEX_PBR_DIR / pack_dir
    tinted_path = (TEX_PBR_DIR / "_tinted" / tinted_override) if tinted_override else None
    alb_path = tinted_path if (tinted_path and tinted_path.exists()) else (pdir / diffuse_name)
    if not alb_path.exists():
        return make_mat(name, tint, roughness=roughness_override or 0.55, metallic=metallic, coat=coat)

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    if not bsdf:
        return mat

    tc = nodes.new("ShaderNodeTexCoord")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    links.new(tc.outputs["UV"], mp.inputs["Vector"])

    # Direct Base Color link (100% preserved by Blender glTF-2.0 exporter!)
    img_alb = _load_image_cached(alb_path, "sRGB", max_dim=320)
    if img_alb:
        tx_alb = nodes.new("ShaderNodeTexImage")
        tx_alb.image = img_alb
        links.new(mp.outputs["Vector"], tx_alb.inputs["Vector"])
        links.new(tx_alb.outputs["Color"], bsdf.inputs["Base Color"])

    # Direct Roughness
    r_path = pdir / "rough.jpg"
    if roughness_override is not None:
        bsdf.inputs["Roughness"].default_value = roughness_override
    elif r_path.exists():
        img_r = _load_image_cached(r_path, "Non-Color", max_dim=256)
        if img_r:
            tx_r = nodes.new("ShaderNodeTexImage")
            tx_r.image = img_r
            links.new(mp.outputs["Vector"], tx_r.inputs["Vector"])
            links.new(tx_r.outputs["Color"], bsdf.inputs["Roughness"])

    # Direct Normal GL
    n_path = pdir / "nor_gl.png"
    if n_path.exists():
        img_n = _load_image_cached(n_path, "Non-Color", max_dim=256)
        if img_n:
            tx_n = nodes.new("ShaderNodeTexImage")
            tx_n.image = img_n
            links.new(mp.outputs["Vector"], tx_n.inputs["Vector"])
            nmap = nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = normal_strength
            links.new(tx_n.outputs["Color"], nmap.inputs["Color"])
            links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness

    if emissive_name:
        epath = pdir / emissive_name
        img_e = _load_image_cached(epath, "sRGB", max_dim=320)
        if img_e and "Emission Color" in bsdf.inputs:
            tx_e = nodes.new("ShaderNodeTexImage")
            tx_e.image = img_e
            links.new(mp.outputs["Vector"], tx_e.inputs["Vector"])
            links.new(tx_e.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    mat_idx: int = 0,
    taper_top: float = 1.0,
    rot_z: float = 0.0,
):
    cx, cy, cz = center
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    tx, ty = hx * taper_top, hy * taper_top
    raw = [
        (-hx, -hy, -hz),
        (hx, -hy, -hz),
        (hx, hy, -hz),
        (-hx, hy, -hz),
        (-tx, -ty, hz),
        (tx, -ty, hz),
        (tx, ty, hz),
        (-tx, ty, hz),
    ]
    ca, sa = math.cos(rot_z), math.sin(rot_z)
    verts = []
    for px, py, pz in raw:
        rx = cx + px * ca - py * sa
        ry = cy + px * sa + py * ca
        verts.append(bm.verts.new((rx, ry, cz + pz)))
    for fi in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        f = bm.faces.new([verts[i] for i in fi])
        f.material_index = mat_idx


def add_chamfer_box(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    size: Tuple[float, float, float],
    chamfer: float = 0.014,
    mat_idx: int = 0,
):
    """Architectural chamfered block with subtle light-catching corner bevels."""
    cx, cy, cz = center
    sx, sy, sz = size
    c = min(chamfer, min(sx, sy) * 0.22)
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    ring = [
        (cx - hx + c, cy - hy),
        (cx + hx - c, cy - hy),
        (cx + hx, cy - hy + c),
        (cx + hx, cy + hy - c),
        (cx + hx - c, cy + hy),
        (cx - hx + c, cy + hy),
        (cx - hx, cy + hy - c),
        (cx - hx, cy - hy + c),
    ]
    bot = [bm.verts.new((px, py, cz - hz)) for px, py in ring]
    top = [bm.verts.new((px, py, cz + hz)) for px, py in ring]
    bm.faces.new(list(reversed(bot))).material_index = mat_idx
    bm.faces.new(top).material_index = mat_idx
    n = len(ring)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new([bot[i], bot[ni], top[ni], top[i]]).material_index = mat_idx


def add_cyl(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    r_bot: float,
    r_top: float,
    height: float,
    segs: int = 16,
    mat_idx: int = 0,
):
    cx, cy, cz = center
    hz = height * 0.5
    bot_v, top_v = [], []
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        bot_v.append(bm.verts.new((cx + ca * r_bot, cy + sa * r_bot, cz - hz)))
        top_v.append(bm.verts.new((cx + ca * r_top, cy + sa * r_top, cz + hz)))
    bm.faces.new(list(reversed(bot_v))).material_index = mat_idx
    if r_top > 1e-4:
        bm.faces.new(top_v).material_index = mat_idx
    for i in range(segs):
        ni = (i + 1) % segs
        f = bm.faces.new([bot_v[i], bot_v[ni], top_v[ni], top_v[i]] if r_top > 1e-4 else [bot_v[i], bot_v[ni], top_v[0]])
        f.material_index = mat_idx


def add_strut(
    bm: bmesh.types.BMesh,
    p1: Tuple[float, float, float],
    p2: Tuple[float, float, float],
    radius: float,
    segs: int = 8,
    mat_idx: int = 0,
):
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    length = diff.length
    if length < 1e-4:
        return
    z_axis = diff.normalized()
    up = Vector((0, 0, 1)) if abs(z_axis.z) < 0.95 else Vector((1, 0, 0))
    x_axis = up.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    mid = (v1 + v2) * 0.5
    rot = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
    xf = Matrix.Translation(mid) @ rot

    bot_v, top_v = [], []
    hz = length * 0.5
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        ca, sa = math.cos(a) * radius, math.sin(a) * radius
        bot_v.append(bm.verts.new(xf @ Vector((ca, sa, -hz))))
        top_v.append(bm.verts.new(xf @ Vector((ca, sa, hz))))
    bm.faces.new(list(reversed(bot_v))).material_index = mat_idx
    bm.faces.new(top_v).material_index = mat_idx
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new([bot_v[i], bot_v[ni], top_v[ni], top_v[i]]).material_index = mat_idx


def add_hyperboloid_tower(
    bm: bmesh.types.BMesh,
    cx: float,
    cy: float,
    z_bot: float,
    height: float,
    r_base: float,
    r_throat: float,
    r_top: float,
    segs: int = 28,
    rings: int = 12,
    mat_idx: int = 1,
    rim_mat: int = 2,
    pad_mat: int = 0,
):
    ring_verts: List[List[bmesh.types.BMVert]] = []
    for k in range(rings + 1):
        t = k / rings
        z = z_bot + t * height
        if t <= 0.70:
            u = (0.70 - t) / 0.70
            r = r_throat + (r_base - r_throat) * (u * u * (0.4 + 0.6 * u))
        else:
            u = (t - 0.70) / 0.30
            r = r_throat + (r_top - r_throat) * (u * u)
        rv = []
        for i in range(segs):
            a = (2.0 * math.pi * i) / segs
            # Subtle exterior stiffening meridian ribs
            rib = 1.0 + (0.012 if i % 2 == 0 and 1 <= k < rings - 1 else 0.0)
            rv.append(bm.verts.new((cx + math.cos(a) * r * rib, cy + math.sin(a) * r * rib, z)))
        ring_verts.append(rv)

    for k in range(rings):
        m = rim_mat if k in (0, rings - 1) else mat_idx
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new([ring_verts[k][i], ring_verts[k][ni], ring_verts[k + 1][ni], ring_verts[k + 1][i]]).material_index = m
    # Dark interior hollow top cone pit for authentic chimney shadow depth!
    inner_top = []
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        inner_top.append(bm.verts.new((cx + math.cos(a) * r_top * 0.88, cy + math.sin(a) * r_top * 0.88, z_bot + height * 0.985)))
    inner_throat = []
    for i in range(segs):
        a = (2.0 * math.pi * i) / segs
        inner_throat.append(bm.verts.new((cx + math.cos(a) * r_throat * 0.85, cy + math.sin(a) * r_throat * 0.85, z_bot + height * 0.65)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm.faces.new([ring_verts[-1][i], ring_verts[-1][ni], inner_top[ni], inner_top[i]]).material_index = rim_mat
        bm.faces.new([inner_top[i], inner_top[ni], inner_throat[ni], inner_throat[i]]).material_index = pad_mat
    bm.faces.new(inner_throat).material_index = pad_mat

    # Catch basin pool below + diagonal concrete V-columns
    add_cyl(bm, (cx, cy, z_bot - 0.04), r_base * 1.08, r_base * 1.08, 0.03, segs=segs, mat_idx=pad_mat)
    pad_z = z_bot - 0.055
    for i in range(0, segs, 2):
        a0 = (2.0 * math.pi * i) / segs
        a1 = (2.0 * math.pi * (i + 1)) / segs
        am = (a0 + a1) * 0.5
        p_pad = (cx + math.cos(am) * (r_base * 1.04), cy + math.sin(am) * (r_base * 1.04), pad_z)
        p_l = (cx + math.cos(a0) * r_base, cy + math.sin(a0) * r_base, z_bot + 0.005)
        p_r = (cx + math.cos(a1) * r_base, cy + math.sin(a1) * r_base, z_bot + 0.005)
        add_strut(bm, p_pad, p_l, 0.011, segs=6, mat_idx=rim_mat)
        add_strut(bm, p_pad, p_r, 0.011, segs=6, mat_idx=rim_mat)


def add_curtain_wall_mass(
    bm: bmesh.types.BMesh,
    center_xy: Tuple[float, float],
    z0: float,
    z1: float,
    w: float,
    d: float,
    floors: int,
    mullion_nx: int,
    mullion_ny: int,
    mat_glass: int,
    mat_glass_lit: int,
    mat_slab: int,
    mat_frame: int | None = None,
    chamfer: float = 0.012,
    seed: int = 1,
):
    """Recessed beveled curtain-wall tower with 3D projecting slabs, window dividers, and selective warm room lighting."""
    cx, cy = center_xy
    h = z1 - z0
    zc = (z0 + z1) * 0.5
    fmat = mat_frame if mat_frame is not None else mat_slab
    rng = random.Random(seed)

    # Core structural glass cube (slightly recessed so spandrels & mullions pop cleanly in silhouette!)
    add_chamfer_box(bm, (cx, cy, zc), (w - 0.036, d - 0.036, h - 0.012), chamfer=chamfer * 0.7, mat_idx=mat_glass)

    step = h / max(1, floors)
    slab_h = min(0.024, step * 0.23)
    for f in range(floors + 1):
        zf = z0 + f * step
        add_chamfer_box(bm, (cx, cy, zf), (w, d, slab_h), chamfer=chamfer, mat_idx=mat_slab)
        if f < floors:
            # Subtle interior depth panels mapped to room atlas rather than bright flat neon cards
            for ix in range(mullion_nx):
                if rng.random() < 0.34:
                    bw = (w - 0.05) / max(1, mullion_nx) * 0.72
                    bx = cx + (-0.5 + (ix + 0.5) / max(1, mullion_nx)) * (w - 0.04)
                    by = cy - (d * 0.486) if rng.random() < 0.5 else cy + (d * 0.486)
                    add_box(bm, (bx, by, zf + step * 0.5), (bw, 0.014, step * 0.60), mat_idx=mat_glass_lit)
            for iy in range(mullion_ny):
                if rng.random() < 0.34:
                    bd = (d - 0.05) / max(1, mullion_ny) * 0.72
                    by = cy + (-0.5 + (iy + 0.5) / max(1, mullion_ny)) * (d - 0.04)
                    bx = cx - (w * 0.486) if rng.random() < 0.5 else cx + (w * 0.486)
                    add_box(bm, (bx, by, zf + step * 0.5), (0.014, bd, step * 0.60), mat_idx=mat_glass_lit)

    # Vertical exterior structural fins + corner columns
    for ix in range(mullion_nx + 1):
        fx = -0.5 + ix / max(1, mullion_nx)
        px = cx + fx * (w - 0.024)
        fin_w = 0.026 if ix in (0, mullion_nx) else 0.015
        add_box(bm, (px, cy - d * 0.492, zc), (fin_w, 0.026, h), mat_idx=fmat)
        add_box(bm, (px, cy + d * 0.492, zc), (fin_w, 0.026, h), mat_idx=fmat)
    for iy in range(mullion_ny + 1):
        fy = -0.5 + iy / max(1, mullion_ny)
        py = cy + fy * (d - 0.024)
        fin_w = 0.026 if iy in (0, mullion_ny) else 0.015
        add_box(bm, (cx - w * 0.492, py, zc), (0.026, fin_w, h), mat_idx=fmat)
        add_box(bm, (cx + w * 0.492, py, zc), (0.026, fin_w, h), mat_idx=fmat)


def add_icosphere_cluster(
    bm: bmesh.types.BMesh,
    center: Tuple[float, float, float],
    rx: float,
    ry: float,
    rz: float,
    mat_idx: int,
    seed: int = 7,
    subdiv: int = 2,
):
    rng = random.Random(seed)
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    verts = res["verts"]
    cx, cy, cz = center
    for v in verts:
        n = 0.85 + rng.uniform(-0.15, 0.22)
        v.co.x = cx + v.co.x * rx * n
        v.co.y = cy + v.co.y * ry * n
        v.co.z = cz + v.co.z * rz * n
        for f in v.link_faces:
            f.material_index = mat_idx


def add_rooftop_hvac_unit(bm: bmesh.types.BMesh, cx: float, cy: float, z_base: float, scale: float, mat_body: int, mat_fan: int):
    add_chamfer_box(bm, (cx, cy, z_base + 0.032 * scale), (0.14 * scale, 0.10 * scale, 0.064 * scale), chamfer=0.006, mat_idx=mat_body)
    for ox in (-0.036 * scale, 0.036 * scale):
        add_cyl(bm, (cx + ox, cy, z_base + 0.066 * scale), 0.026 * scale, 0.026 * scale, 0.014 * scale, segs=12, mat_idx=mat_fan)


def add_organic_tree_canopy(bm: bmesh.types.BMesh, mat_trunk: int, mat_leaf_a: int, mat_leaf_b: int, seed: int = 1201):
    """Sculpts a natural forked-trunk urban tree with 56 feathery ruffled foliage sprays (zero CG spheres)."""
    rng = random.Random(seed)
    # Root flare & tapered curved main trunk segments
    add_cyl(bm, (0.0, 0.0, 0.08), 0.095, 0.062, 0.16, segs=9, mat_idx=mat_trunk)
    add_strut(bm, (0.0, 0.0, 0.14), (0.018, -0.012, 0.44), 0.052, segs=8, mat_idx=mat_trunk)
    branches = [
        ((0.015, -0.01, 0.36), (0.21, 0.13, 0.64), 0.028),
        ((0.015, -0.01, 0.40), (-0.19, 0.15, 0.66), 0.026),
        ((0.015, -0.01, 0.38), (0.08, -0.21, 0.61), 0.025),
        ((0.015, -0.01, 0.42), (-0.14, -0.15, 0.63), 0.024),
        ((0.015, -0.01, 0.44), (0.01, 0.02, 0.78), 0.026),
    ]
    for p0, p1, r in branches:
        add_strut(bm, p0, p1, r, segs=6, mat_idx=mat_trunk)
        # Secondary fork twigs + feathery tilted leaf-tuft clusters around each branch tip
        for k in range(11):
            ang = (2.0 * math.pi * k) / 11.0 + rng.uniform(-0.35, 0.35)
            rad = rng.uniform(0.06, 0.21)
            lx = p1[0] + math.cos(ang) * rad
            ly = p1[1] + math.sin(ang) * rad
            lz = p1[2] + rng.uniform(-0.08, 0.14)
            rx = rng.uniform(0.075, 0.135)
            ry = rng.uniform(0.070, 0.125)
            rz = rng.uniform(0.042, 0.082)
            m_leaf = mat_leaf_a if (k + rng.randint(0, 1)) % 2 == 0 else mat_leaf_b
            add_icosphere_cluster(bm, (lx, ly, lz), rx, ry, rz, mat_idx=m_leaf, seed=seed + k * 13 + int(rad * 100), subdiv=2)


def apply_triplanar_uvs(bm: bmesh.types.BMesh, uv_scale: float = 1.6):
    """Assigns clean metric box-projected UVs to every polygon loop so PBR image textures tile crisply."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


def finalize_and_export(
    name: str,
    bm: bmesh.types.BMesh,
    mats: list,
    out_dir: Path,
    smooth_mats: Tuple[int, ...] = (),
    skip_split_mats: Tuple[int, ...] = (),
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    apply_triplanar_uvs(bm, uv_scale=1.6)
    # Split edges sharper than 34 degrees BEFORE smooth shading so cylindrical tanks,
    # car cabins, and domes look sleek and sharp without ballooned normal gradients,
    # while skipping split on organic foliage canopies so leaf volumes stay smooth!
    sharp_edges = [
        e for e in bm.edges
        if len(e.link_faces) == 2
        and e.calc_face_angle(0.0) > math.radians(34.0)
        and not any(f.material_index in skip_split_mats for f in e.link_faces)
    ]
    if sharp_edges:
        bmesh.ops.split_edges(bm, edges=sharp_edges)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True if not smooth_mats else (p.material_index in smooth_mats)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    out_path = out_dir / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=86,
        export_apply=True,
    )
    print(f"Exported {out_path.name} ({len(mesh.polygons)} polys)")
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
