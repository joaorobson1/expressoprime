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
