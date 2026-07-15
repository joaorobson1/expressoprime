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
