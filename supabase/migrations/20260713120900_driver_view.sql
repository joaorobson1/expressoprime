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
