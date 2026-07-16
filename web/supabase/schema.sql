-- Esquema de la base de datos para iPhone Marketplace SCZ
-- Ejecutar en Supabase → SQL Editor → New query → pegar todo → Run

-- ── Tabla principal: estado actual de cada anuncio ──────────────────────────
create table if not exists listings (
  id                  bigint generated always as identity primary key,
  source_id           text unique not null,
  listing_url         text,
  data_source         text,
  title               text,
  description         text,
  price               numeric,
  price_original      numeric,
  price_status        text,
  currency            text default 'BOB',
  location            text,
  image_urls          jsonb default '[]'::jsonb,
  posted_at           timestamptz,
  is_active           boolean default true,
  is_sold             boolean default false,
  model               text,
  storage_gb          integer,
  color               text,
  battery_health_pct  integer,
  condition           text,
  is_unlocked         boolean,
  has_damage          boolean default false,
  is_blocked          boolean default false,
  parse_confidence    numeric default 0,
  needs_review        boolean default false,
  first_seen_at       timestamptz default now(),
  scraped_at          timestamptz,
  sold_at             timestamptz,
  updated_at          timestamptz default now()
);

create index if not exists idx_listings_model     on listings(model);
create index if not exists idx_listings_active     on listings(is_active);
create index if not exists idx_listings_review     on listings(needs_review);

-- ── Histórico de precios: una fila por cada cambio de precio ────────────────
create table if not exists price_history (
  id          bigint generated always as identity primary key,
  source_id   text not null references listings(source_id) on delete cascade,
  price       numeric,
  currency    text,
  price_status text,
  recorded_at timestamptz default now()
);

create index if not exists idx_price_history_source on price_history(source_id);

-- ── Lista negra: anuncios eliminados que no deben volver a entrar ────────────
create table if not exists excluded_listings (
  id          bigint generated always as identity primary key,
  source_id   text unique,
  listing_url text,
  reason      text,
  excluded_at timestamptz default now()
);

-- ── Trigger: registrar en price_history cuando el precio cambia ─────────────
-- AFTER insert/update: la fila de listings ya existe, así el FK no falla.
create or replace function track_price_change()
returns trigger as $$
begin
  if (tg_op = 'INSERT') then
    insert into price_history(source_id, price, currency, price_status)
    values (new.source_id, new.price, new.currency, new.price_status);
  elsif (new.price is distinct from old.price) then
    insert into price_history(source_id, price, currency, price_status)
    values (new.source_id, new.price, new.currency, new.price_status);
  end if;
  return null;
end;
$$ language plpgsql;

drop trigger if exists trg_track_price on listings;
create trigger trg_track_price
  after insert or update on listings
  for each row execute function track_price_change();

-- updated_at automático en cada actualización
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at := now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_updated_at on listings;
create trigger trg_updated_at
  before update on listings
  for each row execute function set_updated_at();

-- ── Seguridad: lectura pública, escritura solo con service key ──────────────
alter table listings          enable row level security;
alter table price_history     enable row level security;
alter table excluded_listings enable row level security;
-- (excluded_listings sin policies: solo el service_role la lee/escribe)

-- ── Configuración (clave-valor): tipo de cambio USD, etc. ────────────────────
create table if not exists settings (
  key   text primary key,
  value text
);
insert into settings(key, value) values ('usd_rate', '6.96')
  on conflict (key) do nothing;
alter table settings enable row level security;
drop policy if exists "lectura publica settings" on settings;
create policy "lectura publica settings" on settings for select using (true);

drop policy if exists "lectura pública listings" on listings;
create policy "lectura pública listings" on listings
  for select using (true);

drop policy if exists "lectura pública price_history" on price_history;
create policy "lectura pública price_history" on price_history
  for select using (true);
-- (Sin policies de insert/update/delete: solo el service_role puede escribir.)
