# 📱 iPhone Marketplace Intelligence — Santa Cruz & Cochabamba

Plataforma de inteligencia de precios para el mercado de iPhones usados en Bolivia (Facebook Marketplace). Construida para resolver un problema real de negocio: **comparar el precio de reventa del mercado contra el costo de cada proveedor antes de comprar**, maximizando el margen por unidad en un negocio de importación y venta mayorista de smartphones.

**[🔗 Ver la app en vivo](https://iphone-scz.vercel.app)**

## Qué resuelve

Los vendedores en Facebook Marketplace publican precios en texto libre, sin estructura, con errores, datos incompletos y en ocasiones falsos (precios en cero, números absurdos, equipos bloqueados). Esta plataforma:

1. **Scrapea** anuncios (vía Apify o un scraper propio en Python con Playwright)
2. **Limpia y clasifica automáticamente** cada anuncio: modelo, capacidad, color, % de batería, tipo de SIM, condición
3. **Detecta anomalías**: precios falsos, equipos bloqueados/bypass, defectos (pantalla o batería cambiada) — usando reglas con manejo de negaciones lingüísticas ("nada de bypass" ≠ bypass)
4. **Calcula métricas de mercado**: precio promedio por modelo y capacidad, precio por m² (en el proyecto hermano de alquileres), impacto de la batería en el precio mediante **regresión lineal con R²**, impacto de defectos en el precio
5. Permite **corregir, editar o eliminar** anuncios manualmente, con una lista negra que excluye anuncios descartados de futuros scrapings

## Stack técnico

- **Frontend/Backend**: Next.js 14 (App Router), TypeScript, Tailwind CSS, Recharts
- **Base de datos**: Supabase (PostgreSQL) — esquema con triggers para histórico de precios automático, RLS
- **Scraping**: Python + Playwright (scraper propio) y Apify (bajo demanda vía botón en la UI)
- **Motor de limpieza de datos**: reglas de extracción por regex en español/inglés, portadas en paralelo a TypeScript y Python, con más de 15 atributos detectados por anuncio
- **Deploy**: Vercel

## Capacidades analíticas

- Dashboard con KPIs, distribución por modelo, rango de precios (min/prom/máx) por variante
- Regresión lineal batería-vs-precio con coeficiente de determinación (R²) para medir la fuerza de la relación
- Comparación de precio por tipo de SIM (eSIM / chip físico / híbrido)
- Normalización de colores oficiales por modelo (traducciones y errores → nombre oficial de Apple)
- Filtro geográfico multi-ciudad
- Importación de datos externos (Excel/CSV/JSON) con detección automática de formato y de-duplicación por URL

---

*Proyecto personal desarrollado para mi propio negocio de importación y venta mayorista de smartphones, con asistencia de IA (Claude) como acelerador de desarrollo.*
