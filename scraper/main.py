"""
CLI del scraper de Facebook Marketplace.

Comandos:
  python main.py login                        -- Login manual en FB (primera vez)
  python main.py scrape                       -- Scraping completo (todos los modelos)
  python main.py scrape --query "iphone 13"   -- Scraping de un modelo específico
  python main.py import-file datos.json       -- Importar export de Apify (JSON/CSV/Excel)
  python main.py list-output                  -- Lista los archivos JSON generados
"""
import asyncio
import json
from pathlib import Path

import click
from rich.console import Console
from rich.table import Table

from config import SEARCH_QUERIES, OUTPUT_DIR
from fb_scraper import FBScraper

console = Console()


@click.group()
def cli():
    pass


@cli.command()
def login():
    """Abre el browser para hacer login manual en Facebook (solo necesario la primera vez)."""
    async def _run():
        scraper = FBScraper()
        await scraper.start()
        try:
            if await scraper.is_logged_in():
                console.print("[green]✓ Ya hay una sesión activa. No necesitas hacer login de nuevo.[/]")
            else:
                await scraper.wait_for_manual_login()
                console.print("[green]✓ Sesión guardada. Ya puedes correr: python main.py scrape[/]")
        finally:
            await scraper.stop()

    asyncio.run(_run())


@cli.command()
@click.option(
    "--query", "-q",
    multiple=True,
    help="Query específico (puede usarse varias veces). Sin esta opción corre todos los modelos.",
)
@click.option(
    "--headless/--headed",
    default=None,
    help="Fuerza modo headless o headed. Por defecto usa el valor del .env.",
)
def scrape(query, headless):
    """Ejecuta el scraping de iPhones en Facebook Marketplace."""
    import config
    if headless is not None:
        config.HEADLESS = headless

    queries = list(query) if query else SEARCH_QUERIES

    console.print(f"\n[bold]iPhone Marketplace Scraper[/]")
    console.print(f"Queries: {queries}")
    console.print(f"Modo: {'headless' if config.HEADLESS else 'headed (browser visible)'}\n")

    async def _run():
        scraper = FBScraper()
        await scraper.start()
        try:
            results = await scraper.run(queries)
            _print_summary(results)
        finally:
            await scraper.stop()

    asyncio.run(_run())


@cli.command("import-file")
@click.argument("filepath", type=click.Path(exists=True))
def import_file_cmd(filepath):
    """
    Importa un archivo de Apify o cualquier fuente externa (JSON, CSV, Excel).
    Extrae precios de la descripción cuando el campo price está vacío.
    """
    from importer import import_file
    out_path = import_file(Path(filepath))
    console.print(f"\n[dim]Para ver el resumen: python main.py list-output[/]")


@cli.command("list-output")
def list_output():
    """Lista los archivos JSON generados en la carpeta output/."""
    files = sorted(OUTPUT_DIR.glob("*.json"), reverse=True)
    if not files:
        console.print("[yellow]No hay archivos de output todavía. Corre: python main.py scrape[/]")
        return

    table = Table(title="Archivos de output")
    table.add_column("Archivo",   style="cyan")
    table.add_column("Anuncios",  justify="right")
    table.add_column("Tamaño",    justify="right")
    table.add_column("Fecha",     style="dim")

    for f in files:
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            total = data.get("total", "?")
            date  = data.get("scraped_at", "?")[:19].replace("T", " ")
        except Exception:
            total = "?"
            date  = "?"
        size_kb = f.stat().st_size // 1024
        table.add_row(f.name, str(total), f"{size_kb} KB", date)

    console.print(table)


def _print_summary(results: list[dict]):
    if not results:
        console.print("[yellow]No se obtuvieron resultados.[/]")
        return

    console.print(f"\n[bold]Resumen del scraping[/]")

    # Modelos encontrados
    models: dict[str, int] = {}
    prices = [r["price"] for r in results if r.get("price")]
    batteries = [r["battery_health_pct"] for r in results if r.get("battery_health_pct")]

    for r in results:
        m = r.get("model") or "Sin modelo detectado"
        models[m] = models.get(m, 0) + 1

    table = Table(title="Modelos encontrados")
    table.add_column("Modelo", style="cyan")
    table.add_column("Anuncios", justify="right")
    for model, count in sorted(models.items(), key=lambda x: -x[1]):
        table.add_row(model, str(count))
    console.print(table)

    if prices:
        console.print(f"  Precio mínimo: [green]${min(prices):,.0f}[/]")
        console.print(f"  Precio máximo: [red]${max(prices):,.0f}[/]")
        console.print(f"  Precio promedio: [yellow]${sum(prices)/len(prices):,.0f}[/]")
    if batteries:
        console.print(f"  Batería promedio: [cyan]{sum(batteries)/len(batteries):.1f}%[/]")

    confidence = [r["parse_confidence"] for r in results]
    avg_conf = sum(confidence) / len(confidence) if confidence else 0
    console.print(f"  Confianza de parseo promedio: [magenta]{avg_conf:.0%}[/]")


if __name__ == "__main__":
    cli()
