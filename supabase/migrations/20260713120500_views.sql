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
