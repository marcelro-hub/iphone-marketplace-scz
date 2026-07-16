"""
Importa cookies de Facebook exportadas desde Chrome con la extensión Cookie-Editor.
Ejecutar UNA SOLA VEZ para establecer la sesión del scraper.

Uso:
  python setup_session.py cookies.json
"""
import asyncio
import json
import sys
from pathlib import Path

from playwright.async_api import async_playwright
from rich.console import Console

from config import SESSION_DIR, USER_AGENT

console = Console()

# Campos de cookie que Playwright acepta
_SAME_SITE_MAP = {
    "strict": "Strict",
    "lax":    "Lax",
    "none":   "None",
    "no_restriction": "None",
    "unspecified": "Lax",
}


def _convert_cookie(c: dict) -> dict:
    """Convierte cookie del formato Cookie-Editor al formato Playwright."""
    same_site_raw = str(c.get("sameSite") or "Lax").lower()
    same_site = _SAME_SITE_MAP.get(same_site_raw, "Lax")

    pw = {
        "name":     c["name"],
        "value":    c["value"],
        "domain":   c.get("domain", ".facebook.com"),
        "path":     c.get("path", "/"),
        "secure":   bool(c.get("secure", False)),
        "httpOnly": bool(c.get("httpOnly", False)),
        "sameSite": same_site,
    }
    # expirationDate puede ser float (timestamp Unix)
    if "expirationDate" in c and c["expirationDate"]:
        pw["expires"] = float(c["expirationDate"])
    return pw


async def import_cookies(cookies_file: Path):
    console.print(f"\n[bold]Importando cookies desde:[/] {cookies_file.name}")

    raw = json.loads(cookies_file.read_text(encoding="utf-8"))

    # Cookie-Editor puede exportar como lista directa o como dict con key "cookies"
    if isinstance(raw, dict) and "cookies" in raw:
        raw = raw["cookies"]

    cookies = [_convert_cookie(c) for c in raw]
    console.print(f"  {len(cookies)} cookies encontradas")

    async with async_playwright() as p:
        context = await p.chromium.launch_persistent_context(
            user_data_dir=str(SESSION_DIR),
            headless=False,
            viewport={"width": 1280, "height": 900},
            user_agent=USER_AGENT,
            locale="es-419",
            args=["--disable-blink-features=AutomationControlled"],
        )

        # Agregar cookies al contexto antes de navegar
        await context.add_cookies(cookies)
        console.print("  Cookies cargadas en el browser")

        page = await context.new_page()
        console.print("  Verificando sesión en Facebook...")

        await page.goto("https://www.facebook.com/", timeout=20000)
        await page.wait_for_load_state("domcontentloaded")
        await asyncio.sleep(3)

        current_url = page.url

        if "login" in current_url or "checkpoint" in current_url:
            console.print("[red]✗ Las cookies no funcionaron — Facebook sigue pidiendo login.[/]")
            console.print("\n[yellow]Posibles causas:[/]")
            console.print("  • Las cookies expiraron (cierra sesión y vuelve a exportar)")
            console.print("  • Exportaste las cookies estando deslogueado")
            console.print("  • Usaste Cookie-Editor en otro perfil de Chrome")
        else:
            console.print("[green bold]✓ Sesión verificada correctamente.[/]")
            console.print(f"  URL actual: {current_url}")
            console.print("\n[green]Ahora puedes correr:[/]  python main.py scrape")

        await asyncio.sleep(2)
        await context.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        console.print("[red]Uso:[/] python setup_session.py ruta\\a\\cookies.json")
        console.print("\nEjemplo:")
        console.print("  python setup_session.py cookies.json")
        sys.exit(1)

    path = Path(sys.argv[1])
    if not path.exists():
        console.print(f"[red]Archivo no encontrado:[/] {path}")
        sys.exit(1)

    asyncio.run(import_cookies(path))
