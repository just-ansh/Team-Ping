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
TAGS_FILE = os.path.join(DATA_DIR, "tags.json")

# Built-in tags are immutable: they cannot be renamed, recoloured or deleted.
BUILT_IN_TAGS = ("important", "confusing", "clip")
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


def read_tags() -> list:
    """Read persisted custom tags. Built-in tags are not stored here."""
    ensure_data_dir()
    if not os.path.exists(TAGS_FILE):
        return []
    with open(TAGS_FILE, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    return data if isinstance(data, list) else []


def write_tags(tags: list):
    ensure_data_dir()
    with open(TAGS_FILE, "w", encoding="utf-8") as f:
        json.dump(tags, f, indent=2, ensure_ascii=False)


def custom_tag_ids() -> set:
    """Ids of user-defined (custom) tags persisted in tags.json."""
    return {t.get("id") for t in read_tags() if t.get("id")}


def is_valid_tag(tag: Optional[str]) -> bool:
    """A tag is valid if it is None, a built-in, or a stored custom tag."""
    if tag is None:
        return True
    if tag in BUILT_IN_TAGS:
        return True
    return tag in custom_tag_ids()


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
        if v is not None and not is_valid_tag(v):
            raise ValueError("tag must be a built-in or existing custom tag")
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
        if v is not None and not is_valid_tag(v):
            raise ValueError("tag must be a built-in or existing custom tag")
        return v


class TagBase(BaseModel):
    id: str = Field(..., min_length=1, description="Tag id (slug)")
    name: str = Field(..., min_length=1, max_length=40, description="Tag display name")
    color: str = Field(default="#7FB69E", description="Hex colour for the tag")


class TagCreate(TagBase):
    pass


class TagUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    color: Optional[str] = Field(default=None)


class Tag(TagBase):
    moment_count: int = Field(default=0)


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


# ---------------------------------------------------------------------------
# Tag definitions (built-in + custom)
# ---------------------------------------------------------------------------

BUILT_IN_TAG_DEFS = [
    {"id": "important", "name": "important", "color": "#FF8A65"},
    {"id": "confusing", "name": "confusing", "color": "#FFD166"},
    {"id": "clip", "name": "clip", "color": "#7FB69E"},
]


def tag_moment_counts() -> dict:
    """Return {tag_id: count} for all moments, ignoring null tags."""
    counts: dict = {}
    for m in read_moments():
        tag = m.get("tag")
        if tag:
            counts[tag] = counts.get(tag, 0) + 1
    return counts


def all_tags_with_counts() -> list:
    """Merge built-in tags with persisted custom tags, each with moment count."""
    counts = tag_moment_counts()
    out = []
    for t in BUILT_IN_TAG_DEFS:
        out.append({**t, "moment_count": counts.get(t["id"], 0)})
    for t in read_tags():
        # Custom tags override nothing; just append with count.
        out.append({**t, "moment_count": counts.get(t.get("id"), 0)})
    return out


@app.get("/api/tags", response_model=List[Tag])
def list_tags():
    """List all tags (built-in + custom) with moment counts."""
    return all_tags_with_counts()


@app.post("/api/tags", response_model=Tag, status_code=201)
def create_tag(tag: TagCreate):
    """Create a custom tag. Built-in ids are reserved."""
    tid = tag.id.strip()
    if tid in BUILT_IN_TAGS:
        raise HTTPException(status_code=409, detail=f"Tag id '{tid}' is reserved")
    existing = read_tags()
    if any(t.get("id") == tid for t in existing):
        raise HTTPException(status_code=409, detail=f"Tag with id '{tid}' already exists")
    if any(str(t.get("name", "")).lower() == tag.name.strip().lower() for t in existing):
        raise HTTPException(status_code=409, detail=f"Tag name '{tag.name}' already exists")
    entry = {
        "id": tid,
        "name": tag.name.strip(),
        "color": tag.color or "#7FB69E",
    }
    existing.append(entry)
    write_tags(existing)
    return {**entry, "moment_count": 0}


@app.patch("/api/tags/{tag_id}", response_model=Tag)
def update_tag(tag_id: str, patch: TagUpdate):
    """Rename or recolour a custom tag. Built-in tags cannot be modified."""
    if tag_id in BUILT_IN_TAGS:
        raise HTTPException(status_code=409, detail=f"Built-in tag '{tag_id}' cannot be modified")
    tags = read_tags()
    for i, t in enumerate(tags):
        if t.get("id") == tag_id:
            update_data = patch.model_dump(exclude_unset=True)
            if "name" in update_data and update_data["name"]:
                if any(
                    o.get("id") != tag_id
                    and str(o.get("name", "")).lower() == update_data["name"].strip().lower()
                    for o in tags
                ):
                    raise HTTPException(
                        status_code=409, detail=f"Tag name '{update_data['name']}' already exists"
                    )
                update_data["name"] = update_data["name"].strip()
            tags[i] = {**t, **update_data}
            write_tags(tags)
            counts = tag_moment_counts()
            return {**tags[i], "moment_count": counts.get(tag_id, 0)}
    raise HTTPException(status_code=404, detail=f"Tag {tag_id} not found")


@app.delete("/api/tags/{tag_id}", status_code=204)
def delete_tag(tag_id: str):
    """Delete a custom tag and unassign it from all moments. Built-ins cannot be deleted."""
    if tag_id in BUILT_IN_TAGS:
        raise HTTPException(status_code=409, detail=f"Built-in tag '{tag_id}' cannot be deleted")
    tags = read_tags()
    if not any(t.get("id") == tag_id for t in tags):
        raise HTTPException(status_code=404, detail=f"Tag {tag_id} not found")
    # Unassign the tag from all moments so nothing references a deleted tag.
    moments = read_moments()
    changed = False
    for m in moments:
        if m.get("tag") == tag_id:
            m["tag"] = None
            changed = True
    if changed:
        write_moments(moments)
    tags = [t for t in tags if t.get("id") != tag_id]
    write_tags(tags)
    return
