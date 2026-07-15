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
