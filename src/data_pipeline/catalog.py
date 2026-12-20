"""Provenance-aware dataset catalog & documentation generator for CASCADETWIN."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

ProvenanceCategory = Literal[
    "REAL_WORLD_OBSERVATIONS",
    "REAL_WORLD_GEOGRAPHIC_DATA",
    "PUBLIC_BENCHMARK_DATA",
    "RESEARCH_DATA",
    "SYNTHETIC_DATA",
    "DERIVED_DATA",
    "SIMULATION_GENERATED_LABELS",
]


@dataclass
class DatasetEntry:
    dataset_id: str
    exact_name: str
    category: ProvenanceCategory
    source: str
    download_url: str
    publisher: str
    license: str
    download_date: str
    geographic_coverage: str
    temporal_coverage: str
    resolution: str
    units: str
    file_format: str
    local_path: str
    file_size_bytes: int
    sha256: str
    description: str
    quality_limitations: str
    processing_history: str
    intended_use: str
    record_count: Optional[int] = None
    crs: Optional[str] = None
    bounds: Optional[List[float]] = None
    extra_metadata: Dict[str, Any] = field(default_factory=dict)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def utc_date_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class DatasetCatalogManager:
    """Manages persistent dataset manifests and generates Markdown documentation."""

    def __init__(self, project_root: Path, shard_name: Optional[str] = None):
        self.project_root = Path(project_root).resolve()
        self.manifests_dir = self.project_root / "data" / "manifests"
        self.manifest_path = self.manifests_dir / (f"catalog_{shard_name}.json" if shard_name else "dataset_catalog.json")
        self.doc_path = self.project_root / "data" / "documentation" / "DATASET_CATALOG.md"
        self.manifests_dir.mkdir(parents=True, exist_ok=True)
        self.doc_path.parent.mkdir(parents=True, exist_ok=True)
        self._entries: Dict[str, DatasetEntry] = {}
        self.load()

    def load(self) -> None:
        if self.manifest_path.exists():
            raw = json.loads(self.manifest_path.read_text(encoding="utf-8"))
            for item in raw.get("datasets", []):
                entry = DatasetEntry(**item)
                self._entries[entry.dataset_id] = entry

    def merge_shards(self) -> Dict[str, Any]:
        """Merge all catalog_*.json shard files into the main dataset_catalog.json."""
        for shard_file in sorted(self.manifests_dir.glob("catalog_*.json")):
            raw = json.loads(shard_file.read_text(encoding="utf-8"))
            for item in raw.get("datasets", []):
                entry = DatasetEntry(**item)
                self._entries[entry.dataset_id] = entry
        return self.save()

    def register(self, entry: DatasetEntry) -> None:
        self._entries[entry.dataset_id] = entry

    def list_entries(self) -> List[DatasetEntry]:
        return sorted(self._entries.values(), key=lambda e: (e.category, e.dataset_id))

    def save(self) -> Dict[str, Any]:
        entries = self.list_entries()
        by_cat: Dict[str, int] = {}
        total_bytes = 0
        for e in entries:
            by_cat[e.category] = by_cat.get(e.category, 0) + 1
            total_bytes += int(e.file_size_bytes or 0)

        payload = {
            "project": "S.A.R.A.T.H.I — CASCADETWIN",
            "updated_at": utc_date_iso(),
            "dataset_count": len(entries),
            "total_size_mb": round(total_bytes / (1024 * 1024), 2),
            "category_counts": by_cat,
            "datasets": [asdict(e) for e in entries],
        }
        self.manifest_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        self._write_markdown(payload)
        return payload

    def _write_markdown(self, payload: Dict[str, Any]) -> None:
        lines = [
            "# CASCADETWIN Dataset Library & Provenance Catalog",
            "",
            f"- **Updated:** {payload['updated_at']}",
            f"- **Total Cataloged Datasets:** {payload['dataset_count']}",
            f"- **Total Storage Footprint:** {payload['total_size_mb']} MB",
            "",
            "## Provenance Classification Summary",
            "",
            "| Category | Count |",
            "|---|---|",
        ]
        for cat, cnt in sorted(payload["category_counts"].items()):
            lines.append(f"| `{cat}` | {cnt} |")

        lines.extend(["", "## Detailed Dataset Records", ""])
        for ds in payload["datasets"]:
            size_mb = round((ds["file_size_bytes"] or 0) / (1024 * 1024), 3)
            lines.extend([
                f"### {ds['exact_name']} (`{ds['dataset_id']}`)",
                "",
                f"- **Classification:** `{ds['category']}`",
                f"- **Source / Publisher:** {ds['source']} ({ds['publisher']})",
                f"- **URL:** {ds['download_url']}",
                f"- **License:** {ds['license']}",
                f"- **Download Date:** {ds['download_date']}",
                f"- **Geographic Coverage:** {ds['geographic_coverage']}",
                f"- **Temporal Coverage:** {ds['temporal_coverage']}",
                f"- **Resolution / Units:** {ds['resolution']} | {ds['units']}",
                f"- **Format / Path:** `{ds['file_format']}` — `{ds['local_path']}` ({size_mb} MB)",
                f"- **SHA-256:** `{ds['sha256']}`",
                f"- **Records / CRS:** {ds.get('record_count')} | {ds.get('crs')}",
                f"- **Description:** {ds['description']}",
                f"- **Quality & Limitations:** {ds['quality_limitations']}",
                f"- **Processing History:** {ds['processing_history']}",
                f"- **Intended Use in CASCADETWIN:** {ds['intended_use']}",
                "",
            ])
        self.doc_path.write_text("\n".join(lines), encoding="utf-8")
