"""
Sube los listings ya enriquecidos (output JSON) a Supabase vía REST.

Uso:
  python upload_supabase.py                 # sube el JSON más reciente de output/
  python upload_supabase.py archivo.json    # sube un archivo específico

Requiere en .env:
  SUPABASE_URL=https://xxxxx.supabase.co
  SUPABASE_SERVICE_KEY=eyJ...   (service_role key, NO la anon)
"""
import json
import os
import sys
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")

OUTPUT_DIR = Path(__file__).parent / "output"

# Columnas que existen en la tabla `listings`
COLUMNS = [
    "source_id", "listing_url", "data_source", "title", "description", "price",
    "price_original", "price_status", "currency", "location", "image_urls", "posted_at",
    "is_active", "is_sold", "model", "storage_gb", "color", "battery_health_pct",
    "condition", "is_unlocked", "has_damage", "is_blocked", "parse_confidence", "needs_review",
    "scraped_at", "sold_at",
]


def latest_output() -> Path | None:
    files = [f for f in OUTPUT_DIR.glob("*.json") if not f.name.startswith("_")]
    return max(files, key=lambda f: f.stat().st_mtime) if files else None


def clean_row(listing: dict) -> dict:
    return {c: listing.get(c) for c in COLUMNS}


def main():
    if not SUPABASE_URL or not SERVICE_KEY:
        print("ERROR: falta SUPABASE_URL o SUPABASE_SERVICE_KEY en .env")
        sys.exit(1)

    path = Path(sys.argv[1]) if len(sys.argv) > 1 else latest_output()
    if not path or not path.exists():
        print("ERROR: no se encontró archivo JSON para subir")
        sys.exit(1)

    headers = {
        "apikey": SERVICE_KEY,
        "Authorization": f"Bearer {SERVICE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }

    # Lista negra: source_ids/urls eliminados que no deben volver a entrar
    excluded_ids, excluded_urls = set(), set()
    try:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/excluded_listings?select=source_id,listing_url",
            headers=headers, timeout=30,
        )
        if r.status_code < 300:
            for e in r.json():
                if e.get("source_id"):
                    excluded_ids.add(str(e["source_id"]))
                if e.get("listing_url"):
                    excluded_urls.add(e["listing_url"])
    except Exception:
        pass

    data = json.loads(path.read_text(encoding="utf-8"))
    listings = data.get("listings", data if isinstance(data, list) else [])
    skipped_excluded = 0
    rows = []
    for l in listings:
        if not l.get("source_id"):
            continue
        if str(l.get("source_id")) in excluded_ids or l.get("listing_url") in excluded_urls:
            skipped_excluded += 1
            continue
        rows.append(clean_row(l))

    if skipped_excluded:
        print(f"  {skipped_excluded} omitidos por lista negra")
    print(f"Subiendo {len(rows)} listings desde {path.name}...")

    endpoint = f"{SUPABASE_URL}/rest/v1/listings?on_conflict=source_id"

    saved = 0
    for i in range(0, len(rows), 200):
        chunk = rows[i:i + 200]
        resp = requests.post(endpoint, headers=headers, json=chunk, timeout=60)
        if resp.status_code >= 300:
            print(f"  ERROR ({resp.status_code}): {resp.text[:300]}")
            sys.exit(1)
        saved += len(chunk)
        print(f"  {saved}/{len(rows)} subidos")

    print(f"Listo. {saved} listings en Supabase.")


if __name__ == "__main__":
    main()
