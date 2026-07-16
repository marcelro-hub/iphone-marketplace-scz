# iPhone Marketplace SCZ — Guía de puesta en marcha

App de seguimiento de precios de iPhones en Facebook Marketplace (Santa Cruz de la Sierra).

```
scraper/   → Python: scraping (Playwright) + enriquecimiento + subida a Supabase
web/       → Next.js: dashboard, anuncios, panel de revisión, botón Apify
```

## Flujo de datos

```
Apify (o scraper local)  →  JSON enriquecido  →  Supabase  →  Dashboard (Vercel)
                                  ↑                              │
                          botón "Actualizar datos" ─────────────┘
```

---

## 1. Supabase (base de datos) — ~5 min

1. Creá una cuenta gratis en https://supabase.com → **New project**.
2. Cuando esté listo, andá a **SQL Editor → New query**.
3. Pegá TODO el contenido de [`web/supabase/schema.sql`](web/supabase/schema.sql) y dale **Run**.
4. Andá a **Project Settings → API** y copiá:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key (secreta) → `SUPABASE_SERVICE_KEY`

## 2. Cargar los datos actuales a Supabase

En `scraper/`, agregá a tu `.env`:
```
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...   (service_role)
```
Luego:
```bash
cd scraper
pip install requests python-dotenv
python upload_supabase.py        # sube el JSON más reciente de output/
```

## 3. Apify (botón "Actualizar datos")

1. En https://console.apify.com → **Settings → API & Integrations** → copiá tu **API token**.
2. Verificá que [`web/apify-input.json`](web/apify-input.json) tenga el MISMO input que tu run que funcionó
   (en Apify: abrí un run exitoso → pestaña **Input** → ver como JSON → copiá acá).

## 4. Correr la web localmente

```bash
cd web
cp .env.local.example .env.local      # y completá los valores
npm install
npm run dev                            # http://localhost:3000
```

`.env.local`:
```
APIFY_TOKEN=...
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_KEY=...
```

## 5. Deploy en Vercel

1. Subí el proyecto a GitHub (o usá `vercel` CLI).
2. En https://vercel.com → **New Project** → importá el repo.
3. **Root Directory**: `web`
4. En **Environment Variables** pegá las 4 variables de `.env.local`.
5. **Deploy**. Para dominio propio: **Settings → Domains → Add**.

> En Vercel la app lee SIEMPRE de Supabase (no hay archivos locales). Por eso el paso 2 es
> obligatorio antes del primer deploy, para que el dashboard tenga datos.
