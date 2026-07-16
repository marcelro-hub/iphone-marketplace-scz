"""
Extrae datos de las páginas de Facebook Marketplace usando Playwright.
Usa selectores estables (aria-labels, href patterns, text patterns)
en lugar de clases CSS que FB cambia frecuentemente.
"""
import re
from playwright.async_api import Page


async def get_listing_urls_from_search(page: Page) -> list[dict]:
    """
    Extrae los URLs y datos básicos de los cards en la página de búsqueda.
    Devuelve lista de dicts con: source_id, listing_url, title, price, location, image_url
    """
    results = []
    seen_ids = set()

    # FB renderiza los anuncios como <a href="/marketplace/item/{id}/...">
    cards = await page.query_selector_all('a[href*="/marketplace/item/"]')

    for card in cards:
        try:
            href = await card.get_attribute("href") or ""
            # Extraer el ID del anuncio del URL
            m = re.search(r"/marketplace/item/(\d+)", href)
            if not m:
                continue
            source_id = m.group(1)
            if source_id in seen_ids:
                continue
            seen_ids.add(source_id)

            listing_url = f"https://www.facebook.com/marketplace/item/{source_id}/"

            # Imagen: primera img dentro del card
            img_el = await card.query_selector("img")
            image_url = await img_el.get_attribute("src") if img_el else None

            # Texto visible del card: título, precio, ubicación
            card_text = await card.inner_text()
            lines = [ln.strip() for ln in card_text.splitlines() if ln.strip()]

            title = lines[0] if lines else ""
            price = _extract_price_from_lines(lines)
            location = _extract_location_from_lines(lines)

            results.append({
                "source_id":   source_id,
                "listing_url": listing_url,
                "title":       title,
                "price":       price,
                "location":    location,
                "image_url":   image_url,
            })
        except Exception:
            continue

    return results


async def parse_listing_detail(page: Page) -> dict:
    """
    Extrae todos los datos disponibles de una página de detalle de anuncio.
    Devuelve un dict con los campos del schema.
    """
    data: dict = {}

    # ── Título ────────────────────────────────────────────────────────────────
    # FB suele poner el título en el primer h1, o en el aria-label del contenedor
    title = await _try_selectors(page, [
        'h1',
        '[data-testid="marketplace_pdp_title"]',
        'span[dir="auto"][style*="font-size"]',
    ])
    data["title"] = title

    # ── Precio ────────────────────────────────────────────────────────────────
    # El precio está en un span prominente cerca del top
    price_text = await _try_selectors(page, [
        '[data-testid="marketplace_pdp_price"]',
        'span:has-text("$")',
        'span:has-text("USD")',
        'div[aria-label*="precio"] span',
        'div[aria-label*="price"] span',
    ])
    data["price"] = _parse_price(price_text or "")

    # ── Descripción ───────────────────────────────────────────────────────────
    desc = await _try_selectors(page, [
        '[data-testid="marketplace_pdp_description"]',
        'div[aria-label="Descripción del artículo"]',
        'div[aria-label="Item description"]',
        # fallback: bloque de texto largo después del precio
    ])
    if not desc:
        # Intentar capturar el bloque de texto más largo de la página
        desc = await _extract_longest_text_block(page)
    data["description"] = desc

    # ── Ubicación ─────────────────────────────────────────────────────────────
    location = await _try_selectors(page, [
        '[data-testid="marketplace_pdp_location"]',
        'span[aria-label*="Ubicación"]',
        'a[href*="/marketplace/"][aria-label*="Cerca"]',
    ])
    data["location"] = location

    # ── Vendedor ──────────────────────────────────────────────────────────────
    seller = await _try_selectors(page, [
        'a[href*="/profile.php"]',
        'a[href*="facebook.com/"][aria-label*="Perfil"]',
    ])
    data["seller_name"] = seller

    # ── Imágenes ──────────────────────────────────────────────────────────────
    data["image_urls"] = await _extract_image_urls(page)

    # ── Fecha aproximada de publicación ───────────────────────────────────────
    data["posted_ago_text"] = await _extract_posted_ago(page)

    return data


# ── Helpers internos ──────────────────────────────────────────────────────────

async def _try_selectors(page: Page, selectors: list[str]) -> str | None:
    for sel in selectors:
        try:
            el = page.locator(sel).first
            if await el.count() > 0:
                text = (await el.inner_text()).strip()
                if text:
                    return text
        except Exception:
            continue
    return None


async def _extract_image_urls(page: Page) -> list[str]:
    urls = []
    # Imágenes de producto (no avatares/icons) — suelen estar en divs con role img
    imgs = await page.query_selector_all(
        'img[src*="scontent"], img[src*="fbcdn"]'
    )
    for img in imgs:
        src = await img.get_attribute("src")
        if src and "scontent" in src or (src and "fbcdn" in src):
            if src not in urls:
                urls.append(src)
    return urls[:10]  # máximo 10 imágenes por anuncio


async def _extract_longest_text_block(page: Page) -> str | None:
    """Fallback: devuelve el bloque de texto más largo de la página."""
    divs = await page.query_selector_all("div, span")
    longest = ""
    for div in divs[:200]:  # limitar iteración
        try:
            text = (await div.inner_text()).strip()
            if len(text) > len(longest) and len(text) < 3000:
                longest = text
        except Exception:
            continue
    return longest if len(longest) > 30 else None


async def _extract_posted_ago(page: Page) -> str | None:
    """Extrae texto tipo 'Publicado hace 3 días'."""
    patterns = [
        r"(hace\s+\d+\s+\w+)",
        r"(listed\s+\d+\s+\w+\s+ago)",
        r"(\d+\s+(?:días?|days?|horas?|hours?|semanas?|weeks?)\s+ago)",
    ]
    page_text = await page.inner_text("body")
    for pat in patterns:
        m = re.search(pat, page_text, re.IGNORECASE)
        if m:
            return m.group(1)
    return None


def _extract_price_from_lines(lines: list[str]) -> float | None:
    for line in lines:
        price = _parse_price(line)
        if price is not None:
            return price
    return None


def _extract_location_from_lines(lines: list[str]) -> str | None:
    # La ubicación suele ser una línea corta sin números ni $
    for line in lines[1:]:
        if (
            len(line) < 60
            and "$" not in line
            and not re.match(r"^\d", line)
            and not re.search(r"\d{3,}", line)
        ):
            return line
    return None


def _parse_price(text: str) -> float | None:
    if not text:
        return None
    # Eliminar caracteres no numéricos excepto puntos, comas y el signo negativo
    # Soporta: "$1,200", "1.200", "USD 1200", "1 200"
    cleaned = re.sub(r"[^\d.,]", "", text)
    if not cleaned:
        return None
    # Normalizar separadores: si hay coma y punto, la coma es millar
    if "," in cleaned and "." in cleaned:
        cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        # Si solo hay coma, puede ser decimal (europeo) o millar
        # Si hay exactamente 3 dígitos después de la coma → millar
        parts = cleaned.split(",")
        if len(parts) == 2 and len(parts[1]) == 3:
            cleaned = cleaned.replace(",", "")
        else:
            cleaned = cleaned.replace(",", ".")
    try:
        return float(cleaned)
    except ValueError:
        return None
