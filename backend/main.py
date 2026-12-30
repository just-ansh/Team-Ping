"""moments — FastAPI backend (Phase 1: backend only)

Persistent JSON-file storage. No database. Moment schema matches shared/model.js.
CORS configured for local website (http://localhost:8080) and Chrome extension
(chrome-extension://*). Existing website/extension/shared files are NOT modified.
"""

import json
import os
from datetime import datetime, timezone
from typing import Any, List, Optional
from uuid import uuid4

from fastapi import Body, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ValidationError, field_validator

# ---------------------------------------------------------------------------
# Persistent JSON-file storage (no database)
# ---------------------------------------------------------------------------

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
DATA_FILE = os.path.join(DATA_DIR, "moments.json")

ALLOWED_TAGS = (None, "important", "confusing", "clip")


def ensure_data_dir():
    """Create the data directory and initialise the JSON file if missing."""
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump([], f, indent=2)


def read_moments() -> list:
    ensure_data_dir()
    with open(DATA_FILE, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    return data if isinstance(data, list) else []


def write_moments(moments: list):
    ensure_data_dir()
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(moments, f, indent=2, ensure_ascii=False)


# ---------------------------------------------------------------------------
# Pydantic models — schema matches shared/model.js createMoment()
# ---------------------------------------------------------------------------

class MomentBase(BaseModel):
    videoId: str = Field(..., min_length=1, description="YouTube video ID")
    videoTitle: str = Field(default="Untitled video")
    videoUrl: Optional[str] = Field(default=None)
    thumbnail: Optional[str] = Field(default=None)
    timestamp: float = Field(..., ge=0, description="Moment timestamp in seconds")
    note: str = Field(default="")
    tag: Optional[str] = Field(default=None)
    createdAt: Optional[int] = Field(default=None)

    @field_validator("tag")
    @classmethod
    def validate_tag(cls, v):
        if v is not None and v not in ("important", "confusing", "clip"):
            raise ValueError("tag must be one of: important, confusing, clip")
        return v


class MomentCreate(MomentBase):
    id: Optional[str] = Field(default=None)


class Moment(MomentBase):
    id: str
    createdAt: int


class MomentUpdate(BaseModel):
    videoTitle: Optional[str] = Field(default=None)
    videoUrl: Optional[str] = Field(default=None)
    thumbnail: Optional[str] = Field(default=None)
    timestamp: Optional[float] = Field(default=None, ge=0)
    note: Optional[str] = Field(default=None)
    tag: Optional[str] = Field(default=None)

    @field_validator("tag")
    @classmethod
    def validate_tag(cls, v):
        if v is not None and v not in ("important", "confusing", "clip"):
            raise ValueError("tag must be one of: important, confusing, clip")
        return v


class SyncResult(BaseModel):
    total: int
    added: int
    updated: int


class ExportPayload(BaseModel):
    app: str = "moments"
    version: int = 1
    exportedAt: str
    moments: List[Moment]


class ImportResult(BaseModel):
    total: int
    added: int
    skipped: int


def build_moment_entry(
    moment: MomentCreate,
    now: int,
    existing: Optional[dict] = None,
) -> dict:
    """Normalise a create payload into a stored moment, preserving existing metadata."""
    existing = existing or {}
    video_id = moment.videoId
    new_id = moment.id or existing.get("id") or str(uuid4())
    created_at = moment.createdAt
    if created_at is None:
        created_at = existing.get("createdAt")
    if created_at is None:
        created_at = now
    if "thumbnail" in moment.model_fields_set:
        # Explicit null is meaningful (demo moments render an emoji tile).
        thumbnail = moment.thumbnail
    else:
        thumbnail = (
            existing.get("thumbnail")
            or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        )
    return {
        "id": new_id,
        "videoId": video_id,
        "videoTitle": moment.videoTitle or "Untitled video",
        "videoUrl": moment.videoUrl or f"https://www.youtube.com/watch?v={video_id}",
        "thumbnail": thumbnail,
        "timestamp": moment.timestamp,
        "note": moment.note or "",
        "tag": moment.tag,
        "createdAt": created_at,
    }


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------

app = FastAPI(title="Moments API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1):\d+|chrome-extension://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def startup():
    ensure_data_dir()


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    """Health check — useful for verifying the backend is running."""
    return {"status": "ok"}


@app.get("/api/moments", response_model=List[Moment])
def list_moments(
    videoId: Optional[str] = Query(None, description="Filter by YouTube video ID"),
    tag: Optional[str] = Query(None, description="Filter by tag"),
    q: Optional[str] = Query(None, description="Search query (note, title, videoId)"),
):
    """List all moments, with optional filtering by videoId, tag, or search query."""
    moments = read_moments()
    if videoId:
        moments = [m for m in moments if m.get("videoId") == videoId]
    if tag:
        moments = [m for m in moments if m.get("tag") == tag]
    if q:
        q_lower = q.lower()
        moments = [
            m
            for m in moments
            if q_lower in (m.get("note", "") or "").lower()
            or q_lower in (m.get("videoTitle", "") or "").lower()
            or q_lower in (m.get("videoId", "") or "").lower()
        ]
    return moments


@app.post("/api/moments/sync", response_model=SyncResult)
def sync_moments(moments: List[MomentCreate]):
    """Idempotently upsert a batch of moments by id.

    Used by the extension to backfill existing local moments and retry failed
    syncs without running into duplicate-id 409 errors.
    """
    stored = read_moments()
    by_id = {m.get("id"): i for i, m in enumerate(stored) if m.get("id")}
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    added = 0
    updated = 0

    for moment in moments:
        target_id = moment.id
        if target_id and target_id in by_id:
            idx = by_id[target_id]
            stored[idx] = build_moment_entry(moment, now, stored[idx])
            updated += 1
        else:
            entry = build_moment_entry(moment, now)
            by_id[entry["id"]] = len(stored)
            stored.append(entry)
            added += 1

    write_moments(stored)
    return {"total": len(stored), "added": added, "updated": updated}


@app.put("/api/moments", response_model=List[Moment])
def replace_moments(moments: List[MomentCreate]):
    """Replace the whole collection (used by website demo/clear actions)."""
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    stored = []
    by_id = {}
    for moment in moments:
        entry = build_moment_entry(moment, now)
        existing_idx = by_id.get(entry["id"])
        if existing_idx is not None:
            stored[existing_idx] = entry
        else:
            by_id[entry["id"]] = len(stored)
            stored.append(entry)
    write_moments(stored)
    return stored


@app.get("/api/moments/export", response_model=ExportPayload)
def export_moments():
    """Return all stored moments in the portable JSON backup envelope."""
    return {
        "app": "moments",
        "version": 1,
        "exportedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "moments": read_moments(),
    }


@app.post("/api/moments/import", response_model=ImportResult)
def import_moments(payload: Any = Body(...)):
    """Merge an exported JSON array or envelope into the stored collection.

    New ids are added, duplicates already stored are skipped, and invalid
    entries are ignored. Reports the resulting total plus added/skipped counts.
    """
    if isinstance(payload, dict):
        items = payload.get("moments")
    else:
        items = payload
    if not isinstance(items, list):
        raise HTTPException(
            status_code=422,
            detail="Expected a list of moments or an object with a moments list",
        )

    stored = read_moments()
    by_id = {m.get("id"): i for i, m in enumerate(stored) if m.get("id")}
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    added = 0
    skipped = 0
    valid_count = 0

    for raw in items:
        if not isinstance(raw, dict):
            skipped += 1
            continue
        try:
            moment = MomentCreate(**raw)
        except (ValidationError, TypeError):
            skipped += 1
            continue
        valid_count += 1
        if moment.id and moment.id in by_id:
            skipped += 1
            continue
        entry = build_moment_entry(moment, now)
        by_id[entry["id"]] = len(stored)
        stored.append(entry)
        added += 1

    if items and valid_count == 0:
        raise HTTPException(
            status_code=422,
            detail="No valid moments in JSON",
        )
    if added:
        write_moments(stored)
    return {"total": len(stored), "added": added, "skipped": skipped}


@app.get("/api/moments/{moment_id}", response_model=Moment)
def get_moment(moment_id: str):
    """Get a single moment by id."""
    moments = read_moments()
    for m in moments:
        if m.get("id") == moment_id:
            return m
    raise HTTPException(status_code=404, detail=f"Moment {moment_id} not found")


@app.post("/api/moments", response_model=Moment, status_code=201)
def create_moment(moment: MomentCreate):
    """Create a new moment. Generates id and createdAt if not provided."""
    moments = read_moments()
    now = int(datetime.now(timezone.utc).timestamp() * 1000)
    new_id = moment.id or str(uuid4())

    if moment.id and any(m.get("id") == new_id for m in moments):
        raise HTTPException(status_code=409, detail=f"Moment with id {new_id} already exists")

    video_id = moment.videoId
    entry = {
        "id": new_id,
        "videoId": video_id,
        "videoTitle": moment.videoTitle or "Untitled video",
        "videoUrl": moment.videoUrl or f"https://www.youtube.com/watch?v={video_id}",
        "thumbnail": moment.thumbnail or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
        "timestamp": moment.timestamp,
        "note": moment.note or "",
        "tag": moment.tag,
        "createdAt": moment.createdAt or now,
    }
    moments.append(entry)
    write_moments(moments)
    return entry


@app.patch("/api/moments/{moment_id}", response_model=Moment)
def update_moment(moment_id: str, patch: MomentUpdate):
    """Partially update a moment by id. Only provided fields are changed."""
    moments = read_moments()
    for i, m in enumerate(moments):
        if m.get("id") == moment_id:
            update_data = patch.model_dump(exclude_unset=True)
            merged = {**m, **update_data}
            moments[i] = merged
            write_moments(moments)
            return merged
    raise HTTPException(status_code=404, detail=f"Moment {moment_id} not found")


@app.delete("/api/moments/{moment_id}", status_code=204)
def delete_moment(moment_id: str):
    """Delete a moment by id."""
    moments = read_moments()
    for i, m in enumerate(moments):
        if m.get("id") == moment_id:
            moments.pop(i)
            write_moments(moments)
            return
    raise HTTPException(status_code=404, detail=f"Moment {moment_id} not found")
