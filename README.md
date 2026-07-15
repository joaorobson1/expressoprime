# Expresso Prime

PWA de gestão para empresa de transporte de passageiros: viagens, embarque, cadastros,
financeiro e relatórios.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · shadcn/ui ·
Supabase (Postgres + Auth + Storage + Realtime) · TanStack Query/Table · Zustand ·
React Hook Form + Zod · Recharts · Serwist (PWA)

---

## Como rodar

```bash
npm install
cp .env.example .env.local     # preencha com as chaves do seu projeto Supabase
npm run dev
```

### Banco de dados

1. **Supabase → SQL Editor** → cole e execute [`supabase/apply-all.sql`](supabase/apply-all.sql).
   (Se o banco já tem as 10 primeiras migrations, rode só
   [`supabase/apply-pending.sql`](supabase/apply-pending.sql).)
2. Crie o administrador:
   ```bash
   node scripts/seed-admin.mjs voce@email.com SuaSenha123 "Seu Nome"
   ```

Cada migration também existe isolada em `supabase/migrations/`, para aplicar via CLI
(`supabase db push`) quando você tiver a senha do banco em mãos.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Desenvolvimento (Turbopack; o service worker fica desligado) |
| `npm run build` | Build de produção (**`--webpack`** — o Serwist ainda não suporta Turbopack) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run icons` | Regera os ícones do PWA a partir do SVG |
| `npm run db:types` | Regera `src/types/database.types.ts` (exige `DATABASE_URL`) |

---

## Como o sistema está organizado

```
src/
├── app/           (auth) · (admin) · (driver) · (account) · api/
├── core/          action() · Result · erros · constantes · paginação
├── features/      auth passengers drivers vehicles routes trips checkin
│                  finance reports notifications search storage activity
│                  └── cada uma: actions · queries · schemas · components
├── components/    ui (shadcn) · data-table · charts · layout · shared
├── lib/           supabase/ · formatters · validators · reports (pdf, excel)
├── hooks/  stores/  providers/  types/
supabase/migrations/
```

**Três regras sustentam o resto:**

1. **Zod é a fonte única da validação.** O mesmo schema valida o formulário (React Hook
   Form) e a Server Action. Nenhuma regra existe em dois lugares.
2. **Toda Server Action passa por `action()`** (`src/core/action.ts`): autoriza → valida →
   executa → traduz o erro. Ela devolve `ActionResult`, nunca lança para o cliente.
3. **A UI esconde; o banco proíbe.** Middleware, layout de servidor e RLS — três camadas.
   Um motorista que digitar `/financeiro` não vê tela vazia: a RLS nega antes.

---

## Decisões que não são óbvias

**A receita de passagem não se lança à mão.** Um trigger (`sync_ticket_revenue`) cria,
atualiza e remove a linha em `transactions` a partir de `trip_passengers`. Sem isso, a
mesma passagem seria contada duas vezes — uma no valor cobrado, outra no lançamento
manual — e o lucro do mês nunca fecharia.

**Check-in offline-first.** O motorista embarca gente onde não há sinal. Cada toque grava
na fila local (IndexedDB) com um `client_event_id`, atualiza a tela na hora e sincroniza
depois. O RPC `set_boarding_status` é idempotente por essa chave: reenviar o mesmo evento
não registra o embarque duas vezes.

**Nada é apagado.** Cadastros usam `deleted_at`. Excluir um passageiro de verdade levaria
junto o histórico de viagens e a receita das passagens dele.

**O papel do usuário vive em `app_metadata`.** Em `user_metadata`, o próprio motorista
poderia se promover a admin com um `updateUser()` no console do navegador.

**Views com `security_invoker = on`.** Sem isso, a view roda como dono (postgres) e
**ignora a RLS** — um motorista veria a viagem de todo mundo através dela.

**Relatórios e planilhas são gerados no servidor.** Montar um .xlsx de milhares de linhas
no navegador congela a aba — e quem abriria isso é um celular modesto.

**A paleta dos gráficos foi validada, não escolhida no olho.** Receita × despesa mantêm
ΔE 21,2 de separação sob protanopia. O verde fica abaixo de 3:1 de contraste no tema
claro, então todo gráfico tem visão de tabela — a leitura nunca depende só da cor.

---

## Deploy (Vercel)

1. Importe o repositório na Vercel.
2. Variáveis de ambiente (Production + Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` ← nunca exponha no cliente
   - `NEXT_PUBLIC_APP_URL` (a URL final, ex.: `https://app.expressoprime.com.br`)
   - `CRON_SECRET` (qualquer valor aleatório)
3. **Supabase → Authentication → URL Configuration:** adicione a URL de produção em
   *Site URL* e em *Redirect URLs* (`https://…/auth/callback`).
4. O backup noturno (`vercel.json` → 04:00 BRT) já vai junto: exporta o banco em JSON
   para o bucket privado `backups`.

O build de produção roda com `--webpack` — o Serwist (service worker) ainda não suporta
Turbopack. Já está no `package.json`; a Vercel usa esse script automaticamente.
