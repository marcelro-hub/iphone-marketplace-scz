"""
Importador de datos desde Apify (JSON, CSV, Excel) u otras fuentes externas.

Uso:
  python main.py import-file datos_apify.json
  python main.py import-file datos_apify.csv
  python main.py import-file datos_facebook.xlsx
"""
import csv
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from rich.console import Console

from config import OUTPUT_DIR
from enricher import enrich

console = Console()


# ── Extractor de precio desde texto libre ─────────────────────────────────────

def extract_price_from_description(text: str) -> dict | None:
    """
    Extrae precio y moneda de texto libre en español/inglés.
    Soporta bolivianos (Bs) y dólares ($, USD).
    """
    if not text:
        return None

    t = text.lower()

    patterns = [
        (r"bs\.?\s*([\d,\.]+)",              "BOB"),
        (r"([\d,\.]+)\s*bs\.?(?!\w)",        "BOB"),
        (r"([\d,\.]+)\s*bolivianos?",        "BOB"),
        (r"\$\s*([\d,\.]+)",                 "USD"),
        (r"usd\s*([\d,\.]+)",                "USD"),
        (r"([\d,\.]+)\s*usd",                "USD"),
        (r"([\d,\.]+)\s*d[oo]lares?",        "USD"),
        (r"precio[:\s]+(\d[\d,\.]*)",        None),
        (r"vendo\s+(?:en\s+)?([\d,\.]+)",   None),
        (r"ultimo\s+([\d,\.]+)",             None),
        (r"^([\d,\.]{3,})",                  None),
    ]

    storage_values = {64, 128, 256, 512, 1024}
    for pattern, currency in patterns:
        m = re.search(pattern, t)
        if m:
            # Si el número viene pegado a gb/tb/giga, es almacenamiento, no precio
            after = t[m.end():m.end() + 6]
            if re.match(r"\s*(gb|tb|giga)", after):
                continue
            raw = m.group(1).replace(",", "").replace(".", "")
            try:
                amount = float(raw)
                if amount < 10 or amount > 100_000_000:
                    continue
                # Valor exacto de capacidad: casi nunca es un precio real
                if int(amount) in storage_values:
                    continue
                if currency is None:
                    currency = "BOB" if amount > 500 else "USD"
                return {"amount": amount, "currency": currency}
            except ValueError:
                continue

    return None


# ── Normalizador para apify/facebook-marketplace-scraper ──────────────────────

def _normalize_apify_json(raw: dict) -> dict:
    """
    Normaliza un item del JSON exportado por el actor
    apify/facebook-marketplace-scraper (All fields).
    """
    # Precio: viene como {"amount": "2400.00", "currency": "BOB"}
    price = None
    currency = "BOB"
    listing_price = raw.get("listingPrice")
    if isinstance(listing_price, dict):
        try:
            price = float(listing_price.get("amount") or 0) or None
            currency = listing_price.get("currency") or "BOB"
        except (ValueError, TypeError):
            price = None
    elif isinstance(listing_price, (int, float)):
        price = float(listing_price) or None

    # Descripcion: viene como {"text": "..."}
    desc_field = raw.get("description")
    if isinstance(desc_field, dict):
        description = desc_field.get("text") or ""
    else:
        description = str(desc_field or "")

    # Si no hay precio estructurado, buscarlo en la descripcion
    if price is None:
        extracted = extract_price_from_description(description)
        if extracted:
            price = extracted["amount"]
            currency = extracted["currency"]

    # Identificacion
    source_id = str(raw.get("id") or "")
    url = raw.get("itemUrl") or raw.get("url") or raw.get("listingUrl") or ""
    if not source_id:
        source_id = _extract_source_id(url) or ""

    # Titulo
    title = raw.get("listingTitle") or raw.get("title") or ""

    # Imagenes: listingPhotos[].image.uri
    image_urls = []
    for photo in raw.get("listingPhotos") or []:
        if isinstance(photo, dict):
            uri = (photo.get("image") or {}).get("uri")
            if uri:
                image_urls.append(uri)
    primary = raw.get("primaryListingPhoto")
    if isinstance(primary, dict):
        uri = primary.get("photo_image_url")
        if uri and uri not in image_urls:
            image_urls.insert(0, uri)

    # Ubicacion: locationText.text
    location_text = raw.get("locationText")
    if isinstance(location_text, dict):
        location = location_text.get("text") or "Santa Cruz de la Sierra"
    else:
        location = str(location_text or "Santa Cruz de la Sierra")

    # Condicion estructurada de Facebook
    condition_map = {
        "new":           "new",
        "used_like_new": "like_new",
        "used_good":     "good",
        "used_fair":     "fair",
        "used_poor":     "damaged",
    }
    fb_condition_raw = ""
    for attr in raw.get("listingAttributes") or []:
        if isinstance(attr, dict) and attr.get("attribute_name") == "Condition":
            fb_condition_raw = attr.get("value") or ""
    condition_mapped = condition_map.get(fb_condition_raw.lower()) or None

    # Estado del anuncio
    is_sold   = bool(raw.get("isSold"))
    is_active = bool(raw.get("isLive", True)) and not is_sold

    return {
        "source_id":         source_id,
        "listing_url":       url,
        "data_source":       "import_apify",
        "title":             title,
        "description":       description,
        "price":             price,
        "currency":          currency,
        "location":          location,
        "seller_name":       "",
        "image_urls":        image_urls,
        "posted_at":         raw.get("timestamp"),
        "is_active":         is_active,
        "is_sold":           is_sold,
        "scraped_at":        _utcnow(),
        "model":             None,
        "storage_gb":        None,
        "color":             None,
        "battery_health_pct": None,
        "condition":         condition_mapped,
        "is_unlocked":       None,
        "has_damage":        False,
        "parse_confidence":  0.0,
        "sold_at":           None,
    }


# ── Normalizador CSV / Excel ──────────────────────────────────────────────────

def _normalize_csv_row(row: dict) -> dict:
    def _get(*keys) -> Any:
        for k in keys:
            for col in row:
                if col.lower().strip() == k.lower():
                    v = row[col]
                    if v and str(v).strip() not in ("", "None", "null", "N/A"):
                        return str(v).strip()
        return None

    price_str = _get("price", "precio", "listingprice", "priceamount")
    price = None
    if price_str:
        try:
            price = float(re.sub(r"[^\d.]", "", price_str))
        except ValueError:
            pass

    description = _get("description", "descripcion", "body", "text") or ""

    if price is None or price == 0:
        extracted = extract_price_from_description(description)
        if extracted:
            price = extracted["amount"]

    url = _get("url", "link", "listingurl", "listing_url") or ""
    source_id = _extract_source_id(url) or _get("id", "listingid", "source_id") or ""

    return {
        "source_id":    str(source_id),
        "listing_url":  url,
        "data_source":  "import_csv",
        "title":        _get("title", "titulo", "name", "nombre") or "",
        "description":  description,
        "price":        price,
        "currency":     _get("currency", "moneda") or "BOB",
        "location":     _get("location", "ubicacion", "city", "ciudad") or "Santa Cruz de la Sierra",
        "seller_name":  _get("seller", "vendedor", "sellername", "seller_name") or "",
        "image_urls":   [u for u in (_get("image", "imagen", "photo") or "").split(",") if u.strip()],
        "posted_at":    _get("posted_at", "postedat", "date", "fecha"),
        "is_active":    True,
        "scraped_at":   _utcnow(),
        "model":        None,
        "storage_gb":   None,
        "color":        None,
        "battery_health_pct": None,
        "condition":    None,
        "is_unlocked":  None,
        "has_damage":   False,
        "parse_confidence": 0.0,
        "sold_at":      None,
    }


# ── Readers por formato ───────────────────────────────────────────────────────

def read_json(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, list):
        return data
    for key in ("listings", "items", "data", "results"):
        if key in data and isinstance(data[key], list):
            return data[key]
    return [data]


def read_csv(path: Path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        return list(reader)


def read_excel(path: Path) -> list[dict]:
    try:
        import pandas as pd
    except ImportError:
        raise ImportError("Para importar Excel instala: pip install pandas openpyxl")
    df = pd.read_excel(path, dtype=str)
    df = df.fillna("")
    return df.to_dict(orient="records")


# ── Entry point ───────────────────────────────────────────────────────────────

def import_file(path: Path) -> Path:
    path = Path(path)
    ext = path.suffix.lower()

    console.print(f"[bold]Importando:[/] {path.name}  [{ext}]")

    if ext == ".json":
        raw_rows = read_json(path)
        normalizer = _normalize_apify_json
    elif ext == ".csv":
        raw_rows = read_csv(path)
        normalizer = _normalize_csv_row
    elif ext in (".xlsx", ".xls"):
        raw_rows = read_excel(path)
        normalizer = _normalize_csv_row
    else:
        raise ValueError(f"Formato no soportado: {ext}. Usa .json, .csv o .xlsx")

    console.print(f"  {len(raw_rows)} filas encontradas. Procesando...")

    listings = []
    skipped = 0
    for row in raw_rows:
        try:
            normalized = normalizer(row)
            enriched = enrich(normalized)
            if enriched.get("model") or _title_has_iphone(enriched.get("title", "")) or _desc_has_iphone(enriched.get("description", "")):
                listings.append(enriched)
            else:
                skipped += 1
        except Exception as e:
            console.print(f"  [yellow]Fila omitida:[/] {e}")
            skipped += 1

    with_price    = sum(1 for l in listings if l.get("price"))
    with_battery  = sum(1 for l in listings if l.get("battery_health_pct"))
    with_model    = sum(1 for l in listings if l.get("model"))

    console.print(f"  [green]{len(listings)}[/] importados  |  {skipped} omitidos")
    console.print(f"  Con precio:   [cyan]{with_price}/{len(listings)}[/]")
    console.print(f"  Con modelo:   [cyan]{with_model}/{len(listings)}[/]")
    console.print(f"  Con bateria:  [cyan]{with_battery}/{len(listings)}[/]")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = OUTPUT_DIR / f"import_{path.stem}_{timestamp}.json"
    payload = {
        "imported_at": _utcnow(),
        "source_file": str(path),
        "total":       len(listings),
        "listings":    listings,
    }
    out_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2, default=str),
        encoding="utf-8"
    )
    console.print(f"[bold green]Guardado en:[/] {out_path}")
    return out_path


# ── Helpers ───────────────────────────────────────────────────────────────────

def _extract_source_id(url: str) -> str | None:
    m = re.search(r"/marketplace/item/(\d+)", url or "")
    return m.group(1) if m else None


def _title_has_iphone(title: str) -> bool:
    return bool(re.search(r"iphone", title or "", re.IGNORECASE))


def _desc_has_iphone(desc: str) -> bool:
    return bool(re.search(r"iphone", desc or "", re.IGNORECASE))


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()
