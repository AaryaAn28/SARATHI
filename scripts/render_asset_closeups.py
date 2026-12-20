#!/usr/bin/env python3
"""Renders close-up Cycles RTX studio inspection plates of all 20 S.A.R.A.T.H.I Blender GLBs."""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--models", required=True)
    p.add_argument("--out", required=True)
    return p.parse_args(argv)


def setup_studio_cycles(samples: int = 32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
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
                break
        except Exception:
            continue
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 900
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass

    # Studio World with Real CC0 2K EXR Sky HDRI
    w = bpy.data.worlds.new("StudioWorld")
    scene.world = w
    w.use_nodes = True
    wn = w.node_tree.nodes
    wl = w.node_tree.links
    wn.clear()
    out_w = wn.new("ShaderNodeOutputWorld")
    bg = wn.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.72
    hdri_path = Path(__file__).resolve().parents[1] / "data" / "textures" / "hdri" / "kloppenheim_06_puresky_2k.exr"
    if hdri_path.exists():
        env = wn.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdri_path))
        wl.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (0.04, 0.05, 0.08, 1.0)
    wl.new(bg.outputs["Background"], out_w.inputs["Surface"])

    # Studio Three-Point Golden + Cool Fill Lighting
    key = bpy.data.lights.new("KeySun", type="SUN")
    key.energy = 3.2
    key.color = (1.0, 0.88, 0.72)
    key_o = bpy.data.objects.new("KeySun", key)
    key_o.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(42)), "XYZ")
    bpy.context.collection.objects.link(key_o)

    rim = bpy.data.lights.new("RimLight", type="AREA")
    rim.energy = 600.0
    rim.size = 18.0
    rim.color = (0.58, 0.78, 1.0)
    rim_o = bpy.data.objects.new("RimLight", rim)
    rim_o.location = (-10.0, 10.0, 8.0)
    bpy.context.collection.objects.link(rim_o)

    # Matte Studio Floor
    bpy.ops.mesh.primitive_plane_add(size=120.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    m_fl = bpy.data.materials.new("StudioFloor")
    m_fl.use_nodes = True
    bsdf = m_fl.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.05, 0.055, 0.068, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.25
    fl.data.materials.append(m_fl)
    return scene


def import_and_place(glb_path: Path, loc, scale, rot_z=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    created = [o for o in (set(bpy.data.objects) - before) if o.type == "MESH"]
    if not created:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in created:
        o.select_set(True)
    bpy.context.view_layer.objects.active = created[0]
    if len(created) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = (0, 0, rot_z)
    return obj


def clear_models():
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name != "Plane":
            bpy.data.objects.remove(o, do_unlink=True)


def main():
    args = parse_args()
    models_dir = Path(args.models).resolve()
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = setup_studio_cycles(samples=36)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 42.0
    cam_o = bpy.data.objects.new("Cam", cam_d)
    bpy.context.collection.objects.link(cam_o)
    scene.camera = cam_o
    emp = bpy.data.objects.new("Tgt", None)
    emp.location = (0, 0, 1.4)
    bpy.context.collection.objects.link(emp)
    cns = cam_o.constraints.new(type="TRACK_TO")
    cns.target = emp
    cns.track_axis = "TRACK_NEGATIVE_Z"
    cns.up_axis = "UP_Y"

    plates = [
        (
            "showcase_architecture.png",
            (0.2, -16.2, 6.0),
            (0.2, 0.0, 1.7),
            [
                ("building_residential.glb", (-5.1, 0.3, 0), (2.5, 2.5, 2.9), -0.32),
                ("foliage_tree.glb", (-3.25, -1.25, 0), (2.2, 2.2, 2.6), 0.15),
                ("building_commercial.glb", (-1.7, -0.2, 0), (2.5, 2.5, 4.3), 0.25),
                ("building_civic.glb", (1.7, 0.2, 0), (2.6, 2.6, 2.7), -0.20),
                ("infra_hospital.glb", (5.1, 0.0, 0), (2.7, 2.7, 3.1), 0.22),
            ],
        ),
        (
            "showcase_energy_water.png",
            (0.0, -13.8, 5.6),
            (0.0, 0.0, 1.6),
            [
                ("infra_power_plant.glb", (-5.0, 0.0, 0), (2.9, 2.9, 3.2), 0.3),
                ("infra_substation.glb", (-1.7, 0.0, 0), (2.8, 2.8, 3.0), -0.25),
                ("infra_water_treatment.glb", (1.7, 0.0, 0), (2.8, 2.8, 2.8), 0.2),
                ("infra_water_pump.glb", (4.9, 0.0, 0), (2.8, 2.8, 3.4), -0.3),
            ],
        ),
        (
            "showcase_emergency_bridge_vehicles.png",
            (0.0, -14.8, 5.1),
            (0.0, 0.0, 1.3),
            [
                ("infra_fire_station.glb", (-5.8, 1.3, 0), (2.3, 2.3, 2.6), 0.2),
                ("infra_telecom.glb", (-3.1, 1.6, 0), (2.2, 2.2, 3.6), -0.2),
                ("infra_drainage.glb", (-0.3, 1.3, 0), (2.4, 2.4, 2.5), 0.0),
                ("infra_fuel_depot.glb", (2.6, 1.3, 0), (2.3, 2.3, 2.6), 0.25),
                ("infra_bridge.glb", (5.6, 1.1, 0), (3.4, 3.0, 2.6), -0.28),
                ("vehicle_sedan.glb", (-4.2, -2.2, 0), (1.8, 1.8, 1.8), 0.35),
                ("vehicle_suv.glb", (-2.1, -2.2, 0), (1.8, 1.8, 1.8), 0.35),
                ("vehicle_ambulance.glb", (0.0, -2.2, 0), (2.0, 2.0, 2.0), 0.35),
                ("vehicle_firetruck.glb", (2.2, -2.2, 0), (2.1, 2.1, 2.1), 0.35),
                ("vehicle_bus.glb", (4.5, -2.2, 0), (2.2, 2.2, 2.2), 0.35),
            ],
        ),
    ]

    for fname, cpos, tpos, items in plates:
        clear_models()
        cam_o.location = cpos
        emp.location = tpos
        for glb_name, loc, sc, rz in items:
            import_and_place(models_dir / glb_name, loc, sc, rz)
        scene.render.filepath = str(out_dir / fname)
        bpy.ops.render.render(write_still=True)
        print("Rendered closeup:", out_dir / fname)


if __name__ == "__main__":
    main()
