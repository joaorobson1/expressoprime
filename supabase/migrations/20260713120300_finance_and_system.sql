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
