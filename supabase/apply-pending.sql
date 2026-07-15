-- Expresso Prime — migrations PENDENTES (11 e 12)
-- O banco já tem as 10 primeiras. Rode SOMENTE este arquivo no SQL Editor.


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
