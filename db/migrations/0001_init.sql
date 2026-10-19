-- =============================================================================
--  Expresso Prime — Schema inicial (Neon Postgres)
--
--  Migrado do Supabase. O que mudou de arquitetura:
--
--  * O navegador NUNCA fala com o banco. Todo acesso passa pelo servidor
--    (Server Actions / queries com Drizzle), que autoriza por papel antes de
--    consultar. Por isso não há RLS aqui: a barreira é a camada de servidor.
--  * O login é do Neon Auth (schema `neon_auth`). `profiles` liga o usuário do
--    Auth (auth_user_id) ao papel do app — o papel vive SÓ aqui, uma fonte única.
--  * Quem está agindo chega ao banco por `set_config('app.user_id', ...)` dentro
--    da transação (ver src/db/index.ts → withUser). Triggers de autoria e
--    auditoria leem por `public.app_user_id()`.
--  * As regras de negócio continuam no banco (lotação, receita automática,
--    cancelamento em cascata, log de embarque, auditoria): são invariantes que
--    nenhum caminho de escrita pode pular.
-- =============================================================================

create extension if not exists pg_trgm;
create extension if not exists unaccent;

-- -----------------------------------------------------------------------------
--  Enums
-- -----------------------------------------------------------------------------

create type public.user_role        as enum ('admin', 'driver');
create type public.trip_status      as enum ('scheduled', 'boarding', 'in_progress', 'completed', 'cancelled');
create type public.boarding_status  as enum ('pending', 'boarded', 'absent', 'cancelled');
create type public.payment_method   as enum ('pix', 'cash', 'card', 'pending');
create type public.transaction_type as enum ('income', 'expense');
create type public.checkin_method   as enum ('manual', 'qrcode');

-- -----------------------------------------------------------------------------
--  Utilitários
-- -----------------------------------------------------------------------------

-- unaccent() é STABLE e um índice exige IMMUTABLE ("jose" encontra "José").
create or replace function public.f_unaccent(text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select public.unaccent('public.unaccent'::regdictionary, $1)
$$;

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

-- Perfil de quem está agindo nesta transação (definido pelo servidor).
create or replace function public.app_user_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

-- "Hoje" no horário de Brasília — o servidor do banco está em UTC.
create or replace function public.sp_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- -----------------------------------------------------------------------------
--  profiles — usuários do app (admin ou motorista), ligados ao Neon Auth
-- -----------------------------------------------------------------------------

create table public.profiles (
  id           uuid        primary key default gen_random_uuid(),
  auth_user_id text        not null unique,
  full_name    text        not null check (length(trim(full_name)) >= 2),
  email        text        not null unique,
  phone        text,
  role         public.user_role not null default 'driver',
  avatar_url   text,
  is_active    boolean     not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on column public.profiles.auth_user_id is 'id do usuário em neon_auth (Neon Auth / Better Auth).';
comment on column public.profiles.role is 'Única fonte do papel no app. O servidor autoriza por esta coluna.';

create index profiles_role_idx on public.profiles (role) where is_active;

create trigger set_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  drivers
-- -----------------------------------------------------------------------------

create table public.drivers (
  id             uuid        primary key default gen_random_uuid(),
  profile_id     uuid        not null unique references public.profiles (id) on delete cascade,
  cpf            text        check (cpf ~ '^\d{11}$'),
  birth_date     date,
  cnh_number     text,
  cnh_category   text,
  cnh_expires_at date,
  cnh_file_path  text,
  notes          text,
  is_active      boolean     not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);

create unique index drivers_cpf_key on public.drivers (cpf)
  where deleted_at is null and cpf is not null;
create index drivers_active_idx on public.drivers (is_active) where deleted_at is null;
create index drivers_cnh_expiry_idx on public.drivers (cnh_expires_at) where deleted_at is null;

create trigger set_updated_at before update on public.drivers
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  vehicles
-- -----------------------------------------------------------------------------

create table public.vehicles (
  id         uuid        primary key default gen_random_uuid(),
  plate      text        not null check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  brand      text        not null,
  model      text        not null,
  year       smallint    check (year between 1950 and 2100),
  color      text,
  capacity   smallint    not null check (capacity between 1 and 100),
  renavam    text,
  chassis    text,
  notes      text,
  is_active  boolean     not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index vehicles_plate_key on public.vehicles (plate) where deleted_at is null;
create index vehicles_search_idx on public.vehicles
  using gin (public.f_unaccent(plate || ' ' || brand || ' ' || model) gin_trgm_ops);

create trigger set_updated_at before update on public.vehicles
  for each row execute function public.tg_set_updated_at();

create table public.vehicle_documents (
  id         uuid        primary key default gen_random_uuid(),
  vehicle_id uuid        not null references public.vehicles (id) on delete cascade,
  type       text        not null,
  file_path  text        not null,
  expires_at date,
  created_by uuid        references public.profiles (id) on delete set null default public.app_user_id(),
  created_at timestamptz not null default now()
);

create index vehicle_documents_vehicle_idx on public.vehicle_documents (vehicle_id);
create index vehicle_documents_expiry_idx on public.vehicle_documents (expires_at);

-- -----------------------------------------------------------------------------
--  routes
-- -----------------------------------------------------------------------------

create table public.routes (
  id                uuid        primary key default gen_random_uuid(),
  origin_city       text        not null,
  origin_state      text        not null check (origin_state ~ '^[A-Z]{2}$'),
  destination_city  text        not null,
  destination_state text        not null check (destination_state ~ '^[A-Z]{2}$'),
  name              text        generated always as (origin_city || ' → ' || destination_city) stored,
  distance_km       numeric(8,2) check (distance_km >= 0),
  duration_minutes  integer     check (duration_minutes >= 0),
  default_price     numeric(10,2) not null default 0 check (default_price >= 0),
  is_active         boolean     not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint routes_origin_differs_destination
    check (origin_city <> destination_city or origin_state <> destination_state)
);

create unique index routes_unique_key on public.routes
  (public.f_unaccent(lower(origin_city)), origin_state, public.f_unaccent(lower(destination_city)), destination_state)
  where deleted_at is null;
create index routes_search_idx on public.routes
  using gin (public.f_unaccent(origin_city || ' ' || destination_city) gin_trgm_ops);

create trigger set_updated_at before update on public.routes
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  passengers
-- -----------------------------------------------------------------------------

create table public.passengers (
  id                 uuid        primary key default gen_random_uuid(),
  full_name          text        not null check (length(trim(full_name)) >= 2),
  phone              text        not null check (phone ~ '^\d{10,11}$'),
  cpf                text        check (cpf ~ '^\d{11}$'),
  city               text        not null,
  address            text,
  birth_date         date,
  notes              text,
  document_file_path text,
  created_by         uuid        references public.profiles (id) on delete set null default public.app_user_id(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);

create unique index passengers_cpf_key on public.passengers (cpf)
  where deleted_at is null and cpf is not null;
create index passengers_city_idx on public.passengers (public.f_unaccent(lower(city))) where deleted_at is null;
create index passengers_search_idx on public.passengers
  using gin (public.f_unaccent(full_name || ' ' || phone || ' ' || coalesce(cpf, '')) gin_trgm_ops);

create trigger set_updated_at before update on public.passengers
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  trips
-- -----------------------------------------------------------------------------

create table public.trips (
  id           uuid        primary key default gen_random_uuid(),
  code         text        not null unique,
  route_id     uuid        not null references public.routes (id)   on delete restrict,
  vehicle_id   uuid        not null references public.vehicles (id) on delete restrict,
  driver_id    uuid        not null references public.drivers (id)  on delete restrict,
  departure_at timestamptz not null,
  arrival_at   timestamptz,
  -- Horários REAIS, carimbados quando o motorista inicia e finaliza a viagem.
  started_at   timestamptz,
  finished_at  timestamptz,
  status       public.trip_status not null default 'scheduled',
  seats_total  smallint    not null check (seats_total between 1 and 100),
  notes        text,
  created_by   uuid        references public.profiles (id) on delete set null default public.app_user_id(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  constraint trips_arrival_after_departure check (arrival_at is null or arrival_at > departure_at)
);

create index trips_departure_idx on public.trips (departure_at desc) where deleted_at is null;
create index trips_status_idx    on public.trips (status, departure_at) where deleted_at is null;
create index trips_driver_idx    on public.trips (driver_id, departure_at desc) where deleted_at is null;
create index trips_vehicle_idx   on public.trips (vehicle_id, departure_at desc) where deleted_at is null;
create index trips_route_idx     on public.trips (route_id) where deleted_at is null;

create trigger set_updated_at before update on public.trips
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  trip_passengers — a venda + o embarque
-- -----------------------------------------------------------------------------

create table public.trip_passengers (
  id              uuid        primary key default gen_random_uuid(),
  trip_id         uuid        not null references public.trips (id)      on delete cascade,
  passenger_id    uuid        not null references public.passengers (id) on delete restrict,
  seat_number     smallint    check (seat_number > 0),
  price           numeric(10,2) not null default 0 check (price >= 0),
  payment_method  public.payment_method   not null default 'pending',
  boarding_status public.boarding_status  not null default 'pending',
  boarded_at      timestamptz,
  boarded_by      uuid        references public.profiles (id) on delete set null,
  pickup_point    text,
  notes           text,
  created_by      uuid        references public.profiles (id) on delete set null default public.app_user_id(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint trip_passengers_trip_id_passenger_id_key unique (trip_id, passenger_id)
);

create unique index trip_passengers_seat_key on public.trip_passengers (trip_id, seat_number)
  where seat_number is not null and boarding_status <> 'cancelled';
create index trip_passengers_trip_idx      on public.trip_passengers (trip_id);
create index trip_passengers_passenger_idx on public.trip_passengers (passenger_id);
create index trip_passengers_boarding_idx  on public.trip_passengers (trip_id, boarding_status);

create trigger set_updated_at before update on public.trip_passengers
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  checkins — log imutável de embarque (e chave de idempotência offline)
-- -----------------------------------------------------------------------------

create table public.checkins (
  id                uuid        primary key default gen_random_uuid(),
  trip_passenger_id uuid        not null references public.trip_passengers (id) on delete cascade,
  previous_status   public.boarding_status,
  status            public.boarding_status not null,
  method            public.checkin_method  not null default 'manual',
  client_event_id   uuid        unique,
  created_by        uuid        references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);

create index checkins_trip_passenger_idx on public.checkins (trip_passenger_id, created_at desc);

-- -----------------------------------------------------------------------------
--  Financeiro
-- -----------------------------------------------------------------------------

create table public.categories (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  type       public.transaction_type not null,
  color      text        not null default '#64748b',
  icon       text,
  is_system  boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_type_key unique (name, type)
);

create trigger set_updated_at before update on public.categories
  for each row execute function public.tg_set_updated_at();

create table public.transactions (
  id                uuid        primary key default gen_random_uuid(),
  type              public.transaction_type not null,
  category_id       uuid        not null references public.categories (id) on delete restrict,
  description       text        not null,
  amount            numeric(12,2) not null check (amount > 0),
  occurred_on       date        not null default public.sp_today(),
  payment_method    public.payment_method,
  trip_id           uuid        references public.trips (id) on delete set null,
  trip_passenger_id uuid        unique references public.trip_passengers (id) on delete cascade,
  attachment_path   text,
  is_auto           boolean     not null default false,
  is_settled        boolean     not null default true,
  created_by        uuid        references public.profiles (id) on delete set null default public.app_user_id(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint transactions_auto_requires_ticket
    check (not is_auto or trip_passenger_id is not null)
);

create index transactions_occurred_idx on public.transactions (occurred_on desc) where deleted_at is null;
create index transactions_type_idx     on public.transactions (type, occurred_on desc) where deleted_at is null;
create index transactions_category_idx on public.transactions (category_id) where deleted_at is null;
create index transactions_trip_idx     on public.transactions (trip_id) where deleted_at is null;

create trigger set_updated_at before update on public.transactions
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  Sistema
-- -----------------------------------------------------------------------------

create table public.notifications (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references public.profiles (id) on delete cascade,
  title      text        not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_unread_idx on public.notifications (user_id, created_at desc)
  where read_at is null;

create table public.activity_logs (
  id         bigint      primary key generated always as identity,
  actor_id   uuid        references public.profiles (id) on delete set null,
  table_name text        not null,
  record_id  uuid,
  action     text        not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data   jsonb,
  new_data   jsonb,
  created_at timestamptz not null default now()
);

create index activity_logs_record_idx  on public.activity_logs (table_name, record_id, created_at desc);
create index activity_logs_actor_idx   on public.activity_logs (actor_id, created_at desc);
create index activity_logs_created_idx on public.activity_logs (created_at desc);

-- =============================================================================
--  REGRAS DE NEGÓCIO
-- =============================================================================

-- trips: código curto e lotação herdada do veículo -----------------------------

create or replace function public.tg_trip_defaults()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_code text;
begin
  if new.seats_total is null then
    select capacity into new.seats_total from public.vehicles where id = new.vehicle_id;
  end if;

  if new.code is null then
    loop
      v_code := 'EP-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 5));
      exit when not exists (select 1 from public.trips where code = v_code);
    end loop;
    new.code := v_code;
  end if;

  return new;
end;
$$;

create trigger trip_defaults before insert on public.trips
  for each row execute function public.tg_trip_defaults();

-- Trocar o veículo atualiza a lotação (e recusa se não couber quem já comprou).
create or replace function public.tg_trip_vehicle_seats()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_capacity smallint;
  v_occupied integer;
begin
  if new.vehicle_id is distinct from old.vehicle_id
     and new.seats_total is not distinct from old.seats_total then
    select capacity into v_capacity from public.vehicles where id = new.vehicle_id;

    select count(*) into v_occupied
    from public.trip_passengers
    where trip_id = new.id and boarding_status <> 'cancelled';

    if v_occupied > v_capacity then
      raise exception 'O novo veículo tem % lugares, mas a viagem já tem % passageiros.',
        v_capacity, v_occupied using errcode = 'P0001';
    end if;

    new.seats_total := v_capacity;
  end if;
  return new;
end;
$$;

create trigger trip_vehicle_seats before update of vehicle_id on public.trips
  for each row execute function public.tg_trip_vehicle_seats();

-- Carimba os horários reais de início e fim.
create or replace function public.tg_trip_status_times()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status in ('boarding', 'in_progress') and new.started_at is null then
      new.started_at := now();
    elsif new.status = 'completed' and new.finished_at is null then
      new.finished_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger trip_status_times before update of status on public.trips
  for each row execute function public.tg_trip_status_times();

-- Lotação ------------------------------------------------------------------------

create or replace function public.tg_enforce_capacity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_seats    smallint;
  v_occupied integer;
begin
  if new.boarding_status = 'cancelled' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.boarding_status <> 'cancelled'
     and old.trip_id = new.trip_id then
    return new;
  end if;

  -- FOR UPDATE serializa vendas simultâneas do último assento.
  select seats_total into v_seats
  from public.trips where id = new.trip_id for update;

  select count(*) into v_occupied
  from public.trip_passengers
  where trip_id = new.trip_id
    and boarding_status <> 'cancelled'
    and id <> new.id;

  if v_occupied >= v_seats then
    raise exception 'Viagem lotada: % de % assentos ocupados.', v_occupied, v_seats
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger enforce_capacity before insert or update on public.trip_passengers
  for each row execute function public.tg_enforce_capacity();

-- Embarque: carimba quem e quando ------------------------------------------------

create or replace function public.tg_boarding_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.boarding_status is distinct from old.boarding_status then
    if new.boarding_status = 'boarded' then
      new.boarded_at := now();
      new.boarded_by := public.app_user_id();
    else
      new.boarded_at := null;
      new.boarded_by := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger boarding_touch before update on public.trip_passengers
  for each row execute function public.tg_boarding_touch();

-- Log de embarque: único ponto de escrita em `checkins` ----------------------------

create or replace function public.tg_log_checkin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.boarding_status is distinct from old.boarding_status then
    insert into public.checkins (
      trip_passenger_id, previous_status, status, method, client_event_id, created_by
    )
    values (
      new.id,
      old.boarding_status,
      new.boarding_status,
      coalesce(nullif(current_setting('app.checkin_method', true), '')::public.checkin_method, 'manual'),
      nullif(current_setting('app.checkin_event_id', true), '')::uuid,
      public.app_user_id()
    );
  end if;
  return new;
end;
$$;

create trigger log_checkin after update on public.trip_passengers
  for each row execute function public.tg_log_checkin();

-- Receita automática de passagem --------------------------------------------------
--  Uma transação de receita por passageiro-viagem, sincronizada com preço,
--  pagamento e status. A passagem NÃO se lança à mão no financeiro.

create or replace function public.tg_sync_ticket_revenue()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_category_id uuid;
  v_occurred_on date;
  v_passenger   text;
begin
  if new.price <= 0 or new.boarding_status = 'cancelled' then
    delete from public.transactions where trip_passenger_id = new.id;
    return new;
  end if;

  select id into v_category_id
  from public.categories where name = 'Passagens' and type = 'income';

  if v_category_id is null then
    raise exception 'Categoria de receita "Passagens" não encontrada. Recrie-a em Configurações.'
      using errcode = 'P0001';
  end if;

  select (departure_at at time zone 'America/Sao_Paulo')::date into v_occurred_on
  from public.trips where id = new.trip_id;

  select full_name into v_passenger
  from public.passengers where id = new.passenger_id;

  insert into public.transactions (
    type, category_id, description, amount, occurred_on, payment_method,
    trip_id, trip_passenger_id, is_auto, is_settled, created_by
  )
  values (
    'income', v_category_id, 'Passagem — ' || v_passenger, new.price, v_occurred_on,
    new.payment_method, new.trip_id, new.id, true,
    new.payment_method <> 'pending',
    coalesce(new.created_by, public.app_user_id())
  )
  on conflict (trip_passenger_id) do update set
    description    = excluded.description,
    amount         = excluded.amount,
    payment_method = excluded.payment_method,
    is_settled     = excluded.is_settled,
    occurred_on    = excluded.occurred_on,
    trip_id        = excluded.trip_id,
    deleted_at     = null;

  return new;
end;
$$;

create trigger sync_ticket_revenue
  after insert or update of price, payment_method, boarding_status, trip_id
  on public.trip_passengers
  for each row execute function public.tg_sync_ticket_revenue();

-- Viagem remarcada: a receita acompanha a nova data (no fuso de Brasília).
create or replace function public.tg_sync_revenue_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_new date := (new.departure_at at time zone 'America/Sao_Paulo')::date;
begin
  if v_new is distinct from (old.departure_at at time zone 'America/Sao_Paulo')::date then
    update public.transactions set occurred_on = v_new
    where trip_id = new.id and is_auto;
  end if;
  return new;
end;
$$;

create trigger sync_revenue_date after update of departure_at on public.trips
  for each row execute function public.tg_sync_revenue_date();

-- Viagem cancelada cancela as passagens (e o trigger acima remove a receita).
create or replace function public.tg_trip_cancel_cascade()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.trip_passengers
    set boarding_status = 'cancelled'
    where trip_id = new.id and boarding_status <> 'cancelled';
  end if;
  return new;
end;
$$;

create trigger trip_cancel_cascade after update of status on public.trips
  for each row execute function public.tg_trip_cancel_cascade();

-- =============================================================================
--  OPERAÇÕES TRANSACIONAIS (chamadas pelo servidor via SELECT)
-- =============================================================================

-- Check-in idempotente: a fila offline reenvia o mesmo evento sem duplicar.
-- A autorização (motorista dono da viagem) é feita no servidor antes da chamada.
create or replace function public.set_boarding_status(
  p_trip_passenger_id uuid,
  p_status            public.boarding_status,
  p_client_event_id   uuid default null,
  p_method            public.checkin_method default 'manual'
)
returns setof public.trip_passengers
language plpgsql
set search_path = ''
as $$
begin
  if p_client_event_id is not null
     and exists (select 1 from public.checkins where client_event_id = p_client_event_id) then
    return query select * from public.trip_passengers where id = p_trip_passenger_id;
    return;
  end if;

  perform set_config('app.checkin_method', p_method::text, true);
  perform set_config('app.checkin_event_id', coalesce(p_client_event_id::text, ''), true);

  begin
    return query
      update public.trip_passengers
      set boarding_status = p_status
      where id = p_trip_passenger_id
      returning *;
  exception when unique_violation then
    -- Outro envio do mesmo evento venceu a corrida: devolve o estado atual.
    return query select * from public.trip_passengers where id = p_trip_passenger_id;
  end;

  if not found then
    raise exception 'Passageiro não encontrado nesta viagem.' using errcode = 'P0001';
  end if;
end;
$$;

-- Adicionar passageiro à viagem: encontra-ou-cria o passageiro e vincula, numa
-- transação só. Deduplica por CPF e, sem CPF, por telefone + nome.
create or replace function public.add_passenger_to_trip(
  p_trip_id        uuid,
  p_full_name      text,
  p_phone          text,
  p_city           text,
  p_price          numeric,
  p_payment_method public.payment_method default 'pending',
  p_cpf            text default null,
  p_address        text default null,
  p_notes          text default null,
  p_pickup_point   text default null,
  p_seat_number    smallint default null
)
returns setof public.trip_passengers
language plpgsql
set search_path = ''
as $$
declare
  v_passenger_id uuid;
  v_row          public.trip_passengers;
begin
  if not exists (
    select 1 from public.trips
    where id = p_trip_id and deleted_at is null
      and status in ('scheduled', 'boarding', 'in_progress')
  ) then
    raise exception 'Esta viagem não está aberta para venda.' using errcode = 'P0001';
  end if;

  if p_cpf is not null then
    select id into v_passenger_id from public.passengers
    where cpf = p_cpf and deleted_at is null;
  end if;

  if v_passenger_id is null then
    select id into v_passenger_id from public.passengers
    where phone = p_phone
      and public.f_unaccent(lower(full_name)) = public.f_unaccent(lower(p_full_name))
      and deleted_at is null
    limit 1;
  end if;

  if v_passenger_id is null then
    insert into public.passengers (full_name, phone, cpf, city, address)
    values (p_full_name, p_phone, p_cpf, p_city, p_address)
    returning id into v_passenger_id;
  else
    update public.passengers
    set cpf     = coalesce(cpf, p_cpf),
        address = coalesce(address, p_address),
        city    = coalesce(nullif(city, ''), p_city)
    where id = v_passenger_id;
  end if;

  insert into public.trip_passengers as tp (
    trip_id, passenger_id, price, payment_method, notes, pickup_point, seat_number
  )
  values (
    p_trip_id, v_passenger_id, p_price, p_payment_method, p_notes, p_pickup_point, p_seat_number
  )
  on conflict (trip_id, passenger_id) do update set
    price           = excluded.price,
    payment_method  = excluded.payment_method,
    notes           = excluded.notes,
    pickup_point    = excluded.pickup_point,
    seat_number     = excluded.seat_number,
    boarding_status = 'pending'
  -- Só reativa quem estava cancelado. Venda ativa NÃO é sobrescrita em silêncio.
  where tp.boarding_status = 'cancelled'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Este passageiro já está nesta viagem.' using errcode = 'P0001';
  end if;

  return next v_row;
end;
$$;

-- =============================================================================
--  AUDITORIA
-- =============================================================================

create or replace function public.tg_audit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    v_old := null;           v_new := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);  v_new := null;
  else
    v_old := to_jsonb(old);  v_new := to_jsonb(new);
    if (v_old - 'updated_at') = (v_new - 'updated_at') then
      return null;
    end if;
  end if;

  insert into public.activity_logs (actor_id, table_name, record_id, action, old_data, new_data)
  values (
    public.app_user_id(), tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id')::uuid,
    tg_op, v_old, v_new
  );

  return null;
end;
$$;

create trigger audit after insert or update or delete on public.profiles
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.passengers
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.drivers
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.vehicles
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.routes
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.trips
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.trip_passengers
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.transactions
  for each row execute function public.tg_audit();
create trigger audit after insert or update or delete on public.categories
  for each row execute function public.tg_audit();

-- =============================================================================
--  NOTIFICAÇÕES AUTOMÁTICAS AO MOTORISTA
-- =============================================================================

create or replace function public.tg_notify_driver_on_trip()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_route      text;
  v_when       text;
  v_title      text;
begin
  select d.profile_id into v_profile_id from public.drivers d where d.id = new.driver_id;
  if v_profile_id is null then
    return new;
  end if;

  select r.name into v_route from public.routes r where r.id = new.route_id;
  v_when := to_char(new.departure_at at time zone 'America/Sao_Paulo', 'DD/MM às HH24:MI');

  if tg_op = 'INSERT' then
    v_title := 'Nova viagem atribuída';
  elsif new.driver_id is distinct from old.driver_id then
    v_title := 'Você assumiu uma viagem';
  elsif new.departure_at is distinct from old.departure_at then
    v_title := 'Viagem remarcada';
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    v_title := 'Viagem cancelada';
  else
    return new;
  end if;

  insert into public.notifications (user_id, title, body, link)
  values (v_profile_id, v_title, v_route || ' — partida ' || v_when, '/motorista/viagens/' || new.id);

  return new;
end;
$$;

create trigger notify_driver_on_trip
  after insert or update of driver_id, departure_at, status
  on public.trips
  for each row execute function public.tg_notify_driver_on_trip();

-- =============================================================================
--  BUSCA GLOBAL (⌘K) — só administradores chegam aqui (checado no servidor)
-- =============================================================================

create or replace function public.global_search(p_term text, p_limit integer default 8)
returns table (kind text, id uuid, title text, subtitle text)
language sql
stable
set search_path = ''
as $$
  with term as (select public.f_unaccent(lower(trim(p_term))) as q)
  (
    select 'passenger', p.id, p.full_name, p.city
    from public.passengers p, term
    where p.deleted_at is null
      and public.f_unaccent(lower(p.full_name || ' ' || p.phone || ' ' || coalesce(p.cpf, ''))) like '%' || term.q || '%'
    limit p_limit
  )
  union all
  (
    select 'trip', t.id, t.code || ' · ' || r.name,
      to_char(t.departure_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
    from public.trips t
    join public.routes r on r.id = t.route_id, term
    where t.deleted_at is null
      and (lower(t.code) like '%' || term.q || '%' or public.f_unaccent(lower(r.name)) like '%' || term.q || '%')
    order by t.departure_at desc
    limit p_limit
  )
  union all
  (
    select 'vehicle', v.id, v.plate, v.brand || ' ' || v.model
    from public.vehicles v, term
    where v.deleted_at is null
      and public.f_unaccent(lower(v.plate || ' ' || v.brand || ' ' || v.model)) like '%' || term.q || '%'
    limit p_limit
  )
  union all
  (
    select 'driver', d.id, pr.full_name, coalesce(pr.phone, '')
    from public.drivers d
    join public.profiles pr on pr.id = d.profile_id, term
    where d.deleted_at is null
      and public.f_unaccent(lower(pr.full_name)) like '%' || term.q || '%'
    limit p_limit
  )
  union all
  (
    select 'route', r.id, r.name, r.origin_state || ' → ' || r.destination_state
    from public.routes r, term
    where r.deleted_at is null
      and public.f_unaccent(lower(r.name)) like '%' || term.q || '%'
    limit p_limit
  );
$$;

-- =============================================================================
--  VIEWS
-- =============================================================================

create view public.v_trip_details as
select
  t.id, t.code, t.departure_at, t.arrival_at, t.started_at, t.finished_at,
  t.status, t.seats_total, t.notes, t.created_at,

  t.route_id,
  r.name              as route_name,
  r.origin_city, r.origin_state, r.destination_city, r.destination_state,
  r.distance_km, r.duration_minutes,
  r.default_price     as route_default_price,

  t.vehicle_id,
  v.plate             as vehicle_plate,
  v.brand             as vehicle_brand,
  v.model             as vehicle_model,

  t.driver_id,
  pr.id               as driver_profile_id,
  pr.full_name        as driver_name,
  pr.phone            as driver_phone,
  pr.avatar_url       as driver_avatar_url,

  coalesce(agg.passengers_count, 0)::int            as passengers_count,
  coalesce(agg.boarded_count, 0)::int               as boarded_count,
  coalesce(agg.absent_count, 0)::int                as absent_count,
  coalesce(agg.revenue, 0)::numeric(12,2)           as revenue,
  coalesce(agg.pending_amount, 0)::numeric(12,2)    as pending_amount,
  (t.seats_total - coalesce(agg.passengers_count, 0))::int as seats_available
from public.trips t
join public.routes   r  on r.id  = t.route_id
join public.vehicles v  on v.id  = t.vehicle_id
join public.drivers  d  on d.id  = t.driver_id
join public.profiles pr on pr.id = d.profile_id
left join lateral (
  select
    count(*) filter (where tp.boarding_status <> 'cancelled')       as passengers_count,
    count(*) filter (where tp.boarding_status = 'boarded')          as boarded_count,
    count(*) filter (where tp.boarding_status = 'absent')           as absent_count,
    sum(tp.price) filter (where tp.boarding_status <> 'cancelled')  as revenue,
    sum(tp.price) filter (where tp.boarding_status <> 'cancelled'
                            and tp.payment_method = 'pending')      as pending_amount
  from public.trip_passengers tp
  where tp.trip_id = t.id
) agg on true
where t.deleted_at is null;

create view public.v_trip_passenger_details as
select
  tp.id, tp.trip_id, tp.passenger_id, tp.seat_number, tp.price, tp.payment_method,
  tp.boarding_status, tp.boarded_at, tp.pickup_point, tp.notes, tp.created_at,
  p.full_name, p.phone, p.cpf, p.city, p.address, p.document_file_path
from public.trip_passengers tp
join public.passengers p on p.id = tp.passenger_id;

create view public.v_financial_monthly as
select
  date_trunc('month', occurred_on)::date                                    as month,
  sum(amount) filter (where type = 'income')::numeric(12,2)                 as income,
  sum(amount) filter (where type = 'income' and is_settled)::numeric(12,2)  as income_settled,
  sum(amount) filter (where type = 'expense')::numeric(12,2)                as expense,
  (coalesce(sum(amount) filter (where type = 'income'), 0)
   - coalesce(sum(amount) filter (where type = 'expense'), 0))::numeric(12,2) as profit
from public.transactions
where deleted_at is null
group by 1;

create view public.v_financial_by_category as
select
  date_trunc('month', t.occurred_on)::date as month,
  c.id as category_id, c.name as category_name, c.type, c.color,
  sum(t.amount)::numeric(12,2) as total,
  count(*)::int as entries
from public.transactions t
join public.categories c on c.id = t.category_id
where t.deleted_at is null
group by 1, 2, 3, 4, 5;

create view public.v_dashboard_admin as
select
  (select count(*) from public.trips
    where deleted_at is null
      and (departure_at at time zone 'America/Sao_Paulo')::date = public.sp_today())::int as trips_today,
  (select count(*) from public.trips
    where deleted_at is null and status = 'in_progress')::int                          as trips_in_progress,
  (select count(*) from public.trip_passengers tp
     join public.trips t on t.id = tp.trip_id
    where t.deleted_at is null
      and (t.departure_at at time zone 'America/Sao_Paulo')::date = public.sp_today()
      and tp.boarding_status <> 'cancelled')::int                                      as passengers_today,
  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income'
      and occurred_on = public.sp_today())::numeric(12,2)                              as revenue_today,
  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income'
      and occurred_on >= date_trunc('month', public.sp_today()))::numeric(12,2)        as revenue_month,
  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'expense'
      and occurred_on >= date_trunc('month', public.sp_today()))::numeric(12,2)        as expense_month,
  (select coalesce(sum(amount) filter (where type = 'income'), 0)
        - coalesce(sum(amount) filter (where type = 'expense'), 0)
     from public.transactions
    where deleted_at is null
      and occurred_on >= date_trunc('month', public.sp_today()))::numeric(12,2)        as profit_month,
  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income' and not is_settled)::numeric(12,2)    as receivable,
  (select count(*) from public.trip_passengers tp
     join public.trips t on t.id = tp.trip_id
    where t.deleted_at is null
      and (t.departure_at at time zone 'America/Sao_Paulo')::date >= date_trunc('month', public.sp_today())
      and tp.boarding_status <> 'cancelled')::int                                      as passengers_month,
  (select count(distinct t.driver_id) from public.trips t
    where t.deleted_at is null and t.status in ('boarding', 'in_progress'))::int       as drivers_on_road;

create view public.v_driver_details as
select
  d.id, d.profile_id, d.cpf, d.birth_date, d.cnh_number, d.cnh_category,
  d.cnh_expires_at, d.cnh_file_path, d.notes, d.is_active, d.created_at,
  p.full_name, p.email, p.phone, p.avatar_url,
  (d.cnh_expires_at is not null and d.cnh_expires_at < public.sp_today())         as cnh_expired,
  (d.cnh_expires_at is not null
     and d.cnh_expires_at >= public.sp_today()
     and d.cnh_expires_at <= public.sp_today() + 30)                              as cnh_expiring_soon,
  coalesce(t.trips_count, 0)::int                                                 as trips_count,
  t.next_departure_at
from public.drivers d
join public.profiles p on p.id = d.profile_id
left join lateral (
  select
    count(*) as trips_count,
    min(tr.departure_at) filter (
      where tr.departure_at >= now() and tr.status <> 'cancelled'
    ) as next_departure_at
  from public.trips tr
  where tr.driver_id = d.id and tr.deleted_at is null
) t on true
where d.deleted_at is null;

-- =============================================================================
--  SEED — categorias financeiras padrão
--  "Passagens" é is_system: o trigger de receita depende dela pelo nome.
-- =============================================================================

insert into public.categories (name, type, color, icon, is_system) values
  ('Passagens',        'income',  '#10b981', 'ticket',       true),
  ('Fretamento',       'income',  '#06b6d4', 'bus',          false),
  ('Encomendas',       'income',  '#8b5cf6', 'package',      false),
  ('Outras entradas',  'income',  '#64748b', 'plus-circle',  false),
  ('Combustível',      'expense', '#f59e0b', 'fuel',         false),
  ('Pedágio',          'expense', '#3b82f6', 'coins',        false),
  ('Alimentação',      'expense', '#ef4444', 'utensils',     false),
  ('Hospedagem',       'expense', '#a855f7', 'bed',          false),
  ('Manutenção',       'expense', '#0ea5e9', 'wrench',       false),
  ('Lavagem',          'expense', '#14b8a6', 'droplets',     false),
  ('Salários',         'expense', '#f97316', 'users',        false),
  ('Impostos e taxas', 'expense', '#dc2626', 'landmark',     false),
  ('Outras saídas',    'expense', '#64748b', 'minus-circle', false)
on conflict (name, type) do nothing;
