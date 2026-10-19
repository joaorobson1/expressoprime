# Expresso Prime

Sistema de gestão para transporte intermunicipal de passageiros. Reúne em um só lugar o
cadastro de passageiros, a venda de passagens, a operação das viagens, o financeiro e os
relatórios, com uma área própria para o motorista usar no celular durante o embarque.

Funciona como PWA: pode ser instalado na tela inicial e o check-in de passageiros continua
funcionando sem internet, sincronizando quando o sinal volta.

## Funcionalidades

**Administração**

- Cadastro de passageiros, motoristas, veículos e rotas, com documentos anexados
- Criação de viagens com controle de lotação pelo veículo
- Venda de passagens com forma de pagamento e valores a receber
- Lista de embarque em tempo quase real, com impressão
- Financeiro com receitas e despesas por categoria; a receita das passagens é lançada
  automaticamente
- Painel com indicadores do dia e do mês
- Relatórios por viagem, motorista, veículo, rota, cidade e passageiro, exportáveis em PDF
  e Excel
- Histórico de alterações e backup diário

**Motorista**

- Lista das próprias viagens e da próxima partida
- Início e encerramento da viagem, com registro dos horários reais
- Check-in de passageiros por toque ou QR Code, inclusive offline
- Inclusão de passageiro no embarque
- Notificações de viagem atribuída, remarcada ou cancelada

## Tecnologias

| Camada | Ferramentas |
|---|---|
| Aplicação | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS 4, shadcn/ui, Recharts, TanStack Table |
| Formulários | React Hook Form, Zod |
| Banco de dados | Neon (PostgreSQL), Drizzle ORM |
| Autenticação | Neon Auth |
| Arquivos | Vercel Blob (armazenamento privado) |
| Offline / PWA | Serwist, IndexedDB (idb-keyval), Zustand |
| Relatórios | @react-pdf/renderer, ExcelJS |

## Requisitos

- Node.js 22.9 ou superior
- Conta no [Neon](https://neon.com) com o Neon Auth habilitado
- Conta na [Vercel](https://vercel.com) com um Blob store privado

## Instalação

```bash
git clone https://github.com/joaorobson1/expressoprime.git
cd expressoprime
npm install
cp .env.example .env.local
```

Preencha o `.env.local` (veja abaixo) e prepare o banco:

```bash
npm run db:migrate
npm run seed:admin -- admin@empresa.com.br SenhaForte123 "Nome do Administrador"
npm run dev
```

O sistema fica disponível em `http://localhost:3000`.

Depois de criar o administrador, acesse o Neon Console, vá em **Auth > Users** e use a
opção **Make admin** nesse usuário. Essa permissão é necessária para que o sistema consiga
criar as contas dos motoristas.

## Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `DATABASE_URL` | Connection string do Neon (versão *pooled*) |
| `NEON_AUTH_BASE_URL` | URL do Neon Auth, exibida em Auth no console do Neon |
| `NEON_AUTH_COOKIE_SECRET` | Texto aleatório com no mínimo 32 caracteres |
| `BLOB_READ_WRITE_TOKEN` | Token do Blob store privado da Vercel |
| `NEXT_PUBLIC_APP_URL` | Endereço público do sistema |
| `CRON_SECRET` | Texto aleatório usado para autorizar o backup automático |

Para gerar os valores aleatórios:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

No Neon Auth, cadastre `http://localhost:3000` e o domínio de produção como domínios
confiáveis.

## Scripts

| Comando | Descrição |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Executa o build de produção |
| `npm run lint` | Análise estática com ESLint |
| `npm run typecheck` | Verificação de tipos |
| `npm run db:migrate` | Aplica as migrations pendentes |
| `npm run seed:admin` | Cria ou promove o primeiro administrador |
| `npm run icons` | Gera os ícones do PWA |

## Estrutura

```
db/migrations/      Schema do banco em SQL (tabelas, triggers, views e funções)
scripts/            Migrations, criação do administrador e geração de ícones
src/
  app/              Rotas: (auth), (admin), (driver), (account) e api/
  core/             Server Actions, erros, constantes e paginação
  db/               Conexão, schema Drizzle e utilitários de consulta
  features/         Módulos por domínio (actions, queries, schemas, componentes)
  components/       Componentes de interface compartilhados
  lib/              Autenticação, arquivos, formatação e relatórios
  hooks/ stores/    Hooks e estado do cliente (fila offline)
  proxy.ts          Proteção das rotas autenticadas
```

## Arquitetura

O navegador não acessa o banco diretamente. Toda leitura e escrita passa pelo servidor,
por Server Actions e consultas em Drizzle, e cada ação valida o perfil do usuário antes de
executar. Na área do motorista, todas as consultas são filtradas pelas viagens atribuídas a
ele, e as mudanças de status seguem um ciclo fixo: agendada, embarque, em viagem e
concluída. O cancelamento é feito apenas pela administração.

As regras que precisam valer em qualquer situação ficam no próprio banco, como triggers:
limite de assentos, lançamento automático da receita das passagens, cancelamento em cascata
quando a viagem é cancelada, registro de cada check-in e auditoria das alterações.

O schema é mantido em SQL, em `db/migrations/`. O arquivo `src/db/schema.ts` descreve as
mesmas tabelas para o Drizzle e deve ser atualizado junto com cada nova migration.

Datas e horários são tratados no fuso de Brasília (`America/Sao_Paulo`), tanto na exibição
quanto nos filtros e nos lançamentos financeiros.

Os documentos (CNH, CRLV, RG e comprovantes) ficam em armazenamento privado. O envio vai
direto do navegador para o Vercel Blob, com autorização prévia do servidor, e a leitura
acontece pela rota `/api/files`, que confere a permissão a cada acesso.

Registros não são apagados: cadastros e lançamentos usam exclusão lógica (`deleted_at`),
o que preserva o histórico de viagens e o financeiro.

## Deploy

1. Importe o repositório na Vercel.
2. Em **Storage**, crie um Blob store com acesso **Private** e conecte ao projeto.
3. Cadastre as variáveis de ambiente em Production e Preview.
4. Adicione o domínio de produção aos domínios confiáveis do Neon Auth.
5. Rode `npm run db:migrate` com a `DATABASE_URL` de produção.

O build usa webpack (`next build --webpack`), exigido pelo Serwist para gerar o service
worker. O backup diário está agendado em `vercel.json` e grava uma cópia do banco em JSON
no Blob privado.
