-- =============================================================================
--  Expresso Prime — 09. Categorias financeiras padrão
--
--  "Passagens" é is_system: o trigger tg_sync_ticket_revenue depende dela
--  pelo nome. Excluí-la quebraria a geração automática de receita — por isso
--  a UI bloqueia a exclusão de categorias de sistema.
-- =============================================================================

insert into public.categories (name, type, color, icon, is_system) values
  ('Passagens',           'income',  '#10b981', 'ticket',        true),
  ('Fretamento',          'income',  '#06b6d4', 'bus',           false),
  ('Encomendas',          'income',  '#8b5cf6', 'package',       false),
  ('Outras entradas',     'income',  '#64748b', 'plus-circle',   false),

  ('Combustível',         'expense', '#f59e0b', 'fuel',          false),
  ('Pedágio',             'expense', '#3b82f6', 'coins',         false),
  ('Alimentação',         'expense', '#ef4444', 'utensils',      false),
  ('Hospedagem',          'expense', '#a855f7', 'bed',           false),
  ('Manutenção',          'expense', '#0ea5e9', 'wrench',        false),
  ('Lavagem',             'expense', '#14b8a6', 'droplets',      false),
  ('Salários',            'expense', '#f97316', 'users',         false),
  ('Impostos e taxas',    'expense', '#dc2626', 'landmark',      false),
  ('Outras saídas',       'expense', '#64748b', 'minus-circle',  false)
on conflict (name, type) do nothing;
