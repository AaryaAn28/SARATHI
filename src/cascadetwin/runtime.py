"""Persistent SQLite metadata & SHA-256 content-addressed blob runtime store for CASCADETWIN."""

from __future__ import annotations

import hashlib
import inspect
import json
import os
import sqlite3
import threading
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Iterator


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class LocalRuntimeStore:
    """SQLite metadata plus immutable, SHA-256-addressed local blobs."""

    def __init__(self, root: Path):
        self.root = Path(root).resolve()
        self.runtime_dir = self.root / ".cascadetwin_runtime"
        self.blob_dir = self.runtime_dir / "blobs"
        self.db_path = self.runtime_dir / "metadata.sqlite3"
        self._lock = threading.RLock()
        self.runtime_dir.mkdir(parents=True, exist_ok=True)
        self.blob_dir.mkdir(parents=True, exist_ok=True)
        with self._connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS records (
                    kind TEXT NOT NULL, record_id TEXT NOT NULL, payload TEXT NOT NULL,
                    created_at TEXT NOT NULL, PRIMARY KEY(kind, record_id)
                );
                CREATE TABLE IF NOT EXISTS provenance (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT, scope_id TEXT NOT NULL,
                    event_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS jobs (
                    job_id TEXT PRIMARY KEY, job_type TEXT NOT NULL, status TEXT NOT NULL,
                    progress REAL NOT NULL, step TEXT NOT NULL, payload TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
            """)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self.db_path, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    def put_record(self, kind: str, record_id: str, payload: dict[str, Any]) -> None:
        encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        with self._lock, self._connect() as db:
            db.execute(
                "INSERT INTO records(kind,record_id,payload,created_at) VALUES(?,?,?,?) "
                "ON CONFLICT(kind,record_id) DO UPDATE SET payload=excluded.payload",
                (kind, record_id, encoded, utc_now()),
            )

    def get_record(self, kind: str, record_id: str) -> dict[str, Any] | None:
        with self._connect() as db:
            row = db.execute("SELECT payload FROM records WHERE kind=? AND record_id=?", (kind, record_id)).fetchone()
        return json.loads(row["payload"]) if row else None

    def list_records(self, kind: str) -> list[dict[str, Any]]:
        with self._connect() as db:
            rows = db.execute("SELECT payload FROM records WHERE kind=? ORDER BY created_at DESC", (kind,)).fetchall()
        return [json.loads(row["payload"]) for row in rows]

    def delete_record(self, kind: str, record_id: str) -> bool:
        with self._lock, self._connect() as db:
            cur = db.execute("DELETE FROM records WHERE kind=? AND record_id=?", (kind, record_id))
        return cur.rowcount > 0

    def put_blob(self, payload: bytes, suffix: str = ".bin") -> tuple[str, str]:
        digest = hashlib.sha256(payload).hexdigest()
        suffix = suffix if suffix and len(suffix) <= 12 and suffix.startswith(".") else ".bin"
        path = self.blob_dir / digest[:2] / f"{digest}{suffix}"
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            temp = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
            temp.write_bytes(payload)
            try:
                os.replace(temp, path)
            finally:
                temp.unlink(missing_ok=True)
        return path.relative_to(self.runtime_dir).as_posix(), digest

    def resolve_blob_path(self, blob_uri: str) -> Path:
        candidate = (self.runtime_dir / blob_uri).resolve()
        candidate.relative_to(self.runtime_dir.resolve())
        return candidate

    def get_blob(self, blob_uri: str) -> bytes:
        path = self.resolve_blob_path(blob_uri)
        if not path.exists() or not path.is_file():
            raise FileNotFoundError(f"Blob not found: {blob_uri}")
        return path.read_bytes()

    def append_provenance(self, scope_id: str, action: str, actor: str, details: dict[str, Any]) -> dict[str, Any]:
        event = {
            "event_id": f"evt_{uuid.uuid4().hex[:12]}",
            "scope_id": scope_id,
            "action": action,
            "actor": actor,
            "timestamp": utc_now(),
            "details": details,
        }
        encoded = json.dumps(event, sort_keys=True, separators=(",", ":"))
        with self._lock, self._connect() as db:
            db.execute(
                "INSERT INTO provenance(scope_id,event_id,payload) VALUES(?,?,?)",
                (scope_id, event["event_id"], encoded),
            )
        return event

    def list_provenance(self, scope_id: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as db:
            if scope_id:
                rows = db.execute("SELECT payload FROM provenance WHERE scope_id=? ORDER BY seq DESC LIMIT 100", (scope_id,)).fetchall()
            else:
                rows = db.execute("SELECT payload FROM provenance ORDER BY seq DESC LIMIT 100").fetchall()
        return [json.loads(r["payload"]) for r in rows]

    def put_job(self, job: dict[str, Any]) -> None:
        with self._lock, self._connect() as db:
            db.execute(
                "INSERT INTO jobs(job_id,job_type,status,progress,step,payload,updated_at) VALUES(?,?,?,?,?,?,?) "
                "ON CONFLICT(job_id) DO UPDATE SET status=excluded.status, progress=excluded.progress, "
                "step=excluded.step, payload=excluded.payload, updated_at=excluded.updated_at",
                (
                    job["job_id"],
                    job["job_type"],
                    job["status"],
                    float(job.get("progress_pct", 0.0)),
                    str(job.get("current_step", "")),
                    json.dumps(job, sort_keys=True, separators=(",", ":")),
                    utc_now(),
                ),
            )

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        with self._connect() as db:
            row = db.execute("SELECT payload FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        return json.loads(row["payload"]) if row else None

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._connect() as db:
            rows = db.execute("SELECT payload FROM jobs ORDER BY updated_at DESC LIMIT 50").fetchall()
        return [json.loads(r["payload"]) for r in rows]


class InProcessJobQueue:
    """Async background executor with persisted progress updates."""

    def __init__(self, store: LocalRuntimeStore, max_workers: int = 2):
        self.store = store
        self._pool = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="cascadetwin-job")
        self._futures: dict[str, Future] = {}

    def submit(self, job_type: str, title: str, fn: Callable[..., dict[str, Any]]) -> dict[str, Any]:
        job_id = f"job_{uuid.uuid4().hex[:10]}"
        job = {
            "job_id": job_id,
            "job_type": job_type,
            "title": title,
            "status": "QUEUED",
            "progress_pct": 5.0,
            "current_step": "Queued for execution...",
            "created_at": utc_now(),
            "result": None,
            "error_message": None,
        }
        self.store.put_job(job)

        def report(pct: float, step: str) -> None:
            cur = self.store.get_job(job_id) or job
            cur["status"] = "RUNNING"
            cur["progress_pct"] = round(float(pct), 1)
            cur["current_step"] = step
            self.store.put_job(cur)

        def runner() -> None:
            report(12.0, "Initializing engine...")
            try:
                sig = inspect.signature(fn)
                res = fn(report) if len(sig.parameters) > 0 else fn()
                cur = self.store.get_job(job_id) or job
                cur["status"] = "COMPLETED"
                cur["progress_pct"] = 100.0
                cur["current_step"] = "Completed"
                cur["result"] = res
                self.store.put_job(cur)
            except Exception as exc:
                cur = self.store.get_job(job_id) or job
                cur["status"] = "FAILED"
                cur["current_step"] = str(exc)
                cur["error_message"] = str(exc)
                self.store.put_job(cur)

        self._futures[job_id] = self._pool.submit(runner)
        return job
