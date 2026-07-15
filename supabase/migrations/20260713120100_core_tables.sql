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
