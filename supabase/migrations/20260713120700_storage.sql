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
