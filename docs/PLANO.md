# Expresso Prime — Plano de Arquitetura

> Documento vivo. Atualizado a cada fase concluída.

---

## 1. Análise dos requisitos e melhorias propostas

Os requisitos originais estão corretos, mas há pontos que causariam retrabalho ou bugs em produção.
Cada item abaixo é uma **decisão de arquitetura** com a justificativa.

### 1.1. Correções estruturais (obrigatórias)

| # | Problema no requisito original | Decisão |
|---|---|---|
| M1 | **Duplicidade financeira.** O requisito prevê `payments` (entradas) *e* o valor cobrado dentro de `trip_passengers`. Isso permite contabilizar a mesma passagem duas vezes. | Ledger único: tabela **`transactions`** (`type = income \| expense`). A receita de passagem é gerada **automaticamente por trigger** a partir de `trip_passengers`. Nada é lançado à mão para passagem. |
| M2 | **Dinheiro em `float`.** Arredondamento errado no fechamento do mês. | `numeric(12,2)` no Postgres, `string`→`Decimal` na borda, nunca `float`. |
| M3 | **`data` + `horário` separados.** Quebra ordenação, fuso e cálculo de "próxima viagem". | Coluna única **`departure_at timestamptz`**. A UI continua com dois campos (data / hora) e compõe o valor. |
| M4 | **Exclusão física de passageiro.** Apaga histórico financeiro e de viagens. | **Soft delete** (`deleted_at`) em todas as entidades de cadastro + `ON DELETE RESTRICT` nas FKs de histórico. |
| M5 | **`checkins` redundante com `trip_passengers.boarding_status`.** | `trip_passengers.boarding_status` é o **estado atual**. `checkins` vira **log de eventos** (quem marcou, quando, por qual método). Ambos coexistem com papéis distintos. |
| M6 | **RLS recursivo.** Policy em `profiles` que consulta `profiles` gera recursão infinita. | Funções `SECURITY DEFINER`: `is_admin()`, `current_driver_id()`, `driver_owns_trip(uuid)`. Todas as policies as usam. |
| M7 | **Sem controle de lotação.** Nada impede vender 30 passagens num veículo de 24 lugares. | `trips.seats_total` (snapshot da capacidade do veículo no momento da criação) + trigger que bloqueia overbooking. |
| M8 | **Passageiro duplicado.** O motorista cadastra "João Silva" a cada viagem. | `passengers` é entidade **reutilizável**, deduplicada por CPF (único) e busca por telefone/nome antes de criar. |

### 1.2. Melhorias de escalabilidade e produto

- **Check-in offline-first (crítico).** O motorista embarca passageiros em rodoviária/estrada, muitas vezes sem sinal. Mutations de check-in vão para uma **fila persistente (IndexedDB)** com `idempotency_key`, sincronizada quando a conexão volta. Sem isso, o app falha justamente no momento de uso real.
- **Realtime.** Contador de embarque e dashboard admin via Supabase Realtime (canal por viagem). O admin vê o embarque acontecendo ao vivo.
- **Códigos curtos de viagem.** `trips.code` (ex: `EP-4F7K2`) para QR Code e comunicação verbal.
- **Auditoria automática.** Trigger genérico grava `activity_logs` (actor, tabela, registro, ação, `old_data`/`new_data` em JSONB) — atende "histórico completo de alterações" sem código na aplicação.
- **Busca global.** `pg_trgm` + índices GIN sobre nome/CPF/telefone/placa/cidade, exposta por uma função `global_search(term)`.
- **Snapshots imutáveis.** `trip_passengers` guarda `price` no momento da venda; `trips` guarda `seats_total`. Alterar o preço padrão da rota depois **não** reescreve o histórico.
- **Relatórios no servidor.** PDF e Excel gerados em Route Handlers (streaming), não no browser — não trava o celular do motorista nem estoura memória em relatórios grandes.
- **Multi-tenant (opcional, decisão do cliente).** Se houver intenção de vender o sistema para outras transportadoras, adicionar `company_id` agora custa pouco; depois custa uma migração completa de RLS.

---

## 2. Arquitetura da aplicação

### 2.1. Camadas (Clean Architecture pragmática, orientada a features)

```
┌──────────────────────────────────────────────────────────────┐
│  app/            → Rotas, layouts, Server Components (UI)    │
├──────────────────────────────────────────────────────────────┤
│  features/<x>/                                               │
│    components/   → UI da feature (client + server)           │
│    actions.ts    → Server Actions (escrita)  ── casos de uso │
│    queries.ts    → Leitura server-side       ── casos de uso │
│    schemas.ts    → Zod (contrato único de validação)         │
│    hooks/        → TanStack Query + estado do cliente        │
│    types.ts      → Tipos de domínio da feature               │
├──────────────────────────────────────────────────────────────┤
│  core/           → Result<T,E>, erros, guards, tipos base    │
│  lib/            → Supabase, formatters, validators, pdf,    │
│                    excel, qrcode, offline-queue              │
├──────────────────────────────────────────────────────────────┤
│  Supabase        → Postgres + RLS + Auth + Storage + Realtime│
└──────────────────────────────────────────────────────────────┘
```

**Regras que sustentam SOLID aqui:**

1. **Zod é a fonte única de verdade da validação.** O mesmo schema valida no formulário (React Hook Form) e dentro da Server Action. Nunca duplicar regra.
2. **Server Action nunca confia no cliente.** Toda action passa por `withAuth(role)` → valida schema → executa → `revalidatePath`. A autorização real está na RLS; a action é a segunda barreira.
3. **Componentes não conhecem Supabase.** Eles chamam hooks ou recebem props. Trocar o backend não deve tocar em `components/`.
4. **Retorno padronizado.** Toda action devolve `ActionResult<T> = { ok: true, data } | { ok: false, error, fieldErrors? }`. O cliente nunca faz `try/catch` de exceção do servidor.
5. **Um `DataTable` genérico** (TanStack Table) resolve as 8 telas de listagem: busca, filtros, ordenação, paginação server-side, seleção, export. Zero duplicação.

### 2.2. Segurança

- Middleware valida sessão e **redireciona por papel** (`admin` → `/dashboard`, `driver` → `/motorista`).
- RLS ativa em **todas** as tabelas, inclusive as de leitura. `service_role` só é usado em rotinas de backup/admin, nunca no request do usuário.
- Motorista **não tem acesso ao módulo financeiro** — nem por URL, nem por API (a RLS nega antes da UI).
- Storage: buckets privados (`passenger-docs`, `driver-docs`, `vehicle-docs`) com policies por papel; acesso só via **signed URL** de curta duração.

### 2.3. Estado

| Tipo de estado | Ferramenta |
|---|---|
| Dados do servidor | **TanStack Query** (cache, revalidação, optimistic update no check-in) |
| Estado de UI (sidebar, tema, modais, filtros ativos) | **Zustand** |
| Formulários | **React Hook Form + Zod** |
| Fila offline | **Zustand + persist (IndexedDB)** |
| Tempo real | **Supabase Realtime** → invalida a query correspondente |

---

## 3. Modelagem do banco de dados

### 3.1. Enums

```
user_role          : admin | driver
trip_status        : scheduled | boarding | in_progress | completed | cancelled
boarding_status    : pending | boarded | absent | cancelled
payment_method     : pix | cash | card | pending
transaction_type   : income | expense
checkin_method     : manual | qrcode
```

### 3.2. Tabelas

| Tabela | Papel | Campos-chave |
|---|---|---|
| `profiles` | Espelha `auth.users`. Todo usuário logável. | `id`(FK auth.users), `full_name`, `email`, `phone`, `role`, `avatar_url`, `is_active` |
| `drivers` | Dados profissionais do motorista. 1:1 com `profiles`. | `profile_id`(unique), `cpf`, `cnh_number`, `cnh_category`, `cnh_expires_at`, `cnh_file_path` |
| `vehicles` | Frota. | `plate`(unique), `brand`, `model`, `year`, `capacity`, `renavam`, `is_active` |
| `vehicle_documents` | Documentos com validade. | `vehicle_id`, `type`, `file_path`, `expires_at` |
| `routes` | Origem → destino. | `origin_city`, `origin_state`, `destination_city`, `destination_state`, `distance_km`, `duration_minutes`, `default_price` |
| `trips` | Viagem. | `code`(unique), `route_id`, `vehicle_id`, `driver_id`, `departure_at`, `status`, `seats_total`, `notes` |
| `passengers` | Cadastro reutilizável. | `full_name`, `phone`, `cpf`(unique), `city`, `address`, `document_file_path` |
| `trip_passengers` | Passageiro **nesta** viagem (venda + embarque). | `trip_id`, `passenger_id`, `seat_number`, `price`, `payment_method`, `boarding_status`, `boarded_at`, `boarded_by` |
| `checkins` | Log de eventos de embarque. | `trip_passenger_id`, `status`, `method`, `created_by`, `created_at` |
| `categories` | Categorias financeiras. | `name`, `type`, `is_system`, `color` |
| `transactions` | **Ledger único** (entradas + saídas). | `type`, `category_id`, `description`, `amount`, `occurred_on`, `trip_id?`, `trip_passenger_id?`, `payment_method`, `attachment_path` |
| `notifications` | Notificações por usuário. | `user_id`, `title`, `body`, `link`, `read_at` |
| `activity_logs` | Auditoria automática (trigger). | `actor_id`, `table_name`, `record_id`, `action`, `old_data`, `new_data` |

**Constraints relevantes**

- `trip_passengers`: `UNIQUE (trip_id, passenger_id)` — não vende duas vezes o mesmo assento para a mesma pessoa.
- `trip_passengers`: `CHECK (price >= 0)`.
- `vehicles`: `CHECK (capacity > 0)`.
- `trips → drivers/vehicles`: `ON DELETE RESTRICT`.
- Índices: `trips(departure_at, status)`, `trip_passengers(trip_id)`, `transactions(occurred_on, type)`, GIN/trgm em `passengers(full_name, cpf, phone)`, `vehicles(plate)`.

### 3.3. Triggers

| Trigger | Efeito |
|---|---|
| `set_updated_at` | Mantém `updated_at` em todas as tabelas. |
| `tg_trip_passenger_revenue` | INSERT/UPDATE/DELETE em `trip_passengers` → cria/atualiza/remove a `transaction` de receita (categoria *Passagens*). **Elimina M1.** |
| `tg_check_capacity` | Bloqueia venda acima de `trips.seats_total`. |
| `tg_log_checkin` | Toda mudança de `boarding_status` grava linha em `checkins`. |
| `tg_audit` | Genérico: grava `activity_logs` em todas as tabelas de cadastro. |
| `tg_trip_code` | Gera `code` (`EP-XXXXX`) na criação da viagem. |

### 3.4. Views

- `v_trip_details` — viagem + rota + motorista + veículo + nº de passageiros + nº embarcados + receita.
- `v_financial_summary` — receita, despesa e lucro por mês.
- `v_dashboard_admin` — cards do dia (viagens, passageiros, faturamento, motoristas na estrada).

### 3.5. RLS (resumo)

| Tabela | Admin | Motorista |
|---|---|---|
| `profiles` | tudo | lê/edita **o próprio** |
| `drivers`, `vehicles`, `routes` | tudo | leitura (necessária para ver sua viagem) |
| `trips` | tudo | **SELECT apenas onde `driver_id = current_driver_id()`** |
| `trip_passengers` | tudo | SELECT/INSERT/UPDATE apenas em viagens suas |
| `passengers` | tudo | SELECT + INSERT (cadastro em viagem); sem DELETE |
| `checkins` | tudo | INSERT/SELECT nas suas viagens |
| `transactions`, `categories` | tudo | **nenhum acesso** |
| `activity_logs` | leitura | nenhum |
| `notifications` | tudo | apenas as suas |

---

## 4. Estrutura de pastas

```
expressoprime/
├── docs/
│   └── PLANO.md
├── supabase/
│   ├── migrations/          # 0001_extensions … 0009_seed_policies
│   └── seed.sql
├── public/                  # icons/, manifest.json, sw
└── src/
    ├── app/
    │   ├── (auth)/login
    │   ├── (admin)/
    │   │   ├── dashboard  passageiros  motoristas  veiculos
    │   │   ├── rotas      viagens/[id]  financeiro
    │   │   └── relatorios configuracoes
    │   ├── (driver)/motorista/
    │   │   ├── page.tsx            # próxima viagem
    │   │   └── viagens/[id]/checkin
    │   ├── (shared)/perfil
    │   ├── api/                    # reports/pdf, reports/excel, search, backup
    │   └── manifest.ts
    ├── core/                       # result, errors, guards, constants
    ├── features/
    │   ├── auth  passengers  drivers  vehicles  routes
    │   ├── trips checkin  finance  reports  dashboard
    │   ├── notifications  activity  search
    │   └── (cada uma: actions │ queries │ schemas │ hooks │ components │ types)
    ├── components/
    │   ├── ui/                     # shadcn
    │   ├── data-table/             # DataTable genérico
    │   ├── layout/                 # AppShell, Sidebar, Topbar, CommandK
    │   └── shared/                 # StatCard, StatusBadge, EmptyState, …
    ├── lib/
    │   ├── supabase/               # client, server, middleware, admin
    │   ├── validators/             # cpf, phone, plate
    │   ├── formatters/             # currency, date, phone, cpf
    │   ├── pdf/  excel/  qrcode/  offline/
    ├── hooks/  stores/  providers/
    └── types/database.types.ts     # gerado pelo Supabase CLI
```

---

## 5. Telas

**Auth:** Login · Recuperar senha
**Admin:** Dashboard · Passageiros · Motoristas · Veículos · Rotas · Viagens (lista) · Viagem (detalhe) · Financeiro · Relatórios · Configurações · Perfil
**Motorista:** Home (próxima viagem) · Minhas viagens · Viagem (detalhe) · Check-in · Novo passageiro · Perfil
**Transversal:** Busca global (⌘K) · Notificações · Impressão da lista · QR Code da viagem

---

## 6. Componentes reutilizáveis

`DataTable` (busca/filtro/ordenação/paginação/export) · `PageHeader` · `StatCard` · `StatusBadge` · `ConfirmDialog` · `FormDialog` · `EntityCombobox` (busca assíncrona de passageiro/motorista/veículo/rota) · `CurrencyInput` · `PhoneInput` · `CpfInput` · `DateTimePicker` · `EmptyState` · `Skeletons` · `ChartCard` · `CommandPalette` · `FileUpload` · `QrCodeDialog` · `OfflineBanner` · `BoardingCounter` · `PassengerBoardingRow` · `ThemeToggle`

---

## 7. Serviços (`lib/` + `features/*/services`)

`supabase/{client,server,admin,middleware}` · `auth.service` · `passenger.service` · `driver.service` · `vehicle.service` · `route.service` · `trip.service` · `checkin.service` · `finance.service` · `report.service` (PDF/Excel) · `storage.service` (upload + signed URL) · `notification.service` · `audit.service` · `search.service` · `realtime.service` · `offline-queue.service` · `backup.service`

---

## 8. Roadmap

| Fase | Entrega | Estado |
|---|---|---|
| **0** | Setup: dependências, Tailwind + shadcn, tema (dark mode), providers, PWA base, env | ✅ |
| **1** | Banco: 12 migrations — enums, tabelas, índices, triggers, views, RLS, storage, seed | ✅ |
| **2** | Auth: login, middleware, RBAC (3 camadas), AppShell admin + motorista | ✅ |
| **3** | Cadastros: `DataTable` genérico + Passageiros, Motoristas, Veículos, Rotas | ✅ |
| **4** | Viagens: CRUD, detalhe, adicionar passageiro, lotação, status, QR, impressão | ✅ |
| **5** | Motorista: home, minhas viagens, **check-in offline-first** + realtime, novo passageiro | ✅ |
| **6** | Financeiro: ledger, categorias, lançamentos, dashboard, gráficos (paleta validada) | ✅ |
| **7** | Relatórios: 8 tipos, export PDF/Excel no servidor, impressão do manifesto | ✅ |
| **8** | Diferenciais: busca ⌘K, notificações, uploads, leitor de QR, auditoria, backup | ✅ |
| **9** | PWA (instalação, offline), lint/typecheck/build limpos, deploy documentado | ✅ |

### O que ficou fora, de propósito

- **`middleware.ts` → `proxy.ts`** (Next 16 depreciou o nome). Não migrei porque um
  `proxy.ts` que o Next não reconhecesse desativaria a autenticação **em silêncio** — é
  uma troca para fazer com a documentação na mão, não no chute.
- **Build com `--webpack`**: o Serwist ainda não suporta Turbopack. Some quando o
  [serwist#54](https://github.com/serwist/serwist/issues/54) fechar.
- **Testes automatizados**: não foram pedidos. Os pontos que mais merecem teste são o
  trigger de receita, o de lotação e a idempotência do check-in.
```
