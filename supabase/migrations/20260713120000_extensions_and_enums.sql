-- =============================================================================
--  Expresso Prime — 01. Extensões, enums e utilitários
-- =============================================================================

create extension if not exists "pgcrypto"  with schema extensions;
create extension if not exists "pg_trgm"   with schema extensions;
create extension if not exists "unaccent"  with schema extensions;

-- -----------------------------------------------------------------------------
--  Enums do domínio
-- -----------------------------------------------------------------------------

create type public.user_role        as enum ('admin', 'driver');
create type public.trip_status      as enum ('scheduled', 'boarding', 'in_progress', 'completed', 'cancelled');
create type public.boarding_status  as enum ('pending', 'boarded', 'absent', 'cancelled');
create type public.payment_method   as enum ('pix', 'cash', 'card', 'pending');
create type public.transaction_type as enum ('income', 'expense');
create type public.checkin_method   as enum ('manual', 'qrcode');

-- -----------------------------------------------------------------------------
--  unaccent() é STABLE, e um índice exige IMMUTABLE.
--  Este wrapper permite indexar buscas que ignoram acentos
--  ("jose" encontra "José").
-- -----------------------------------------------------------------------------

create or replace function public.f_unaccent(text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, $1)
$$;

-- -----------------------------------------------------------------------------
--  updated_at automático
-- -----------------------------------------------------------------------------

create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
