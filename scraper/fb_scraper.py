"""
Scraper principal de Facebook Marketplace para iPhones.
Usa Playwright con contexto persistente (mantiene sesión entre runs).
"""
import asyncio
import json
import random
from datetime import datetime, timezone
from pathlib import Path

from playwright.async_api import async_playwright, Browser, BrowserContext, Page
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn, TaskProgressColumn

from config import (
    SESSION_DIR, OUTPUT_DIR, SCRAPED_IDS_FILE,
    FB_EMAIL, FB_PASSWORD,
    MAX_LISTINGS_PER_QUERY, MAX_DETAIL_PAGES,
    MIN_DELAY, MAX_DELAY,
    HEADLESS, USER_AGENT, FB_LOCATION,
)
from parser import get_listing_urls_from_search, parse_listing_detail
from enricher import enrich

console = Console()

# JS inyectado para ocultar señales de automatización
_STEALTH_JS = """
Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3] });
Object.defineProperty(navigator, 'languages', {
  get: () => ['es-419', 'es', 'en-US', 'en']
});
window.chrome = { runtime: {}, loadTimes: function(){}, csi: function(){}, app: {} };
"""


class FBScraper:
    def __init__(self):
        self._playwright = None
        self._context: BrowserContext | None = None
        self._page: Page | None = None
        self._scraped_ids: set[str] = self._load_scraped_ids()

    # ── Setup / Teardown ──────────────────────────────────────────────────────

    async def start(self):
        self._playwright = await async_playwright().start()
        self._context = await self._playwright.chromium.launch_persistent_context(
            user_data_dir=str(SESSION_DIR),
            headless=HEADLESS,
            viewport={"width": 1280, "height": 900},
            user_agent=USER_AGENT,
            locale="es-419",
            timezone_id="America/Bogota",
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-first-run",
                "--no-default-browser-check",
            ],
        )
        await self._context.add_init_script(_STEALTH_JS)
        self._page = await self._context.new_page()
        console.print("[green]✓[/] Browser iniciado")

    async def stop(self):
        if self._context:
            await self._context.close()
        if self._playwright:
            await self._playwright.stop()
        self._save_scraped_ids()
        console.print("[green]✓[/] Browser cerrado, sesión guardada")

    # ── Login ─────────────────────────────────────────────────────────────────

    async def is_logged_in(self) -> bool:
        """Verifica si hay sesión activa en Facebook."""
        try:
            await self._page.goto("https://www.facebook.com/", timeout=15000)
            await self._page.wait_for_load_state("domcontentloaded")
            # Si aparece el formulario de login, no estamos autenticados
            login_form = await self._page.query_selector('input[name="email"]')
            return login_form is None
        except Exception:
            return False

    async def auto_login(self) -> bool:
        """
        Intenta login automático con FB_EMAIL / FB_PASSWORD del .env.
        Devuelve True si exitoso.
        """
        if not FB_EMAIL or not FB_PASSWORD:
            return False
        try:
            await self._page.goto("https://www.facebook.com/login/", timeout=15000)
            await self._page.wait_for_selector('input[name="email"]', timeout=10000)

            await self._page.fill('input[name="email"]', FB_EMAIL)
            await _human_delay(0.5, 1.2)
            await self._page.fill('input[name="pass"]', FB_PASSWORD)
            await _human_delay(0.5, 1.0)
            await self._page.click('button[name="login"]')

            # Esperar redirect post-login
            await self._page.wait_for_url("**/facebook.com/**", timeout=20000)
            await _human_delay(2, 4)

            # Verificar si quedamos logueados
            return await self.is_logged_in()
        except Exception as e:
            console.print(f"[yellow]Auto-login falló:[/] {e}")
            return False

    async def wait_for_manual_login(self):
        """
        Abre el browser para que el usuario haga login manualmente.
        Espera hasta detectar sesión activa (máx. 3 minutos).
        """
        console.print("\n[yellow]Abre el browser y haz login en Facebook.[/]")
        console.print("El scraper continuará automáticamente cuando detecte la sesión.\n")
        await self._page.goto("https://www.facebook.com/login/")

        for _ in range(36):  # 3 min × 5 seg
            await asyncio.sleep(5)
            if await self.is_logged_in():
                console.print("[green]✓[/] Login detectado")
                return
        raise TimeoutError("Login manual no detectado en 3 minutos")

    # ── Búsqueda ──────────────────────────────────────────────────────────────

    async def search_listings(self, query: str) -> list[dict]:
        """
        Busca en FB Marketplace y devuelve los cards de la primera página
        (con scroll para cargar más resultados).
        """
        location_path = f"/{FB_LOCATION}" if FB_LOCATION else ""
        url = (
            f"https://www.facebook.com/marketplace{location_path}/search/"
            f"?query={query.replace(' ', '%20')}&locale=es_LA"
        )

        console.print(f"  Buscando: [cyan]{query}[/]  → {url}")
        await self._page.goto(url, timeout=30000)
        await self._page.wait_for_load_state("domcontentloaded", timeout=20000)
        await _human_delay(3, 5)  # espera adicional para que carguen los cards

        # Scroll gradual para cargar más anuncios
        listings: list[dict] = []
        scroll_rounds = 0
        max_scroll = 8  # scrolls máximos por query

        with Progress(
            SpinnerColumn(), TextColumn("{task.description}"),
            BarColumn(), TaskProgressColumn(), console=console
        ) as progress:
            task = progress.add_task(f"  Scrapeando cards de '{query}'...", total=max_scroll)

            while scroll_rounds < max_scroll:
                cards = await get_listing_urls_from_search(self._page)
                for c in cards:
                    if c["source_id"] not in {l["source_id"] for l in listings}:
                        listings.append(c)

                if len(listings) >= MAX_LISTINGS_PER_QUERY:
                    break

                await self._page.evaluate("window.scrollBy(0, window.innerHeight * 2)")
                await _human_delay(1.5, 3)
                scroll_rounds += 1
                progress.update(task, advance=1)

        console.print(f"  [green]{len(listings)}[/] cards encontrados para '{query}'")
        return listings[:MAX_LISTINGS_PER_QUERY]

    # ── Detalle ───────────────────────────────────────────────────────────────

    async def scrape_listing_detail(self, basic: dict) -> dict | None:
        """
        Visita la página de detalle de un anuncio y fusiona todos los datos.
        Devuelve el listing completo y enriquecido, o None si falla.
        """
        source_id = basic["source_id"]
        if source_id in self._scraped_ids:
            return None  # ya procesado en un run anterior

        try:
            await self._page.goto(basic["listing_url"], timeout=30000)
            await self._page.wait_for_load_state("domcontentloaded", timeout=20000)
            await _human_delay(MIN_DELAY, MAX_DELAY)

            detail = await parse_listing_detail(self._page)

            listing = {
                # Campos de identificación
                "source_id":    source_id,
                "listing_url":  basic["listing_url"],
                "data_source":  "scraper",
                "scraped_at":   _utcnow(),
                # Campos básicos del card (fallback si detail está vacío)
                "title":        detail.get("title") or basic.get("title"),
                "price":        detail.get("price") or basic.get("price"),
                "location":     detail.get("location") or basic.get("location"),
                "description":  detail.get("description"),
                "image_urls":   detail.get("image_urls", [basic.get("image_url")] if basic.get("image_url") else []),
                "seller_name":  detail.get("seller_name"),
                "posted_ago":   detail.get("posted_ago_text"),
                # Campos a enriquecer
                "model":             None,
                "storage_gb":        None,
                "color":             None,
                "battery_health_pct": None,
                "condition":         None,
                "is_unlocked":       None,
                "has_damage":        False,
                "parse_confidence":  0.0,
                # Estado del anuncio
                "is_active":    True,
                "posted_at":    None,
                "sold_at":      None,
            }

            # Enriquecimiento por texto
            listing = enrich(listing)

            self._scraped_ids.add(source_id)
            return listing

        except Exception as e:
            console.print(f"  [red]Error[/] en {source_id}: {e}")
            return None

    # ── Run principal ─────────────────────────────────────────────────────────

    async def run(self, queries: list[str]) -> list[dict]:
        """
        Ejecuta el scraping completo: busca cada query, luego visita detalles.
        Devuelve todos los listings scrapeados.
        """
        # 1. Login
        if not await self.is_logged_in():
            console.print("[yellow]No hay sesión activa en Facebook.[/]")
            logged = await self.auto_login()
            if not logged:
                await self.wait_for_manual_login()

        # 2. Recopilar URLs de cards
        all_basic: list[dict] = []
        for query in queries:
            cards = await self.search_listings(query)
            all_basic.extend(cards)

        # Deduplicar por source_id
        seen = set()
        unique_basic = []
        for c in all_basic:
            if c["source_id"] not in seen:
                seen.add(c["source_id"])
                unique_basic.append(c)

        console.print(f"\n[bold]{len(unique_basic)}[/] anuncios únicos a visitar (máx. {MAX_DETAIL_PAGES})\n")
        unique_basic = unique_basic[:MAX_DETAIL_PAGES]

        # 3. Visitar páginas de detalle
        results: list[dict] = []
        for i, basic in enumerate(unique_basic, 1):
            console.print(f"  [{i}/{len(unique_basic)}] {basic['source_id']} - {basic.get('title', '')[:50]}")
            listing = await self.scrape_listing_detail(basic)
            if listing:
                results.append(listing)
                # Guardar progresivamente cada 10 anuncios
                if len(results) % 10 == 0:
                    self._save_partial(results)

        # 4. Guardar resultado final
        output_path = self._save_output(results, queries)
        console.print(f"\n[bold green]✓ {len(results)} anuncios guardados en:[/] {output_path}")
        return results

    # ── Persistencia ──────────────────────────────────────────────────────────

    def _load_scraped_ids(self) -> set[str]:
        if SCRAPED_IDS_FILE.exists():
            try:
                return set(json.loads(SCRAPED_IDS_FILE.read_text(encoding="utf-8")))
            except Exception:
                pass
        return set()

    def _save_scraped_ids(self):
        SCRAPED_IDS_FILE.write_text(
            json.dumps(list(self._scraped_ids), indent=2), encoding="utf-8"
        )

    def _save_partial(self, results: list[dict]):
        partial_path = OUTPUT_DIR / "_partial.json"
        partial_path.write_text(
            json.dumps(results, ensure_ascii=False, indent=2, default=str),
            encoding="utf-8"
        )

    def _save_output(self, results: list[dict], queries: list[str]) -> Path:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"iphone_marketplace_{timestamp}.json"
        output_path = OUTPUT_DIR / filename
        payload = {
            "scraped_at":  _utcnow(),
            "queries":     queries,
            "location":    FB_LOCATION,
            "total":       len(results),
            "listings":    results,
        }
        output_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2, default=str),
            encoding="utf-8"
        )
        # Limpiar partial
        partial = OUTPUT_DIR / "_partial.json"
        if partial.exists():
            partial.unlink()
        return output_path


# ── Utilidades ────────────────────────────────────────────────────────────────

async def _human_delay(min_s: float = MIN_DELAY, max_s: float = MAX_DELAY):
    await asyncio.sleep(random.uniform(min_s, max_s))


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()
