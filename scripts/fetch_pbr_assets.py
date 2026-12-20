"""Download CC0 real-world Poly Haven HDRI skies & scanned 1K PBR textures + synthesize lane-marked asphalt and window parallax maps."""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path
from typing import Dict, Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = Path(__file__).resolve().parents[1]
TEX_ROOT = PROJECT_ROOT / "data" / "textures"
HDRI_DIR = TEX_ROOT / "hdri"
PBR_DIR = TEX_ROOT / "pbr"
WEB_TEX_DIR = PROJECT_ROOT / "web" / "public" / "assets" / "textures"

HDRI_ASSETS = [
    "kloppenheim_06_puresky",
    "kloofendal_48d_partly_cloudy_puresky",
]

PBR_ASSETS = [
    "asphalt_02",
    "concrete_floor_02",
    "aerial_grass_rock",
    "leafy_grass",
    "rock_ground_02",
    "coast_sand_rocks_02",
    "red_brick_03",
    "plastered_wall",
    "corrugated_iron",
    "rust_coarse_01",
]


def _fetch_json(url: str) -> Dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 CASCADETWIN-PBR"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _download_file(url: str, dst: Path) -> None:
    if dst.exists() and dst.stat().st_size > 10_000:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 CASCADETWIN-PBR"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        dst.write_bytes(resp.read())


def _pick_map_entry(entry: Dict[str, Any], prefer_res: str = "1k", prefer_ext_order: tuple[str, ...] = ("jpg", "png", "exr")) -> Dict[str, Any] | None:
    node = entry.get(prefer_res) or entry.get("2k") or entry.get("1k")
    if not isinstance(node, dict):
        return None
    for ext in prefer_ext_order:
        if ext in node and isinstance(node[ext], dict) and node[ext].get("url"):
            return {"ext": ext, **node[ext]}
    return None


def build_synthesized_city_maps() -> None:
    """Create crisp road-marked asphalt, multi-pane window facade interior, and leaf cluster cards from real base maps."""
    WEB_TEX_DIR.mkdir(parents=True, exist_ok=True)
    PBR_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Asphalt Road Albedo with crisp highway dashed white centerline, double yellow barrier & subtle tire wear
    base_asp = PBR_DIR / "asphalt_02" / "diffuse.jpg"
    if base_asp.exists():
        img = Image.open(base_asp).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
        arr = np.asarray(img, dtype=np.float32)
        # Slight damp darkening along wheel tracks (x ~ 0.30 and x ~ 0.70 across road width)
        xs = np.linspace(0.0, 1.0, 1024)[None, :]
        track_a = np.exp(-((xs - 0.30) ** 2) / 0.0045)
        track_b = np.exp(-((xs - 0.70) ** 2) / 0.0045)
        wet_darken = 1.0 - 0.24 * np.clip(track_a + track_b, 0.0, 1.0)
        arr = np.clip(arr * wet_darken[:, :, None], 0, 255).astype(np.uint8)
        lane_img = Image.fromarray(arr)
        dr = ImageDraw.Draw(lane_img)
        # Edge solid off-white shoulders
        dr.rectangle([42, 0, 62, 1024], fill=(214, 212, 202))
        dr.rectangle([962, 0, 982, 1024], fill=(214, 212, 202))
        # Subtle dashed center lane dividers
        for y0 in range(32, 1024, 192):
            dr.rectangle([502, y0, 522, min(1024, y0 + 108)], fill=(230, 195, 86))
        # Light asphalt wear noise blend back so lines look painted onto mineral grit
        painted = np.asarray(lane_img, dtype=np.float32) * 0.86 + arr.astype(np.float32) * 0.14
        out_lane = Image.fromarray(np.clip(painted, 0, 255).astype(np.uint8))
        out_lane.save(PBR_DIR / "asphalt_02" / "road_marked_diffuse.jpg", quality=92)
        out_lane.resize((512, 512), Image.Resampling.LANCZOS).save(WEB_TEX_DIR / "road_marked_diffuse.jpg", quality=88)

    # 2. Architectural Room Interior Atlas (Warm lit offices, cool monitors, shaded blinds, dark empty bays)
    w, h = 1024, 1024
    rooms_alb = Image.new("RGB", (w, h), (18, 24, 30))
    rooms_ems = Image.new("RGB", (w, h), (0, 0, 0))
    d_alb = ImageDraw.Draw(rooms_alb)
    d_ems = ImageDraw.Draw(rooms_ems)
    rng = np.random.default_rng(42)
    cols, rows = 8, 8
    cw, ch = w // cols, h // rows
    for ry in range(rows):
        for cx in range(cols):
            x0, y0 = cx * cw, ry * ch
            lit_prob = float(rng.random())
            # Window recessed anodized sill & mullion inset
            d_alb.rectangle([x0 + 4, y0 + 4, x0 + cw - 4, y0 + ch - 4], fill=(20, 26, 32))
            if lit_prob < 0.28:
                # Warm tungsten residential/lobby office
                warm = (int(rng.integers(210, 248)), int(rng.integers(170, 210)), int(rng.integers(108, 152)))
                d_alb.rectangle([x0 + 8, y0 + 8, x0 + cw - 8, y0 + ch - 8], fill=warm)
                d_ems.rectangle([x0 + 10, y0 + 10, x0 + cw - 10, y0 + int(ch * 0.65)], fill=warm)
                # Venetian blind slats across top 35%
                for sy in range(y0 + 8, y0 + int(ch * 0.42), 8):
                    d_alb.line([x0 + 8, sy, x0 + cw - 8, sy], fill=(38, 34, 30), width=2)
                    d_ems.line([x0 + 8, sy, x0 + cw - 8, sy], fill=(15, 12, 10), width=3)
            elif lit_prob < 0.42:
                # Cool fluorescent office bay
                cool = (int(rng.integers(155, 195)), int(rng.integers(190, 224)), int(rng.integers(215, 245)))
                d_alb.rectangle([x0 + 8, y0 + 8, x0 + cw - 8, y0 + ch - 8], fill=cool)
                d_ems.rectangle([x0 + 12, y0 + 10, x0 + cw - 12, y0 + int(ch * 0.48)], fill=(120, 145, 170))
            else:
                # Unlit dark glass interior reflecting sky with faint desk/curtain silhouette
                dark_int = (int(rng.integers(16, 34)), int(rng.integers(24, 42)), int(rng.integers(32, 54)))
                d_alb.rectangle([x0 + 8, y0 + 8, x0 + cw - 8, y0 + ch - 8], fill=dark_int)
                if float(rng.random()) < 0.5:
                    # Partial curtain silhouette
                    d_alb.rectangle([x0 + 8, y0 + 8, x0 + int(cw * 0.5), y0 + ch - 8], fill=(28, 36, 46))
    rooms_ems = rooms_ems.filter(ImageFilter.GaussianBlur(radius=2.5))
    interior_dir = PBR_DIR / "window_interiors"
    interior_dir.mkdir(parents=True, exist_ok=True)
    rooms_alb.save(interior_dir / "interior_albedo.jpg", quality=92)
    rooms_ems.save(interior_dir / "interior_emissive.jpg", quality=90)
    rooms_alb.resize((512, 512), Image.Resampling.LANCZOS).save(WEB_TEX_DIR / "interior_albedo.jpg", quality=88)
    rooms_ems.resize((512, 512), Image.Resampling.LANCZOS).save(WEB_TEX_DIR / "interior_emissive.jpg", quality=86)

    # 3. Copy key 512px WebGL maps into web/public/assets/textures/ for Three.js PBR shaders
    web_copy_specs = [
        ("asphalt_02", "nor_gl.png", "asphalt_normal.png"),
        ("asphalt_02", "rough.jpg", "asphalt_rough.jpg"),
        ("concrete_floor_02", "diffuse.jpg", "concrete_diffuse.jpg"),
        ("concrete_floor_02", "nor_gl.png", "concrete_normal.png"),
        ("aerial_grass_rock", "diffuse.jpg", "terrain_grass_diffuse.jpg"),
        ("aerial_grass_rock", "nor_gl.png", "terrain_grass_normal.png"),
        ("coast_sand_rocks_02", "diffuse.jpg", "terrain_mud_diffuse.jpg"),
        ("red_brick_03", "diffuse.jpg", "brick_diffuse.jpg"),
        ("plastered_wall", "diffuse.jpg", "plaster_diffuse.jpg"),
    ]
    for src_pack, src_file, dst_name in web_copy_specs:
        src = PBR_DIR / src_pack / src_file
        if not src.exists():
            continue
        im = Image.open(src)
        if im.width > 512:
            im = im.resize((512, 512), Image.Resampling.LANCZOS)
        dst = WEB_TEX_DIR / dst_name
        if dst_name.endswith(".jpg"):
            im.convert("RGB").save(dst, quality=86)
        else:
            im.save(dst)

    # 4. Pre-tinted Direct Albedo variants so Blender GLTF-2.0 exporter preserves 100% of PBR textures without Mix nodes!
    tinted_specs = [
        ("asphalt_02", "diffuse.jpg", "tint_plinth.jpg", (0.65, 0.68, 0.72)),
        ("asphalt_02", "diffuse.jpg", "tint_apron.jpg", (0.52, 0.55, 0.60)),
        ("plastered_wall", "diffuse.jpg", "tint_sandstone.jpg", (0.86, 0.78, 0.65)),
        ("plastered_wall", "diffuse.jpg", "tint_clinical.jpg", (0.95, 0.97, 1.0)),
        ("red_brick_03", "diffuse.jpg", "tint_brick.jpg", (0.96, 0.88, 0.82)),
        ("concrete_floor_02", "diffuse.jpg", "tint_precast.jpg", (0.84, 0.86, 0.90)),
        ("corrugated_iron", "diffuse.jpg", "tint_alum_dark.jpg", (0.28, 0.32, 0.38)),
        ("corrugated_iron", "diffuse.jpg", "tint_steel.jpg", (0.74, 0.78, 0.84)),
        ("leafy_grass", "diffuse.jpg", "tint_leaf_emerald.jpg", (0.52, 0.80, 0.42)),
        ("leafy_grass", "diffuse.jpg", "tint_leaf_olive.jpg", (0.72, 0.86, 0.46)),
        ("rock_ground_02", "diffuse.jpg", "tint_bark.jpg", (0.52, 0.38, 0.25)),
        ("window_interiors", "interior_albedo.jpg", "tint_glass_cool.jpg", (0.78, 0.92, 1.0)),
        ("window_interiors", "interior_albedo.jpg", "tint_glass_warm.jpg", (1.0, 0.90, 0.74)),
    ]
    tinted_dir = PBR_DIR / "_tinted"
    tinted_dir.mkdir(parents=True, exist_ok=True)
    for pack, src_f, out_f, rgb_mul in tinted_specs:
        src = PBR_DIR / pack / src_f
        if not src.exists():
            continue
        im = Image.open(src).convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
        arr = np.asarray(im, dtype=np.float32)
        if pack in ("concrete_floor_02", "plastered_wall"):
            # Lift dark photogrammetry shadows softly so precast concrete & limestone read clean & architectural
            arr = arr * 0.58 + 102.0
        arr = arr * np.array(rgb_mul, dtype=np.float32)[None, None, :]
        Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(tinted_dir / out_f, quality=88)


def main() -> None:
    manifest: Dict[str, Any] = {"license": "CC0 (Poly Haven) + S.A.R.A.T.H.I Derived Maps", "hdri": {}, "pbr": {}}

    for name in HDRI_ASSETS:
        info = _fetch_json(f"https://api.polyhaven.com/files/{name}")
        hd = _pick_map_entry(info.get("hdri", {}), prefer_res="2k", prefer_ext_order=("exr", "hdr"))
        if hd:
            dst = HDRI_DIR / f"{name}_2k.{hd['ext']}"
            print(f"Downloading HDRI {name} -> {dst.name}...")
            _download_file(hd["url"], dst)
            manifest["hdri"][name] = {"url": hd["url"], "local_rel": str(dst.relative_to(PROJECT_ROOT)), "res": "2k"}
        # Also download lightweight tonemapped JPG for Three.js WebGL environment background/reflections
        tm = info.get("tonemapped", {})
        if isinstance(tm, dict) and tm.get("url"):
            tm_dst = WEB_TEX_DIR / f"{name}_env.jpg"
            _download_file(tm["url"], tm_dst)
            im = Image.open(tm_dst).convert("RGB")
            if im.width > 1024:
                im = im.resize((1024, 512), Image.Resampling.LANCZOS)
                im.save(tm_dst, quality=88)

    for name in PBR_ASSETS:
        info = _fetch_json(f"https://api.polyhaven.com/files/{name}")
        pack_record: Dict[str, Any] = {}
        for channel, out_base in (("Diffuse", "diffuse"), ("nor_gl", "nor_gl"), ("Rough", "rough"), ("AO", "ao")):
            if channel not in info:
                continue
            ext_order = ("png", "jpg") if channel == "nor_gl" else ("jpg", "png")
            item = _pick_map_entry(info[channel], prefer_res="1k", prefer_ext_order=ext_order)
            if not item:
                continue
            ext = item["ext"]
            dst = PBR_DIR / name / f"{out_base}.{ext}"
            print(f"  {name}/{out_base}.{ext} <- {item['url']}")
            _download_file(item["url"], dst)
            pack_record[channel] = str(dst.relative_to(PROJECT_ROOT))
        manifest["pbr"][name] = pack_record

    build_synthesized_city_maps()
    TEX_ROOT.mkdir(parents=True, exist_ok=True)
    (TEX_ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("Finished fetching & building PBR texture suite cleanly!")


if __name__ == "__main__":
    main()
