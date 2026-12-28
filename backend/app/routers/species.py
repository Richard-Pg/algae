"""The open species library: reviewed and compiled records."""

import threading
import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Response

from algae_database import get_curated_species
from app.db import get_db

router = APIRouter(prefix="/api/species", tags=["species"])

GROUPS = {
    "cyanobacteria": "Cyanobacteria",
    "diatoms": "Diatoms",
    "green-algae": "Green algae",
    "dinoflagellates": "Dinoflagellates",
    "other": "Other algae",
}


def group_of(taxonomy: Optional[dict]) -> str:
    t = {k: str(v or "").lower() for k, v in (taxonomy or {}).items()}
    phylum, klass = t.get("phylum", ""), t.get("class", "")
    if "cyanobacteri" in phylum or "cyanophyceae" in klass:
        return "cyanobacteria"
    if "bacillariophy" in phylum or "bacillariophy" in klass or "coscinodiscophyceae" in klass or "mediophyceae" in klass:
        return "diatoms"
    if "chlorophyta" in phylum or "charophyta" in phylum or "chlorophyceae" in klass:
        return "green-algae"
    if "dinoflagell" in phylum or "myzozoa" in phylum or "dinophyceae" in klass:
        return "dinoflagellates"
    return "other"


def cover_of(row: dict) -> tuple[Optional[str], Optional[str]]:
    """The card photo and how to show it. "contain" means whole, never cropped.

    Credited photos come from fast public servers in a small size, so they go first.
    """
    for credit in row.get("image_credits") or []:
        url = (credit or {}).get("thumb") or (credit or {}).get("url")
        if url:
            whole = credit.get("fit") == "contain" or "-ND" in (credit.get("license") or "")
            return url, "contain" if whole else None
    images = row.get("reference_images") or []
    return (images[0] if images else None), None


def _summary(row: dict) -> dict:
    thumbnail, fit = cover_of(row)
    toxin = row.get("toxin") or {}
    harmless = (toxin.get("risk_level") or "None") == "None"
    return {
        "genus": row.get("genus"),
        "group": group_of(row.get("taxonomy")),
        "phylum": (row.get("taxonomy") or {}).get("phylum"),
        "family": (row.get("taxonomy") or {}).get("family"),
        "risk_level": toxin.get("risk_level") or "Unknown",
        "produces_toxin": bool(toxin.get("produces_toxin")),
        # Only used by the library search.
        "class": (row.get("taxonomy") or {}).get("class"),
        "species": row.get("common_species") or [],
        "toxin_note": "" if harmless else " ".join(filter(None, [toxin.get("toxin_type"), toxin.get("health_effects")])),
        "water_type": (row.get("ecology") or {}).get("water_type"),
        "species_count": len(row.get("common_species") or []),
        "thumbnail": thumbnail,
        "thumbnail_fit": fit,
        "description": (row.get("description") or "")[:220],
        "updated_at": row.get("updated_at"),
        "review_status": row.get("review_status") or "reviewed",
    }


# Only the columns the library cards need; the full records stay on the detail endpoint.
LIST_COLUMNS = (
    "genus, taxonomy, toxin, ecology, common_species, reference_images, "
    "image_credits, description, updated_at, review_status"
)
LIST_TTL_SECONDS = 300
_list_cache: dict = {"at": 0.0, "rows": None}
_list_lock = threading.Lock()


def invalidate_species_cache() -> None:
    """Drop the cached library list; call after any write to algae_species."""
    with _list_lock:
        _list_cache["at"] = 0.0
        _list_cache["rows"] = None


def _library_rows() -> list:
    now = time.time()
    with _list_lock:
        if _list_cache["rows"] is not None and now - _list_cache["at"] < LIST_TTL_SECONDS:
            return _list_cache["rows"]
    rows = get_db().table("algae_species").select(LIST_COLUMNS).order("genus").execute().data or []
    with _list_lock:
        _list_cache["rows"], _list_cache["at"] = rows, now
    return rows


@router.get("")
def list_species(response: Response, q: str = "", group: str = "", harmful: bool = False):
    rows = _library_rows()
    # Browsers and CDNs may reuse the list briefly and refresh it in the background.
    response.headers["Cache-Control"] = "public, max-age=60, stale-while-revalidate=600"
    items = [_summary(r) for r in rows]
    needle = q.strip().lower()
    if needle:
        items = [
            i for i in items
            if needle in (i["genus"] or "").lower()
            or needle in (i["description"] or "").lower()
            or needle in (i["family"] or "").lower()
        ]
    if group:
        items = [i for i in items if i["group"] == group]
    if harmful:
        items = [i for i in items if i["produces_toxin"]]
    counts = {key: 0 for key in GROUPS}
    for row in rows:
        counts[group_of(row.get("taxonomy"))] += 1
    return {
        "items": items,
        "total": len(items),
        "groups": [{"id": k, "label": v, "count": counts[k]} for k, v in GROUPS.items()],
    }


@router.get("/{genus}")
def get_species(genus: str):
    row = get_curated_species(genus, strict=True)
    if not row:
        raise HTTPException(status_code=404, detail=f"{genus} is not in the curated library yet.")
    try:
        contributions = (
            get_db().table("species_submissions")
            .select("id, user_name, created_at, reviewed_at, location_found, proposed_species, published_image_url")
            .eq("status", "approved")
            .ilike("proposed_genus", row["genus"])
            .order("reviewed_at", desc=True)
            .limit(24)
            .execute()
        ).data or []
    except Exception:
        contributions = []
    return {**row, "group": group_of(row.get("taxonomy")), "contributions": contributions}
