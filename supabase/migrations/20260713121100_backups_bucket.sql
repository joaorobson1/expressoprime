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
