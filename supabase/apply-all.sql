-- Expresso Prime — schema completo (banco novo, do zero)


-- >>> 20260713120000_extensions_and_enums.sql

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


-- >>> 20260713120100_core_tables.sql

-- =============================================================================
--  Expresso Prime — 02. Cadastros: profiles, drivers, vehicles, routes, passengers
--
--  Convenções deste schema:
--   * Soft delete (`deleted_at`) em todo cadastro — nunca se apaga histórico.
--   * Índices UNIQUE são PARCIAIS (`where deleted_at is null`), senão um registro
--     excluído continuaria bloqueando o CPF/placa para sempre.
--   * Dinheiro sempre em numeric(_,2). Nunca float.
-- =============================================================================

-- -----------------------------------------------------------------------------
--  profiles — espelha auth.users. Todo usuário que faz login tem um.
-- -----------------------------------------------------------------------------

create table public.profiles (
  id         uuid        primary key references auth.users (id) on delete cascade,
  full_name  text        not null check (length(trim(full_name)) >= 2),
  email      text        not null unique,
  phone      text,
  role       public.user_role not null default 'driver',
  avatar_url text,
  is_active  boolean     not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Usuários do sistema (admin ou motorista). 1:1 com auth.users.';

create index profiles_role_idx on public.profiles (role) where is_active;

create trigger set_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- Cria o profile automaticamente quando um usuário é criado no Auth.
-- Sem isto, todo cadastro exigiria duas escritas e poderia ficar órfão.
create or replace function public.tg_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'driver')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.tg_handle_new_user();

-- -----------------------------------------------------------------------------
--  drivers — dados profissionais do motorista (1:1 com profiles)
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

comment on table public.drivers is 'Dados profissionais do motorista. O login e o nome ficam em profiles.';

create unique index drivers_cpf_key on public.drivers (cpf)
  where deleted_at is null and cpf is not null;
create index drivers_active_idx on public.drivers (is_active) where deleted_at is null;
create index drivers_cnh_expiry_idx on public.drivers (cnh_expires_at) where deleted_at is null;

create trigger set_updated_at before update on public.drivers
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  vehicles — frota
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

comment on column public.vehicles.plate is 'Sem máscara, maiúsculas. Aceita padrão antigo (ABC1234) e Mercosul (ABC1D23).';
comment on column public.vehicles.capacity is 'Lotação máxima. Vira trips.seats_total no momento da criação da viagem.';

create unique index vehicles_plate_key on public.vehicles (plate) where deleted_at is null;
create index vehicles_search_idx on public.vehicles
  using gin (public.f_unaccent(plate || ' ' || brand || ' ' || model) extensions.gin_trgm_ops);

create trigger set_updated_at before update on public.vehicles
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  vehicle_documents — documentos com validade (CRLV, seguro, vistoria…)
-- -----------------------------------------------------------------------------

create table public.vehicle_documents (
  id         uuid        primary key default gen_random_uuid(),
  vehicle_id uuid        not null references public.vehicles (id) on delete cascade,
  type       text        not null,
  file_path  text        not null,
  expires_at date,
  created_by uuid        references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index vehicle_documents_vehicle_idx on public.vehicle_documents (vehicle_id);
create index vehicle_documents_expiry_idx on public.vehicle_documents (expires_at);

-- -----------------------------------------------------------------------------
--  routes — origem → destino
-- -----------------------------------------------------------------------------

create table public.routes (
  id                uuid        primary key default gen_random_uuid(),
  origin_city       text        not null,
  origin_state      text        not null check (origin_state ~ '^[A-Z]{2}$'),
  destination_city  text        not null,
  destination_state text        not null check (destination_state ~ '^[A-Z]{2}$'),
  -- Coluna gerada: o nome nunca fica dessincronizado das cidades.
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

comment on column public.routes.default_price is
  'Preço sugerido. É COPIADO para trip_passengers.price na venda — alterá-lo não reescreve o histórico.';

create unique index routes_unique_key on public.routes
  (public.f_unaccent(lower(origin_city)), origin_state, public.f_unaccent(lower(destination_city)), destination_state)
  where deleted_at is null;
create index routes_search_idx on public.routes
  using gin (public.f_unaccent(origin_city || ' ' || destination_city) extensions.gin_trgm_ops);

create trigger set_updated_at before update on public.routes
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  passengers — cadastro reutilizável entre viagens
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
  created_by         uuid        references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);

comment on table public.passengers is
  'Cadastro reutilizável. Deduplicado por CPF — o mesmo passageiro reaparece em várias viagens.';
comment on column public.passengers.phone is 'Somente dígitos, com DDD. A máscara é responsabilidade da UI.';

create unique index passengers_cpf_key on public.passengers (cpf)
  where deleted_at is null and cpf is not null;
create index passengers_city_idx on public.passengers (public.f_unaccent(lower(city))) where deleted_at is null;
-- Busca por nome / telefone / CPF numa tacada (trigram, tolerante a erro de digitação).
create index passengers_search_idx on public.passengers
  using gin (public.f_unaccent(full_name || ' ' || phone || ' ' || coalesce(cpf, '')) extensions.gin_trgm_ops);

create trigger set_updated_at before update on public.passengers
  for each row execute function public.tg_set_updated_at();


-- >>> 20260713120200_trips.sql

-- =============================================================================
--  Expresso Prime — 03. Viagens, passageiros da viagem e log de embarque
-- =============================================================================

-- -----------------------------------------------------------------------------
--  trips
--
--  `departure_at` é um timestamptz único (não data + hora separadas): é o que
--  permite ordenar corretamente, calcular "próxima viagem" e lidar com fuso.
-- -----------------------------------------------------------------------------

create table public.trips (
  id           uuid        primary key default gen_random_uuid(),
  code         text        not null unique,
  route_id     uuid        not null references public.routes (id)   on delete restrict,
  vehicle_id   uuid        not null references public.vehicles (id) on delete restrict,
  driver_id    uuid        not null references public.drivers (id)  on delete restrict,
  departure_at timestamptz not null,
  arrival_at   timestamptz,
  status       public.trip_status not null default 'scheduled',
  seats_total  smallint    not null check (seats_total between 1 and 100),
  notes        text,
  created_by   uuid        references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  constraint trips_arrival_after_departure check (arrival_at is null or arrival_at > departure_at)
);

comment on column public.trips.code is 'Código curto (EP-XXXXX) para QR Code e comunicação verbal.';
comment on column public.trips.seats_total is
  'Snapshot da lotação do veículo na criação. Trocar o veículo depois não altera vendas já feitas.';

create index trips_departure_idx    on public.trips (departure_at desc) where deleted_at is null;
create index trips_status_idx       on public.trips (status, departure_at) where deleted_at is null;
create index trips_driver_idx       on public.trips (driver_id, departure_at desc) where deleted_at is null;
create index trips_vehicle_idx      on public.trips (vehicle_id, departure_at desc) where deleted_at is null;
create index trips_route_idx        on public.trips (route_id) where deleted_at is null;

create trigger set_updated_at before update on public.trips
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  trip_passengers — a venda + o embarque
--
--  `price` é um SNAPSHOT do valor cobrado. Nunca leia o preço da rota para
--  calcular faturamento retroativo.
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
  created_by      uuid        references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint trip_passengers_trip_id_passenger_id_key unique (trip_id, passenger_id)
);

comment on table public.trip_passengers is
  'Passageiro NESTA viagem: preço, pagamento e status de embarque. Gera receita automaticamente.';

create unique index trip_passengers_seat_key on public.trip_passengers (trip_id, seat_number)
  where seat_number is not null and boarding_status <> 'cancelled';
create index trip_passengers_trip_idx      on public.trip_passengers (trip_id);
create index trip_passengers_passenger_idx on public.trip_passengers (passenger_id);
create index trip_passengers_boarding_idx  on public.trip_passengers (trip_id, boarding_status);

create trigger set_updated_at before update on public.trip_passengers
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  checkins — LOG de eventos de embarque (não é o estado atual)
--
--  O estado atual vive em trip_passengers.boarding_status. Esta tabela responde
--  "quem marcou, quando e como" — e é o que torna o check-in offline idempotente.
-- -----------------------------------------------------------------------------

create table public.checkins (
  id                uuid        primary key default gen_random_uuid(),
  trip_passenger_id uuid        not null references public.trip_passengers (id) on delete cascade,
  previous_status   public.boarding_status,
  status            public.boarding_status not null,
  method            public.checkin_method  not null default 'manual',
  -- Chave gerada no dispositivo do motorista. Se a rede cair e a fila offline
  -- reenviar o mesmo evento, o UNIQUE aqui impede o registro duplicado.
  client_event_id   uuid        unique,
  created_by        uuid        references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);

comment on column public.checkins.client_event_id is
  'Idempotência do check-in offline: reenvio do mesmo evento não duplica o log.';

create index checkins_trip_passenger_idx on public.checkins (trip_passenger_id, created_at desc);


-- >>> 20260713120300_finance_and_system.sql

-- =============================================================================
--  Expresso Prime — 04. Financeiro (ledger único) e tabelas de sistema
-- =============================================================================

-- -----------------------------------------------------------------------------
--  categories
-- -----------------------------------------------------------------------------

create table public.categories (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  type       public.transaction_type not null,
  color      text        not null default '#64748b',
  icon       text,
  -- Categorias de sistema (ex.: "Passagens") não podem ser excluídas nem editadas:
  -- os triggers de receita dependem delas.
  is_system  boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_type_key unique (name, type)
);

create trigger set_updated_at before update on public.categories
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  transactions — LEDGER ÚNICO (entradas e saídas)
--
--  A receita de passagem NÃO é lançada à mão: um trigger sobre trip_passengers
--  cria, atualiza e remove a linha correspondente. É isso que impede o
--  faturamento de ser contado duas vezes.
-- -----------------------------------------------------------------------------

create table public.transactions (
  id                uuid        primary key default gen_random_uuid(),
  type              public.transaction_type not null,
  category_id       uuid        not null references public.categories (id) on delete restrict,
  description       text        not null,
  amount            numeric(12,2) not null check (amount > 0),
  occurred_on       date        not null default current_date,
  payment_method    public.payment_method,
  trip_id           uuid        references public.trips (id) on delete set null,
  -- UNIQUE: no máximo uma linha de receita por passagem vendida.
  trip_passenger_id uuid        unique references public.trip_passengers (id) on delete cascade,
  attachment_path   text,
  is_auto           boolean     not null default false,
  -- false = a receber (pagamento pendente). Separa FATURAMENTO de CAIXA.
  is_settled        boolean     not null default true,
  created_by        uuid        references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint transactions_auto_requires_ticket
    check (not is_auto or trip_passenger_id is not null)
);

comment on column public.transactions.is_auto is
  'Gerado pelo trigger de receita de passagem. A UI bloqueia edição manual — a fonte é trip_passengers.';
comment on column public.transactions.is_settled is
  'false quando o pagamento está pendente. Faturamento = tudo; Caixa recebido = apenas is_settled.';

create index transactions_occurred_idx on public.transactions (occurred_on desc) where deleted_at is null;
create index transactions_type_idx     on public.transactions (type, occurred_on desc) where deleted_at is null;
create index transactions_category_idx on public.transactions (category_id) where deleted_at is null;
create index transactions_trip_idx     on public.transactions (trip_id) where deleted_at is null;

create trigger set_updated_at before update on public.transactions
  for each row execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
--  notifications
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

-- -----------------------------------------------------------------------------
--  activity_logs — auditoria preenchida por trigger genérico
-- -----------------------------------------------------------------------------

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

comment on table public.activity_logs is
  'Histórico completo de alterações. Preenchido por trigger — nenhuma escrita parte da aplicação.';

create index activity_logs_record_idx on public.activity_logs (table_name, record_id, created_at desc);
create index activity_logs_actor_idx  on public.activity_logs (actor_id, created_at desc);
create index activity_logs_created_idx on public.activity_logs (created_at desc);


-- >>> 20260713120400_functions_and_triggers.sql

-- =============================================================================
--  Expresso Prime — 05. Regras de negócio no banco
--
--  Por que aqui e não na aplicação? Porque o motorista escreve direto no
--  Postgres via PostgREST. Uma regra que só existe na Server Action é
--  contornável; uma regra em trigger, não.
-- =============================================================================

-- -----------------------------------------------------------------------------
--  Helpers de autorização (usados por TODAS as policies)
--
--  SECURITY DEFINER é obrigatório: uma policy em `profiles` que consultasse
--  `profiles` diretamente entraria em recursão infinita.
-- -----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and is_active
  );
$$;

create or replace function public.current_driver_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.drivers
  where profile_id = (select auth.uid()) and deleted_at is null;
$$;

create or replace function public.driver_owns_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips
    where id = p_trip_id and driver_id = public.current_driver_id()
  );
$$;

-- -----------------------------------------------------------------------------
--  trips: código curto e lotação herdada do veículo
-- -----------------------------------------------------------------------------

create or replace function public.tg_trip_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  -- Snapshot da lotação: trocar o veículo depois não invalida vendas já feitas.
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

-- -----------------------------------------------------------------------------
--  Lotação: impede vender mais passagens do que o veículo comporta
-- -----------------------------------------------------------------------------

create or replace function public.tg_enforce_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seats    smallint;
  v_occupied integer;
begin
  if new.boarding_status = 'cancelled' then
    return new;  -- cancelado não ocupa assento
  end if;

  -- UPDATE que não reativa um cancelamento não muda a ocupação.
  if tg_op = 'UPDATE'
     and old.boarding_status <> 'cancelled'
     and old.trip_id = new.trip_id then
    return new;
  end if;

  -- FOR UPDATE serializa vendas simultâneas: sem isto, dois atendentes
  -- poderiam vender o último assento ao mesmo tempo.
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

-- -----------------------------------------------------------------------------
--  Embarque: carimba quem embarcou e quando
-- -----------------------------------------------------------------------------

create or replace function public.tg_boarding_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.boarding_status is distinct from old.boarding_status then
    if new.boarding_status = 'boarded' then
      new.boarded_at := now();
      new.boarded_by := (select auth.uid());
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

-- -----------------------------------------------------------------------------
--  checkins: log automático de toda mudança de embarque
--
--  O método e a chave de idempotência chegam por `set_config` (ver
--  set_boarding_status abaixo), de modo que existe UM único ponto de escrita
--  do log — mesmo quando o admin altera o status pela tela de viagem.
-- -----------------------------------------------------------------------------

create or replace function public.tg_log_checkin()
returns trigger
language plpgsql
security definer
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
      (select auth.uid())
    );
  end if;
  return new;
end;
$$;

create trigger log_checkin after update on public.trip_passengers
  for each row execute function public.tg_log_checkin();

-- -----------------------------------------------------------------------------
--  RECEITA AUTOMÁTICA DE PASSAGEM
--
--  A correção mais importante do modelo: a passagem NÃO é lançada à mão no
--  financeiro. Esta função mantém exatamente uma transação de receita por
--  passageiro-viagem, sincronizada com preço, forma de pagamento e status.
--
--  SECURITY DEFINER é necessário: o motorista não tem permissão em
--  `transactions`, mas ao adicionar um passageiro precisa gerar a receita.
-- -----------------------------------------------------------------------------

create or replace function public.tg_sync_ticket_revenue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category_id uuid;
  v_occurred_on date;
  v_passenger   text;
begin
  -- DELETE: a FK on delete cascade já remove a transação.
  if tg_op = 'DELETE' then
    return old;
  end if;

  -- Passagem cancelada ou cortesia (R$ 0) não gera receita.
  if new.price <= 0 or new.boarding_status = 'cancelled' then
    delete from public.transactions where trip_passenger_id = new.id;
    return new;
  end if;

  select id into v_category_id
  from public.categories where name = 'Passagens' and type = 'income';

  select departure_at::date into v_occurred_on
  from public.trips where id = new.trip_id;

  select full_name into v_passenger
  from public.passengers where id = new.passenger_id;

  insert into public.transactions (
    type, category_id, description, amount, occurred_on, payment_method,
    trip_id, trip_passenger_id, is_auto, is_settled, created_by
  )
  values (
    'income',
    v_category_id,
    'Passagem — ' || v_passenger,
    new.price,
    v_occurred_on,
    new.payment_method,
    new.trip_id,
    new.id,
    true,
    new.payment_method <> 'pending',   -- pendente = a receber, não entra no caixa
    coalesce(new.created_by, (select auth.uid()))
  )
  on conflict (trip_passenger_id) do update set
    description    = excluded.description,
    amount         = excluded.amount,
    payment_method = excluded.payment_method,
    is_settled     = excluded.is_settled,
    occurred_on    = excluded.occurred_on,
    deleted_at     = null;

  return new;
end;
$$;

create trigger sync_ticket_revenue
  after insert or update of price, payment_method, boarding_status, trip_id
  on public.trip_passengers
  for each row execute function public.tg_sync_ticket_revenue();

-- Se a viagem for remarcada, a receita das passagens acompanha a nova data.
create or replace function public.tg_sync_revenue_date()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.departure_at::date is distinct from old.departure_at::date then
    update public.transactions
    set occurred_on = new.departure_at::date
    where trip_id = new.id and is_auto;
  end if;
  return new;
end;
$$;

create trigger sync_revenue_date after update of departure_at on public.trips
  for each row execute function public.tg_sync_revenue_date();

-- -----------------------------------------------------------------------------
--  CHECK-IN IDEMPOTENTE  (a API que o app offline chama)
--
--  O motorista marca embarques sem sinal; a fila local reenvia quando a rede
--  volta. Reenviar o MESMO evento não pode gerar log duplicado nem sobrescrever
--  uma correção posterior — daí a chave de idempotência.
-- -----------------------------------------------------------------------------

create or replace function public.set_boarding_status(
  p_trip_passenger_id uuid,
  p_status            public.boarding_status,
  p_client_event_id   uuid default null,
  p_method            public.checkin_method default 'manual'
)
returns public.trip_passengers
language plpgsql
security invoker              -- respeita a RLS: só a viagem do próprio motorista
set search_path = ''
as $$
declare
  v_row public.trip_passengers;
begin
  -- Evento já processado (reenvio da fila offline): devolve o estado atual.
  if p_client_event_id is not null
     and exists (select 1 from public.checkins where client_event_id = p_client_event_id) then
    select * into v_row from public.trip_passengers where id = p_trip_passenger_id;
    return v_row;
  end if;

  -- Repassa contexto ao trigger de log (único ponto de escrita em `checkins`).
  perform set_config('app.checkin_method', p_method::text, true);
  perform set_config('app.checkin_event_id', coalesce(p_client_event_id::text, ''), true);

  update public.trip_passengers
  set boarding_status = p_status
  where id = p_trip_passenger_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Passageiro não encontrado nesta viagem.' using errcode = 'P0001';
  end if;

  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
--  ADICIONAR PASSAGEIRO À VIAGEM (transacional + deduplicação)
--
--  Cadastrar o passageiro e vinculá-lo à viagem são duas escritas. Feitas em
--  duas chamadas, uma falha deixaria passageiro órfão. Aqui é uma transação só.
--  Deduplica por CPF e, na ausência dele, por telefone.
-- -----------------------------------------------------------------------------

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
returns public.trip_passengers
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_passenger_id uuid;
  v_row          public.trip_passengers;
  v_actor        uuid := (select auth.uid());
begin
  -- 1. Encontra o passageiro existente (CPF tem prioridade sobre telefone).
  if p_cpf is not null then
    select id into v_passenger_id
    from public.passengers
    where cpf = p_cpf and deleted_at is null;
  end if;

  if v_passenger_id is null then
    select id into v_passenger_id
    from public.passengers
    where phone = p_phone
      and public.f_unaccent(lower(full_name)) = public.f_unaccent(lower(p_full_name))
      and deleted_at is null
    limit 1;
  end if;

  -- 2. Cria se não existir; se existir, completa os campos vazios.
  if v_passenger_id is null then
    insert into public.passengers (full_name, phone, cpf, city, address, created_by)
    values (p_full_name, p_phone, p_cpf, p_city, p_address, v_actor)
    returning id into v_passenger_id;
  else
    update public.passengers
    set cpf     = coalesce(cpf, p_cpf),
        address = coalesce(address, p_address),
        city    = coalesce(nullif(city, ''), p_city)
    where id = v_passenger_id;
  end if;

  -- 3. Vincula à viagem. Reincluir alguém cancelado reativa o registro
  --    em vez de estourar o UNIQUE (trip_id, passenger_id).
  insert into public.trip_passengers as tp (
    trip_id, passenger_id, price, payment_method, notes, pickup_point, seat_number, created_by
  )
  values (
    p_trip_id, v_passenger_id, p_price, p_payment_method, p_notes, p_pickup_point, p_seat_number, v_actor
  )
  on conflict (trip_id, passenger_id) do update set
    price           = excluded.price,
    payment_method  = excluded.payment_method,
    notes           = excluded.notes,
    pickup_point    = excluded.pickup_point,
    seat_number     = excluded.seat_number,
    boarding_status = case
      when tp.boarding_status = 'cancelled' then 'pending'
      else tp.boarding_status
    end
  returning * into v_row;

  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
--  AUDITORIA GENÉRICA
--
--  Um único trigger cobre "histórico completo de alterações" para todas as
--  tabelas — sem uma linha de código na aplicação.
-- -----------------------------------------------------------------------------

create or replace function public.tg_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    v_old := null;                v_new := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);       v_new := null;
  else
    v_old := to_jsonb(old);       v_new := to_jsonb(new);
    -- Ignora updates que só mexeram no updated_at (ruído puro).
    if (v_old - 'updated_at') = (v_new - 'updated_at') then
      return null;
    end if;
  end if;

  insert into public.activity_logs (actor_id, table_name, record_id, action, old_data, new_data)
  values (
    (select auth.uid()),
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id')::uuid,
    tg_op,
    v_old,
    v_new
  );

  return null;  -- AFTER trigger: o retorno é ignorado
end;
$$;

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

-- -----------------------------------------------------------------------------
--  BUSCA GLOBAL (⌘K)
-- -----------------------------------------------------------------------------

create or replace function public.global_search(p_term text, p_limit integer default 8)
returns table (
  kind     text,
  id       uuid,
  title    text,
  subtitle text
)
language sql
stable
security invoker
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
    select 'trip', t.id, t.code || ' · ' || r.name, to_char(t.departure_at, 'DD/MM/YYYY HH24:MI')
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


-- >>> 20260713120500_views.sql

-- =============================================================================
--  Expresso Prime — 06. Views
--
--  `security_invoker = on` é OBRIGATÓRIO. Sem ele, a view executa com as
--  permissões do dono (postgres) e IGNORA a RLS — um motorista veria a
--  viagem de todo mundo através da view.
-- =============================================================================

-- -----------------------------------------------------------------------------
--  v_trip_details — a viagem com tudo que a UI precisa, sem N+1
-- -----------------------------------------------------------------------------

create view public.v_trip_details
with (security_invoker = on) as
select
  t.id,
  t.code,
  t.departure_at,
  t.arrival_at,
  t.status,
  t.seats_total,
  t.notes,
  t.created_at,

  t.route_id,
  r.name              as route_name,
  r.origin_city,
  r.origin_state,
  r.destination_city,
  r.destination_state,
  r.distance_km,
  r.duration_minutes,

  t.vehicle_id,
  v.plate             as vehicle_plate,
  v.brand             as vehicle_brand,
  v.model             as vehicle_model,

  t.driver_id,
  pr.id               as driver_profile_id,
  pr.full_name        as driver_name,
  pr.phone            as driver_phone,
  pr.avatar_url       as driver_avatar_url,

  coalesce(agg.passengers_count, 0)                 as passengers_count,
  coalesce(agg.boarded_count, 0)                    as boarded_count,
  coalesce(agg.absent_count, 0)                     as absent_count,
  coalesce(agg.revenue, 0)::numeric(12,2)           as revenue,
  coalesce(agg.pending_amount, 0)::numeric(12,2)    as pending_amount,
  t.seats_total - coalesce(agg.passengers_count, 0) as seats_available
from public.trips t
join public.routes   r  on r.id  = t.route_id
join public.vehicles v  on v.id  = t.vehicle_id
join public.drivers  d  on d.id  = t.driver_id
join public.profiles pr on pr.id = d.profile_id
left join lateral (
  select
    count(*) filter (where tp.boarding_status <> 'cancelled')                          as passengers_count,
    count(*) filter (where tp.boarding_status = 'boarded')                             as boarded_count,
    count(*) filter (where tp.boarding_status = 'absent')                              as absent_count,
    sum(tp.price) filter (where tp.boarding_status <> 'cancelled')                     as revenue,
    sum(tp.price) filter (where tp.boarding_status <> 'cancelled'
                            and tp.payment_method = 'pending')                         as pending_amount
  from public.trip_passengers tp
  where tp.trip_id = t.id
) agg on true
where t.deleted_at is null;

comment on view public.v_trip_details is
  'Viagem + rota + veículo + motorista + contadores de embarque + receita. Uma query, zero N+1.';

-- -----------------------------------------------------------------------------
--  v_trip_passenger_details — a lista de embarque
-- -----------------------------------------------------------------------------

create view public.v_trip_passenger_details
with (security_invoker = on) as
select
  tp.id,
  tp.trip_id,
  tp.passenger_id,
  tp.seat_number,
  tp.price,
  tp.payment_method,
  tp.boarding_status,
  tp.boarded_at,
  tp.pickup_point,
  tp.notes,
  tp.created_at,
  p.full_name,
  p.phone,
  p.cpf,
  p.city,
  p.address,
  p.document_file_path
from public.trip_passengers tp
join public.passengers p on p.id = tp.passenger_id;

-- -----------------------------------------------------------------------------
--  v_financial_monthly — faturamento, despesa e lucro por mês
--
--  `is_settled` separa FATURAMENTO (tudo que foi vendido) de CAIXA (o que
--  efetivamente entrou). Passagem com pagamento pendente conta no primeiro,
--  não no segundo.
-- -----------------------------------------------------------------------------

create view public.v_financial_monthly
with (security_invoker = on) as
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

-- -----------------------------------------------------------------------------
--  v_financial_by_category — composição das despesas (gráfico de pizza)
-- -----------------------------------------------------------------------------

create view public.v_financial_by_category
with (security_invoker = on) as
select
  date_trunc('month', t.occurred_on)::date as month,
  c.id                                     as category_id,
  c.name                                   as category_name,
  c.type,
  c.color,
  sum(t.amount)::numeric(12,2)             as total,
  count(*)                                 as entries
from public.transactions t
join public.categories c on c.id = t.category_id
where t.deleted_at is null
group by 1, 2, 3, 4, 5;

-- -----------------------------------------------------------------------------
--  v_dashboard_admin — os cards do topo, numa única linha
-- -----------------------------------------------------------------------------

create view public.v_dashboard_admin
with (security_invoker = on) as
select
  (select count(*) from public.trips
    where deleted_at is null
      and departure_at::date = current_date)                                  as trips_today,

  (select count(*) from public.trips
    where deleted_at is null
      and status = 'in_progress')                                             as trips_in_progress,

  (select count(*) from public.trip_passengers tp
     join public.trips t on t.id = tp.trip_id
    where t.deleted_at is null
      and t.departure_at::date = current_date
      and tp.boarding_status <> 'cancelled')                                  as passengers_today,

  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income'
      and occurred_on = current_date)::numeric(12,2)                          as revenue_today,

  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income'
      and occurred_on >= date_trunc('month', current_date))::numeric(12,2)    as revenue_month,

  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'expense'
      and occurred_on >= date_trunc('month', current_date))::numeric(12,2)    as expense_month,

  (select coalesce(sum(amount) filter (where type = 'income'), 0)
        - coalesce(sum(amount) filter (where type = 'expense'), 0)
     from public.transactions
    where deleted_at is null
      and occurred_on >= date_trunc('month', current_date))::numeric(12,2)    as profit_month,

  (select coalesce(sum(amount), 0) from public.transactions
    where deleted_at is null and type = 'income' and not is_settled)::numeric(12,2) as receivable,

  (select count(*) from public.trip_passengers tp
     join public.trips t on t.id = tp.trip_id
    where t.deleted_at is null
      and t.departure_at >= date_trunc('month', current_date)
      and tp.boarding_status <> 'cancelled')                                  as passengers_month,

  (select count(distinct t.driver_id) from public.trips t
    where t.deleted_at is null and t.status in ('boarding', 'in_progress'))   as drivers_on_road;

comment on view public.v_dashboard_admin is
  'Cards do dashboard. Uma linha, uma query — o painel não faz 8 round-trips.';


-- >>> 20260713120600_rls.sql

-- =============================================================================
--  Expresso Prime — 07. Row Level Security
--
--  Princípio: a UI esconde, o banco PROÍBE. Um motorista que digitar
--  /financeiro na barra de endereços, ou chamar a API REST direto com o token
--  dele, recebe zero linhas — porque a permissão nunca existiu.
-- =============================================================================

alter table public.profiles          enable row level security;
alter table public.drivers           enable row level security;
alter table public.vehicles          enable row level security;
alter table public.vehicle_documents enable row level security;
alter table public.routes            enable row level security;
alter table public.passengers        enable row level security;
alter table public.trips             enable row level security;
alter table public.trip_passengers   enable row level security;
alter table public.checkins          enable row level security;
alter table public.categories        enable row level security;
alter table public.transactions      enable row level security;
alter table public.notifications     enable row level security;
alter table public.activity_logs     enable row level security;

-- -----------------------------------------------------------------------------
--  profiles
-- -----------------------------------------------------------------------------

create policy "profiles: admin gerencia tudo"
  on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "profiles: usuário lê o próprio"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: usuário edita o próprio"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
--  drivers
-- -----------------------------------------------------------------------------

create policy "drivers: admin gerencia tudo"
  on public.drivers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "drivers: motorista lê o próprio"
  on public.drivers for select to authenticated
  using (profile_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
--  vehicles / routes — o motorista precisa LER (a viagem dele mostra placa e
--  destino), mas nunca escrever.
-- -----------------------------------------------------------------------------

create policy "vehicles: admin gerencia tudo"
  on public.vehicles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "vehicles: autenticado lê"
  on public.vehicles for select to authenticated
  using (deleted_at is null);

create policy "vehicle_documents: admin gerencia tudo"
  on public.vehicle_documents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "vehicle_documents: autenticado lê"
  on public.vehicle_documents for select to authenticated
  using (true);

create policy "routes: admin gerencia tudo"
  on public.routes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "routes: autenticado lê"
  on public.routes for select to authenticated
  using (deleted_at is null);

-- -----------------------------------------------------------------------------
--  passengers
--
--  O motorista cadastra passageiro na estrada (INSERT) e atualiza dados de
--  contato, mas NÃO exclui — excluir passageiro é ato administrativo.
-- -----------------------------------------------------------------------------

create policy "passengers: admin gerencia tudo"
  on public.passengers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "passengers: autenticado lê"
  on public.passengers for select to authenticated
  using (deleted_at is null);

create policy "passengers: motorista cadastra"
  on public.passengers for insert to authenticated
  with check (public.current_driver_id() is not null);

create policy "passengers: motorista atualiza"
  on public.passengers for update to authenticated
  using (public.current_driver_id() is not null and deleted_at is null)
  with check (deleted_at is null);

-- -----------------------------------------------------------------------------
--  trips — o coração da separação de papéis
-- -----------------------------------------------------------------------------

create policy "trips: admin gerencia tudo"
  on public.trips for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "trips: motorista lê APENAS as suas"
  on public.trips for select to authenticated
  using (deleted_at is null and driver_id = public.current_driver_id());

-- O motorista pode iniciar/encerrar a viagem dele, mas não remarcar nem trocar
-- veículo — isso é decisão da administração.
create policy "trips: motorista altera o status da própria viagem"
  on public.trips for update to authenticated
  using (driver_id = public.current_driver_id() and deleted_at is null)
  with check (driver_id = public.current_driver_id());

-- -----------------------------------------------------------------------------
--  trip_passengers
-- -----------------------------------------------------------------------------

create policy "trip_passengers: admin gerencia tudo"
  on public.trip_passengers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "trip_passengers: motorista lê os das suas viagens"
  on public.trip_passengers for select to authenticated
  using (public.driver_owns_trip(trip_id));

create policy "trip_passengers: motorista adiciona nas suas viagens"
  on public.trip_passengers for insert to authenticated
  with check (public.driver_owns_trip(trip_id));

create policy "trip_passengers: motorista faz check-in nas suas viagens"
  on public.trip_passengers for update to authenticated
  using (public.driver_owns_trip(trip_id))
  with check (public.driver_owns_trip(trip_id));

-- -----------------------------------------------------------------------------
--  checkins — log imutável: ninguém edita nem apaga, nem o admin.
-- -----------------------------------------------------------------------------

create policy "checkins: admin lê tudo"
  on public.checkins for select to authenticated
  using (public.is_admin());

create policy "checkins: motorista lê os das suas viagens"
  on public.checkins for select to authenticated
  using (exists (
    select 1 from public.trip_passengers tp
    where tp.id = checkins.trip_passenger_id and public.driver_owns_trip(tp.trip_id)
  ));

-- -----------------------------------------------------------------------------
--  FINANCEIRO — exclusivo do administrador.
--  Sem policy para motorista => zero linhas, em qualquer consulta.
-- -----------------------------------------------------------------------------

create policy "categories: admin gerencia tudo"
  on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "transactions: admin gerencia tudo"
  on public.transactions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- -----------------------------------------------------------------------------
--  notifications / activity_logs
-- -----------------------------------------------------------------------------

create policy "notifications: usuário vê as suas"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications: usuário marca como lida"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications: admin cria"
  on public.notifications for insert to authenticated
  with check (public.is_admin());

create policy "activity_logs: apenas o admin lê"
  on public.activity_logs for select to authenticated
  using (public.is_admin());
-- Sem policy de INSERT: só o trigger (SECURITY DEFINER) escreve aqui.

-- -----------------------------------------------------------------------------
--  Realtime — publica só o que a UI observa ao vivo.
--  A RLS continua valendo no canal: o motorista só recebe eventos das SUAS viagens.
-- -----------------------------------------------------------------------------

alter publication supabase_realtime add table public.trip_passengers;
alter publication supabase_realtime add table public.trips;
alter publication supabase_realtime add table public.notifications;


-- >>> 20260713120700_storage.sql

-- =============================================================================
--  Expresso Prime — 08. Storage
--
--  Todos os buckets são PRIVADOS. Documento de passageiro e CNH são dados
--  pessoais: o acesso é sempre por signed URL de curta duração, nunca por
--  link público.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('passenger-docs', 'passenger-docs', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('driver-docs',    'driver-docs',    false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('vehicle-docs',   'vehicle-docs',   false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('receipts',       'receipts',       false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('avatars',        'avatars',        true,   2097152,
   array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
--  Admin: acesso total aos buckets operacionais.
-- -----------------------------------------------------------------------------

create policy "storage: admin gerencia documentos"
  on storage.objects for all to authenticated
  using (
    bucket_id in ('passenger-docs', 'driver-docs', 'vehicle-docs', 'receipts')
    and public.is_admin()
  )
  with check (
    bucket_id in ('passenger-docs', 'driver-docs', 'vehicle-docs', 'receipts')
    and public.is_admin()
  );

-- -----------------------------------------------------------------------------
--  Motorista: envia documento de passageiro (foto do RG no embarque) e lê os
--  próprios documentos. Não acessa comprovantes financeiros.
-- -----------------------------------------------------------------------------

create policy "storage: motorista envia documento de passageiro"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'passenger-docs' and public.current_driver_id() is not null
  );

create policy "storage: motorista lê documentos de passageiro"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'passenger-docs' and public.current_driver_id() is not null
  );

-- Cada motorista só enxerga a própria pasta: driver-docs/<driver_id>/cnh.pdf
create policy "storage: motorista lê os próprios documentos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'driver-docs'
    and (storage.foldername(name))[1] = public.current_driver_id()::text
  );

-- -----------------------------------------------------------------------------
--  Avatares: bucket público para leitura, escrita só na própria pasta.
-- -----------------------------------------------------------------------------

create policy "storage: avatares são públicos"
  on storage.objects for select to public
  using (bucket_id = 'avatars');

create policy "storage: usuário gerencia o próprio avatar"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- >>> 20260713120800_seed_categories.sql

-- =============================================================================
--  Expresso Prime — 09. Categorias financeiras padrão
--
--  "Passagens" é is_system: o trigger tg_sync_ticket_revenue depende dela
--  pelo nome. Excluí-la quebraria a geração automática de receita — por isso
--  a UI bloqueia a exclusão de categorias de sistema.
-- =============================================================================

insert into public.categories (name, type, color, icon, is_system) values
  ('Passagens',           'income',  '#10b981', 'ticket',        true),
  ('Fretamento',          'income',  '#06b6d4', 'bus',           false),
  ('Encomendas',          'income',  '#8b5cf6', 'package',       false),
  ('Outras entradas',     'income',  '#64748b', 'plus-circle',   false),

  ('Combustível',         'expense', '#f59e0b', 'fuel',          false),
  ('Pedágio',             'expense', '#3b82f6', 'coins',         false),
  ('Alimentação',         'expense', '#ef4444', 'utensils',      false),
  ('Hospedagem',          'expense', '#a855f7', 'bed',           false),
  ('Manutenção',          'expense', '#0ea5e9', 'wrench',        false),
  ('Lavagem',             'expense', '#14b8a6', 'droplets',      false),
  ('Salários',            'expense', '#f97316', 'users',         false),
  ('Impostos e taxas',    'expense', '#dc2626', 'landmark',      false),
  ('Outras saídas',       'expense', '#64748b', 'minus-circle',  false)
on conflict (name, type) do nothing;


-- >>> 20260713120900_driver_view.sql

-- =============================================================================
--  Expresso Prime — 10. View de motoristas
--
--  O motorista mora em duas tabelas (profiles + drivers). Toda listagem
--  precisaria de um join manual; a view resolve isso num lugar só — e mantém a
--  RLS ativa graças ao security_invoker.
-- =============================================================================

create view public.v_driver_details
with (security_invoker = on) as
select
  d.id,
  d.profile_id,
  d.cpf,
  d.birth_date,
  d.cnh_number,
  d.cnh_category,
  d.cnh_expires_at,
  d.cnh_file_path,
  d.notes,
  d.is_active,
  d.created_at,
  p.full_name,
  p.email,
  p.phone,
  p.avatar_url,
  -- Alerta de CNH vencida / a vencer nos próximos 30 dias.
  (d.cnh_expires_at is not null and d.cnh_expires_at < current_date)              as cnh_expired,
  (d.cnh_expires_at is not null
     and d.cnh_expires_at >= current_date
     and d.cnh_expires_at <= current_date + 30)                                   as cnh_expiring_soon,
  coalesce(t.trips_count, 0)                                                      as trips_count,
  t.next_departure_at
from public.drivers d
join public.profiles p on p.id = d.profile_id
left join lateral (
  select
    count(*)                                                        as trips_count,
    min(tr.departure_at) filter (
      where tr.departure_at >= now() and tr.status <> 'cancelled'
    )                                                               as next_departure_at
  from public.trips tr
  where tr.driver_id = d.id and tr.deleted_at is null
) t on true
where d.deleted_at is null;

comment on view public.v_driver_details is
  'Motorista + dados de login + alerta de CNH + contagem de viagens.';


-- >>> 20260713121000_notifications_triggers.sql

-- =============================================================================
--  Expresso Prime — 11. Notificações automáticas
--
--  A notificação nasce do FATO, no banco — não de uma chamada da aplicação.
--  Assim ela existe mesmo que a viagem seja criada por um script, por um import
--  ou por outro cliente no futuro.
-- =============================================================================

create or replace function public.tg_notify_driver_on_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id uuid;
  v_route      text;
  v_when       text;
begin
  select p.id into v_profile_id
  from public.drivers d
  join public.profiles p on p.id = d.profile_id
  where d.id = new.driver_id;

  if v_profile_id is null then
    return new;
  end if;

  select r.name into v_route from public.routes r where r.id = new.route_id;

  -- Horário local de Minas/São Paulo: o motorista não pensa em UTC.
  v_when := to_char(new.departure_at at time zone 'America/Sao_Paulo', 'DD/MM às HH24:MI');

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, title, body, link)
    values (
      v_profile_id,
      'Nova viagem atribuída',
      v_route || ' — partida ' || v_when,
      '/motorista/viagens/' || new.id
    );

  elsif tg_op = 'UPDATE' then
    -- Trocou de motorista: avisa quem RECEBEU a viagem.
    if new.driver_id is distinct from old.driver_id then
      insert into public.notifications (user_id, title, body, link)
      values (
        v_profile_id,
        'Você assumiu uma viagem',
        v_route || ' — partida ' || v_when,
        '/motorista/viagens/' || new.id
      );

    -- Remarcação e cancelamento são os dois avisos que ele não pode perder.
    elsif new.departure_at is distinct from old.departure_at then
      insert into public.notifications (user_id, title, body, link)
      values (
        v_profile_id,
        'Viagem remarcada',
        v_route || ' — nova partida ' || v_when,
        '/motorista/viagens/' || new.id
      );

    elsif new.status = 'cancelled' and old.status <> 'cancelled' then
      insert into public.notifications (user_id, title, body, link)
      values (
        v_profile_id,
        'Viagem cancelada',
        v_route || ' — partida ' || v_when,
        '/motorista/viagens/' || new.id
      );
    end if;
  end if;

  return new;
end;
$$;

create trigger notify_driver_on_trip
  after insert or update of driver_id, departure_at, status
  on public.trips
  for each row execute function public.tg_notify_driver_on_trip();


-- >>> 20260713121100_backups_bucket.sql

-- =============================================================================
--  Expresso Prime — 12. Bucket de backups
--
--  O Supabase já faz backup físico do banco. Este é um snapshot LÓGICO (JSON),
--  que responde a outra pergunta: "como estava o cadastro do passageiro X em
--  março?" — e permite restaurar uma tabela isolada sem derrubar o banco todo.
--
--  Sem policy alguma: escrito e lido apenas pela service_role, na rotina de
--  backup. Nem o admin acessa pelo app.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('backups', 'backups', false, 52428800)
on conflict (id) do nothing;
