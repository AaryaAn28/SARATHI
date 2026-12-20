"""Headless Blender 4.5 RTX City Studio Renderer Integration for S.A.R.A.T.H.I — CASCADETWIN."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from cascadetwin.runtime import LocalRuntimeStore

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BLENDER_WORKER = PROJECT_ROOT / "src" / "blender_scripts" / "render_city_studio.py"
MODELS_LIB_DIR = PROJECT_ROOT / "web" / "public" / "assets" / "models"


def discover_blender_executable() -> Optional[Path]:
    env_p = os.environ.get("CASCADETWIN_BLENDER_EXE", "").strip()
    if env_p and Path(env_p).is_file():
        return Path(env_p)
    which_hit = shutil.which("blender")
    if which_hit and Path(which_hit).is_file():
        return Path(which_hit)

    candidates: List[Path] = []
    local_prog = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Blender"
    if local_prog.exists():
        candidates.extend(sorted(local_prog.glob("*/blender.exe"), reverse=True))
    prog_files = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Blender Foundation"
    if prog_files.exists():
        candidates.extend(sorted(prog_files.glob("Blender*/blender.exe"), reverse=True))
    for cand in candidates:
        if cand.exists() and cand.is_file():
            return cand
    return None


def probe_blender_capabilities() -> Dict[str, Any]:
    exe = discover_blender_executable()
    if not exe:
        return {"available": False, "engine_detected": False, "version": None, "gpu_backends": {}}

    version_str = "Blender 4.x"
    try:
        out = subprocess.check_output([str(exe), "--version"], stderr=subprocess.STDOUT, text=True, timeout=15)
        version_str = next((ln.strip() for ln in out.splitlines() if ln.strip()), version_str)
    except Exception as exc:
        return {"available": False, "engine_detected": False, "error": str(exc), "gpu_backends": {}}

    probe_expr = (
        "import bpy, json; p=bpy.context.preferences.addons['cycles'].preferences; out={}; "
        "[ (setattr(p,'compute_device_type',t), p.get_devices(), "
        "out.update({t:[d.name for d in p.devices if d.type==t]})) for t in ('OPTIX','CUDA') ]; "
        "print('DEVJSON:' + json.dumps({k:v for k,v in out.items() if v}))"
    )
    gpus: Dict[str, List[str]] = {}
    try:
        p_out = subprocess.check_output(
            [str(exe), "--background", "--factory-startup", "--python-expr", probe_expr],
            stderr=subprocess.STDOUT,
            text=True,
            timeout=25,
        )
        for ln in p_out.splitlines():
            if ln.startswith("DEVJSON:"):
                gpus = json.loads(ln.split("DEVJSON:", 1)[1])
    except Exception:
        pass

    return {
        "available": True,
        "engine_detected": True,
        "engine_brand": "Krypton 3D Engine (RTX OptiX)",
        "version": f"Krypton 3D ({version_str.replace('Blender ', 'Krypton Core ')})",
        "gpu_backends": gpus,
        "worker_present": BLENDER_WORKER.exists(),
        "assets_glb_count": len(list(MODELS_LIB_DIR.glob("*.glb"))) if MODELS_LIB_DIR.exists() else 0,
    }


def render_city_in_blender(
    *,
    store: LocalRuntimeStore,
    twin: Dict[str, Any],
    simulation: Dict[str, Any],
    flood_water_level_m: float,
    optimization: Optional[Dict[str, Any]] = None,
    render_engine: str = "CYCLES",
    samples: int = 24,
    render_animation: bool = False,
    animation_frames: int = 60,
    render_all_states: bool = True,
    timeout_s: Optional[int] = None,
) -> Dict[str, Any]:
    exe = discover_blender_executable()
    if not exe:
        raise RuntimeError("Blender 4.x executable not found on this machine.")
    if not BLENDER_WORKER.exists():
        raise FileNotFoundError(f"Missing Blender worker: {BLENDER_WORKER}")

    t0 = time.time()
    work_dir = store.runtime_dir / "blender_work" / f"city_{uuid.uuid4().hex[:10]}"
    out_dir = work_dir / "outputs"
    work_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    manifest = {
        "twin": twin,
        "simulation": simulation,
        "optimization": optimization or {},
        "flood_water_level_m": float(flood_water_level_m),
        "models_dir": str(MODELS_LIB_DIR),
        "render_engine": render_engine,
        "samples": int(samples),
        "resolution": [1280, 720],
        "render_animation": bool(render_animation),
        "animation_frames": int(animation_frames),
        "render_all_states": bool(render_all_states),
        "output_dir": str(out_dir),
    }
    mpath = work_dir / "city_manifest.json"
    mpath.write_text(json.dumps(manifest), encoding="utf-8")

    cmd = [
        str(exe),
        "--background",
        "--factory-startup",
        "--python",
        str(BLENDER_WORKER),
        "--",
        "--manifest",
        str(mpath),
    ]
    wait_s = int(timeout_s) if timeout_s else (180 if render_animation else 120)
    try:
        res = subprocess.run(cmd, cwd=str(work_dir), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=wait_s)
    except subprocess.TimeoutExpired:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise RuntimeError(f"Blender render timed out after {wait_s}s.")
    if res.returncode != 0:
        shutil.rmtree(work_dir, ignore_errors=True)
        raise RuntimeError(f"Blender render failed (code {res.returncode}): {res.stdout[-500:]}")

    rfile = out_dir / "blender_result.json"
    if not rfile.exists():
        shutil.rmtree(work_dir, ignore_errors=True)
        raise RuntimeError("Blender finished without blender_result.json.")
    summary = json.loads(rfile.read_text(encoding="utf-8"))

    renders_out = []
    for item in summary.get("renders", []):
        p = Path(item["path"])
        if p.exists():
            uri, digest = store.put_blob(p.read_bytes(), ".png")
            renders_out.append({
                "view_key": item["view_key"],
                "label": item["label"],
                "sha256": digest,
                "url": f"/api/v1/exports/blob/{uri}",
            })

    blend_uri = None
    if Path(summary.get("blend_path", "")).exists():
        b_uri, _ = store.put_blob(Path(summary["blend_path"]).read_bytes(), ".blend")
        blend_uri = b_uri

    glb_uri = None
    if Path(summary.get("glb_path", "")).exists():
        g_uri, _ = store.put_blob(Path(summary["glb_path"]).read_bytes(), ".glb")
        glb_uri = g_uri

    mp4_uri = None
    mp4_src = summary.get("animation_mp4_path") or ""
    if mp4_src and Path(mp4_src).exists():
        m_uri, _ = store.put_blob(Path(mp4_src).read_bytes(), ".mp4")
        mp4_uri = m_uri

    state_renders_out = []
    for sitem in summary.get("state_sequence_renders", []):
        sp = Path(sitem["path"])
        if sp.exists():
            s_uri, s_dig = store.put_blob(sp.read_bytes(), ".png")
            state_renders_out.append({
                "state_id": sitem.get("state_id"),
                "key": sitem.get("key"),
                "label": sitem.get("label"),
                "description": sitem.get("description"),
                "sha256": s_dig,
                "url": f"/api/v1/exports/blob/{s_uri}",
            })

    shutil.rmtree(work_dir, ignore_errors=True)
    return {
        "backend": summary.get("backend"),
        "gpu_devices": summary.get("gpu_devices", []),
        "animation_engine": summary.get("animation_engine"),
        "elapsed_s": round(time.time() - t0, 2),
        "renders": renders_out,
        "state_sequence_renders": state_renders_out,
        "animation_url": f"/api/v1/exports/blob/{mp4_uri}" if mp4_uri else None,
        "animation_frames": int(summary.get("animation_frames", 0)) if mp4_uri else 0,
        "blend_uri": blend_uri,
        "blend_download_url": f"/api/v1/exports/blob/{blend_uri}" if blend_uri else None,
        "glb_download_url": f"/api/v1/exports/blob/{glb_uri}" if glb_uri else None,
    }
