# Manual Técnico do Desenvolvedor — Lia (Soft Line Sistemas · Enterprise ERP)

Bem-vindo ao projeto **Lia**, assistente corporativa de dados **somente leitura** integrada ao **Enterprise ERP** (SQL Server multi-tenant), com suporte a **IA Local (Ollama / Lumi-4B)**, **IA em Nuvem (BYOK: Gemini, OpenAI, Anthropic)** e **Modo Consulta Direta (offline)**.

---

## Sumário
1. [Visão Geral da Arquitetura](#1-visão-geral-da-arquitetura)
2. [Fluxo de uma Requisição no Chat](#2-fluxo-de-uma-requisição-no-chat)
3. [Estrutura de Pastas (`LIA/`)](#3-estrutura-de-pastas-lia)
4. [Setup Local (Passo a Passo)](#4-setup-local-passo-a-passo)
5. [Banco de Controle (`data/control.db` — SQLite)](#5-banco-de-controle-datacontroldb--sqlite)
6. [Autenticação Multi-Tenant e Criptografia](#6-autenticação-multi-tenant-e-criptografia)
7. [Referência de Endpoints da API](#7-referência-de-endpoints-da-api)
8. [Catálogo de Módulos de Domínio e Tools](#8-catálogo-de-módulos-de-domínio-e-tools)
9. [Armadilhas Conhecidas do Enterprise ERP (SQL Server)](#9-armadilhas-conhecidas-do-enterprise-erp-sql-server)
10. [Segurança e Checklist de Produção](#10-segurança-e-checklist-de-produção)
11. [Padrões de UI, Componentes e TypeScript](#11-padrões-de-ui-componentes-e-typescript)
12. [Como Adicionar um Novo Módulo Analítico](#12-como-adicionar-um-novo-módulo-analítico)
13. [Testes, CI e Deploy](#13-testes-ci-e-deploy)
14. [Troubleshooting Rápido](#14-troubleshooting-rápido)
15. [Convenções de Git e Pull Request](#15-convenções-de-git-e-pull-request)

---

## 1. Visão Geral da Arquitetura

- **Framework:** Next.js `16.5` (App Router, `cacheComponents: true`) + React `19` + TypeScript `5` (**tipagem estrita, proibido `any`**)
- **Estilização:** Tailwind CSS v4 (tema escuro fosco com ladrilhos sutis `.tile-bg` — `#0b111d`, `#111a2b`, `#1f2c44`, `#3080ff`)
- **Gráficos:** Recharts (`components/InteractiveBarChart.tsx`)
- **Exportação:** PDF (`ExportPdfButton.tsx`), Excel `.xlsx` (`ExportExcelButton.tsx` via `xlsx`) e CSV (`ClientesTable.tsx`)
- **Voz:** Web Speech API (`pt-BR`) em `components/chat/VoiceButton.tsx`
- **Banco de Controle (Multi-tenant):** SQLite nativo (`node:sqlite` → `data/control.db`) com migrações automáticas em `lib/control-db.ts`
- **Banco dos Clientes (Somente Leitura):** SQL Server (`mssql`) com pool dinâmico por empresa e resolução IPv4 explícita (`lib/db.ts`)
- **IA Local:** Ollama (`http://localhost:11434/v1` / `/api/chat` com `think: false`) rodando `hf.co/HyperScale/lumi-4b-GGUF:Q4_K_M`
- **IA em Nuvem (BYOK):** `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic` (`lib/model.ts`)

---

## 2. Fluxo de uma Requisição no Chat

```mermaid
flowchart TD
  U["Usuário envia pergunta"] --> RL["Rate Limit (30 req/min por usuário)"]
  RL --> AUTH["Valida sessão (tidelli_session)"]
  AUTH --> GUARD["Prompt Guard (lib/security.ts)"]
  GUARD -->|Bloqueado| SEC["Retorna recusa + log security_block"]
  GUARD -->|Permitido| LOG["Registra evento query em audit_logs"]
  LOG --> MODE{"Provedor da empresa"}
  MODE -->|Sem chave/local| OFF["Modo Direto Offline (lib/offline.ts)"]
  MODE -->|local (Ollama/vLLM)| LOC["Interceptações determinísticas + Roteador JSON (think: false)"]
  MODE -->|Cloud (BYOK)| CLD["streamText + Tools Zod + ai_notes"]
  OFF --> DB["readOnlyQuery() + assertSafeReadOnlySql()"]
  LOC --> DB
  CLD --> DB
  DB --> SAN["sanitizeResultRows() (mascara campos sensíveis)"]
  SAN --> OUT["UIMessage Stream (Markdown / Tabelas / PDF / Excel)"]
```

---

## 3. Estrutura de Pastas (`LIA/`)

| Pasta / Arquivo | Responsabilidade |
| --- | --- |
| `app/page.tsx` | Tela principal do chat da Lia |
| `app/login/page.tsx` + `components/login/*` | Tela de login 3D (Three.js/R3F) — **não alterar sem aprovação** |
| `app/painel/page.tsx` | Visão Geral (KPIs e gráficos Recharts interativos) |
| `app/dre/page.tsx` | Demonstrativo de Resultado mensal (DRE + gráfico Recharts) |
| `app/clientes/page.tsx` | Carteira de clientes (ordenação por cabeçalho + CSV) |
| `app/configuracoes/page.tsx` | Configuração de IA da própria empresa (BYOK / Local) |
| `app/admin/page.tsx` | Painel admin: Empresas, Usuários, Auditoria, Métricas e Base Fiscal |
| `app/api/chat/route.ts` | Pipeline principal do chat |
| `app/api/auth/*` | `login`, `logout`, `me`, `switch-empresa` |
| `app/api/config/ia/*` | Salvar e testar token/URL de IA da empresa |
| `app/api/admin/*` | Endpoints restritos a `role === "admin"` |
| `components/Shell.tsx` | Sidebar Obsidian, seletor de empresa, histórico e header |
| `components/Chat.tsx` + `components/chat/*` | Chat modular (`ChatWelcome`, `ChatMessageList`, `ChatComposer`, `VoiceButton`, `CopyButton`, `ExportPdfButton`, `ExportExcelButton`) |
| `components/AdminClient.tsx` + `components/FiscalKbTab.tsx` | Administração completa + CRUD da Base Fiscal |
| `components/InteractiveBarChart.tsx` | Gráfico de barras Recharts em tema escuro |
| `lib/control-db.ts` | SQLite (`empresas`, `usuarios`, `audit_logs`, `fiscal_kb`) e migrações |
| `lib/db.ts` | Pool SQL Server multi-tenant, resolução IPv4 e `readOnlyQuery()` |
| `lib/crypto.ts` | `encrypt`/`decrypt` (AES-256-GCM), `hashPassword`/`verifyPassword` (`scrypt`) e assinatura HMAC |
| `lib/auth.ts` | Cookie `tidelli_session` (`HttpOnly`), `getSession`, `requireSession`, `requireAdminSession` |
| `lib/rate-limit.ts` | Rate limiting em memória (login e chat) |
| `lib/security.ts` | Prompt guard, blocklist SQL, allowlist dinâmica e sanitização de saída |
| `lib/schema-indexer.ts` / `lib/schema-search.ts` | Indexação de todas as tabelas seguras em `data/schemas/empresa-<id>.json` e busca RAG por sinônimos |
| `public/brand/` | Identidade oficial (`lia-logo.jpg`, `lia-icon.png`, `lia-favicon.png`) |
| `sql/setup_readonly_user.sql` | Script SQL obrigatório para criar login `lia_leitura` em produção |
| `scripts/regression-test.mjs` | Suíte automatizada de regressão (`npm run test:regression`) |
| `scripts/battery-test.mjs` | Bateria completa com 27 perguntas reais |

---

## 4. Setup Local (Passo a Passo)

### Pré-requisitos
- **Node.js 22+** (obrigatório por causa do módulo nativo `node:sqlite`)
- Acesso de rede/VPN ao SQL Server de teste
- *(Opcional)* **Ollama** rodando em `http://localhost:11434` com o modelo:
  ```bash
  ollama pull hf.co/HyperScale/lumi-4b-GGUF:Q4_K_M
  ```

### Instalação e execução
```bash
cd LIA
npm install
```

Crie `LIA/.env.local` (**nunca faça commit deste arquivo**):
```env
# Chave usada para AES-256-GCM e assinatura de sessão (32+ bytes aleatórios)
MASTER_KEY=<gere-uma-chave-forte>

# Banco SQL Server usado no seed inicial da "Empresa Teste"
DB_SERVER=<host-ou-ipv4>
DB_PORT=1433
DB_NAME=<nome-do-banco>
DB_USER=<usuario-somente-leitura>
DB_PASSWORD=<senha>

# Opcional: configuração padrão de IA (pode ser definida pela UI em /configuracoes)
AI_PROVIDER=google
AI_MODEL=
AI_API_KEY=
```

Suba o servidor de desenvolvimento:
```bash
npm run dev
# ou em porta específica:
npx next dev -p 3100
```

> **Windows / PowerShell 5.1:** não use `&&` ou `||` (use `;`). O `npm run dev -- -p 3100` pode perder o `--` no PowerShell; prefira `npx next dev -p 3100`.

---

## 5. Banco de Controle (`data/control.db` — SQLite)

Criado automaticamente na primeira execução. Nunca armazene dados de negócio dos clientes aqui — apenas metadados da plataforma:

| Tabela | Colunas principais | Observações |
| --- | --- | --- |
| `empresas` | `id`, `nome`, `cnpj`, `ativa`, `db_server`, `db_port`, `db_name`, `db_user`, `db_password_enc`, `ai_provider`, `ai_model`, `ai_base_url`, `ai_notes`, `ai_api_key_enc`, `created_at` | Senhas SQL e chaves de IA ficam **sempre criptografadas** com AES-256-GCM |
| `usuarios` | `id`, `empresa_id`, `login` (UNIQUE NOCASE), `nome`, `password_hash`, `role` (`admin`/`user`), `ativo`, `created_at` | `password_hash` usa `scrypt` com salt aleatório |
| `audit_logs` | `id`, `empresa_id`, `user_id`, `user_login`, `evento`, `detalhe`, `duracao_ms`, `created_at` | Eventos: `query`, `security_block`, `login_ok`, `login_fail`, `rate_limit`, `reindex` |
| `fiscal_kb` | `id`, `codigo`, `titulo`, `categoria`, `causa`, `permitidos`, `solucao`, `palavras_chave`, `ativo`, `updated_at` | Base editável pelo suporte em **Admin → Base Fiscal** (inclui Reforma IBS/CBS) |

> **Importante:** `ensureMigrations()` roda tanto na criação quanto ao reutilizar `globalThis._controlDb` em hot-reload. Ao adicionar novas colunas, sempre faça `PRAGMA table_info(...)` antes do `ALTER TABLE`.

---

## 6. Autenticação Multi-Tenant e Criptografia

- **Cookie de sessão:** `tidelli_session` (`HttpOnly`, `SameSite=Lax`, assinado com HMAC-SHA256 derivado de `MASTER_KEY`).
- **Isolamento por empresa:** todo usuário `user` consulta **exclusivamente** o SQL Server da empresa vinculada ao seu `empresa_id`.
- **Alternância de empresa:** apenas `role === "admin"` pode trocar a empresa ativa via `POST /api/auth/switch-empresa`.
- **Troca de credenciais:** ao editar dados de conexão de uma empresa em `PATCH /api/admin/empresas`, o pool SQL Server antigo é encerrado imediatamente com `invalidateEmpresaPool(id)`.

---

## 7. Referência de Endpoints da API

| Método | Rota | Acesso | Função |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Público (rate limit 10/5m) | Autentica usuário e emite cookie `tidelli_session` |
| `POST` | `/api/auth/logout` | Autenticado | Encerra sessão |
| `GET` | `/api/auth/me` | Autenticado | Retorna sessão atual e empresas disponíveis (se admin) |
| `POST` | `/api/auth/switch-empresa` | Admin | Alterna empresa em visualização |
| `POST` | `/api/chat` | Autenticado (rate limit 30/1m) | Pipeline do chat (UIMessage Stream) |
| `GET`/`POST` | `/api/config/ia` | Autenticado (`local` exige admin) | Consulta/salva provedor, modelo, `ai_base_url` e chave de IA |
| `POST` | `/api/config/ia/test` | Autenticado | Testa conectividade da IA configurada |
| `GET`/`POST`/`PATCH` | `/api/admin/empresas` | Admin | Lista, cria ou edita empresa, SQL Server e `ai_notes` |
| `POST` | `/api/admin/empresas/test` | Admin | Testa conexão SQL Server e alerta se usuário tiver permissão de escrita |
| `POST` | `/api/admin/empresas/reindex` | Admin | Reindexa catálogo semântico em `data/schemas/empresa-<id>.json` |
| `GET`/`POST`/`PATCH` | `/api/admin/usuarios` | Admin | Gerencia usuários e perfis |
| `GET` | `/api/admin/audit` | Admin | Retorna últimos eventos de `audit_logs` |
| `GET` | `/api/admin/metrics` | Admin | Métricas consolidadas por empresa (consultas, bloqueios, tempo médio) |
| `GET`/`POST`/`PATCH`/`DELETE` | `/api/admin/fiscal-kb` | Admin | CRUD da Base Fiscal personalizada |

---

## 8. Catálogo de Módulos de Domínio e Tools

| Arquivo | Funções principais | Tabelas SQL Server |
| --- | --- | --- |
| `lib/propostas.ts` | `consultarPropostas`, `formatPropostasMarkdown` | `Requisi`, `Requisi1`, `CLIENTEs`, `Produto` |
| `lib/vendas-detalhe.ts` | `getVendaPorPedidoOuNumero`, `formatVendaDetalheMarkdown` | `Venda`, `Venda1`, `CLIENTEs`, `Produto`, `Empresa` |
| `lib/estoque.ts` | `consultarEstoque`, `formatEstoqueMarkdown` | `Produto` |
| `lib/modules-erp.ts` | `getKardexProduto`, `getComprasRecentes`, `getComissoesResumo`, `getContratosResumo`, `getInadimplenciaClientes`, `getCurvaABCProdutos` (+ formatadores) | `Produto`, `Compra`, `Compra1`, `Fornec`, `Venda`, `Venda1`, `Comissao`, `Contrato`, `Receber`, `CLIENTEs` |
| `lib/dre.ts` | `getDRE` | `DRE`, `T_DRE` |
| `lib/clientes.ts` | `getRelatorioClientes` (`01/01/1990` sem compra) | `CLIENTEs`, `Venda` |
| `lib/movimentacao.ts` | `getMovimentacaoCliente` | `CLIENTEs`, `Venda`, `Receber`, `Caixa` |
| `lib/analytics.ts` | `analisarVendas`, `analisarFinanceiro` (`@@DATEFIRST`-safe) | `Venda`, `Venda1`, `Caixa`, `Receber`, `pagar` |
| `lib/metrics.ts` | `vendasPorMes`, `topClientes`, `topProdutos`, `caixaPorMes`, `contasReceberResumo`, `contasPagarResumo` | `Venda`, `Venda1`, `Caixa`, `Receber`, `pagar` |
| `lib/fiscal.ts` | `buscarRejeicaoSefaz`, `diagnosticarFiscalVenda`, `auditarCadastroFiscal` | `Venda`, `Venda1`, `CLIENTEs`, `Empresa`, `Produto` (+ `fiscal_kb` SQLite) |

---

## 9. Armadilhas Conhecidas do Enterprise ERP (SQL Server)

1. **Não existe tabela `Pedido`/`Pedidos`:**
   - Pedidos faturados ficam em `Venda.NumPed` (`Venda.Numero` = Nº Venda; itens em `Venda1`).
   - Propostas e pedidos não faturados ficam em **`Requisi`** (`Requisi.Pedido`) e **`Requisi1`** (`Requisi1.Pedido`).
   - Em `Requisi`, **`Status` é a Natureza da Operação** (ex.: `VENDA`), não o estado aberto/fechado. Proposta **em aberto** = `DataFinalizacao IS NULL AND DataEstorno IS NULL AND (NumVen IS NULL OR NumVen = 0)`.
2. **Nomes de colunas reais que costumam confundir:**
   - `Compra` usa **`Pedido`** (não `Numero`), `NF`, `Codfor`; `Compra1` faz `JOIN` por **`Pedido`** e usa **`Codpro`** e **`Custo`** (não `Preco`).
   - `Produto` usa **`Estoque`**, **`Estoque1..15`**, **`EstoqueReservado`** (não `Reservado`), **`QTDMinimo`** (não `EstMinimo`), **`NCM2`** (não `NCM`).
   - `Venda1` guarda CST/CSOSN na coluna **`Situacao`**. `Venda1.Total` pode vir `NULL` — sempre use `ISNULL(NULLIF(i.Total, 0), i.Qtd * i.Preco)`.
   - `Receber` e `pagar` — respeite a capitalização e lembre que a regra de baixa pode variar por cliente (documente particularidades em `ai_notes`).
3. **Dias da semana (`@@DATEFIRST`):**
   - Nunca confie em `DATEPART(WEEKDAY, ...)`. Use a fórmula independente de servidor:
     `((DATEDIFF(DAY, '19000106', col) % 7) + 7) % 7` (`0=Sáb, 1=Dom, 2=Seg, 3=Ter, 4=Qua, 5=Qui, 6=Sex`).
4. **Resolução IPv6 mDNS (`*.local`):**
   - No Windows, `SRV-S` pode resolver para `fe80::...` e travar o `tedious` no timeout. Por isso `lib/db.ts` resolve explicitamente para **IPv4** (`resolveServerIpv4`).
5. **Next.js 16 `cacheComponents`:**
   - Não use `export const dynamic = "force-dynamic"`. Em Server Components dinâmicos, envolva o conteúdo em `<Suspense>` e chame `await connection()`.
6. **`node:sqlite` retorna objetos com protótipo nulo:**
   - Sempre mapeie linhas vindas do SQLite para **objetos simples** (`{ ... }`) antes de passar de Server Component para Client Component.
7. **Lumi-4B (GGUF via Ollama):**
   - O template padrão emite tags `<think>` / `<tool_call>` em XML que o endpoint OpenAI compatível não converte para `tool_calls`. Por isso usamos `/api/chat` do Ollama com `think: false` e roteamento JSON em 2 etapas.

---

## 10. Segurança e Checklist de Produção

- **Somente leitura em banco de cliente:** toda query deve passar por `readOnlyQuery()`.
- **Login SQL de produção:** execute **`sql/setup_readonly_user.sql`** no SQL Server de cada cliente para criar `lia_leitura` (sem `db_owner` e com `DENY` em tabelas sensíveis).
- **Defesa em profundidade (`lib/security.ts`):**
  1. `checkUserPromptSafety()` bloqueia perguntas com `senha`/`password`, `UPDATE`/`DELETE`/`INSERT`/`DROP` e tentativas de bypass.
  2. `assertSafeReadOnlySql()` bloqueia múltiplas instruções, DDL/DML e tabelas/colunas sensíveis.
  3. `sanitizeResultRows()` mascara campos sensíveis caso retornem em queries dinâmicas.
- **SSRF Guard:** apenas administradores podem apontar `ai_base_url` para endereços `local` (ex.: `http://localhost:11434/v1`).
- **Auditoria:** todo bloqueio, login, rate limit e consulta fica registrado em `audit_logs`.
- **SQL Server on-premise:** nunca exponha portas `1433`/`6973` diretamente na internet; use **Cloudflare Tunnel** ou **VPN (WireGuard / Tailscale)**.

---

## 11. Padrões de UI, Componentes e TypeScript

- **Sem `any`:** use tipos explícitos, `unknown` com narrowing ou interfaces em `lib/`.
- **Sem limites artificiais:** quando o usuário pede uma lista completa (ex.: produtos com estoque negativo), não corte para "top 25".
- **Imagens com dimensões explícitas:** ao usar `<img>` para ícones da marca (`/brand/lia-icon.png`), sempre passe `width`, `height` e `style={{ width, height }}` para evitar layout shift ou escala gigante em cache.
- **Componentização:** mantenha componentes focados e reutilizáveis (ex.: `components/chat/*`, `components/FiscalKbTab.tsx`, `components/InteractiveBarChart.tsx`).
- **Tema:** respeite o padrão escuro fosco (`#0b111d`, `#111a2b`, `#1f2c44`, `#3080ff`, texto `#e5edf8` / secundário `#8fa2be`).
- **Login preservado:** não altere `app/login/page.tsx` ou `components/login/*` sem alinhamento prévio.

---

## 12. Como Adicionar um Novo Módulo Analítico

1. **Inspecione as colunas reais** no SQL Server antes de escrever SQL (evita `Invalid column name`).
2. **Crie a função e o formatador Markdown** em `lib/` usando `readOnlyQuery()`, `ISNULL(...)` e resumo executivo no topo (contagem + total em `R$` quando aplicável).
3. **Conecte nos 3 fluxos:**
   - `app/api/chat/route.ts` → *tool* Zod para Cloud AI **e** interceptação determinística para IA Local (Lumi-4B).
   - `lib/offline.ts` → palavra-chave correspondente para o modo direto.
   - `scripts/regression-test.mjs` → adicione pelo menos 1 cenário de teste.
4. **Se for regra/rejeição fiscal** (incluindo Reforma IBS/CBS): prefira cadastrar em **Administração → Base Fiscal** (`fiscal_kb`) sem precisar de deploy.
5. **Valide:**
   ```bash
   npx tsc --noEmit
   npm run test:regression
   ```

---

## 13. Testes, CI e Deploy

- **Type-check obrigatório:** `npx tsc --noEmit` (deve retornar `0`).
- **Suíte de regressão:** `npm run test:regression` (valida rotas, bloqueios de segurança e consultas douradas). Aceita `BASE_URL`, `TEST_LOGIN`, `TEST_PASSWORD`.
- **Bateria completa (27 perguntas):**
  ```bash
  node scripts/battery-test.mjs
  ```
- **CI (`.github/workflows/ci.yml`):** roda `npm ci` e `npx tsc --noEmit` em todo push/PR.
- **Docker & Deploy em produção:** veja [DEPLOY.md](./DEPLOY.md).

---

## 14. Troubleshooting Rápido

| Sintoma | Causa provável | Solução |
| --- | --- | --- |
| `Failed to connect to SRV-S:6973 in 10000ms` | Hostname resolveu para IPv6 link-local ou VPN/rede caiu | Verifique `Test-NetConnection <ip> -Port 6973`; `lib/db.ts` já força IPv4 |
| `Invalid column name '...'` | Variação de schema do ERP | Confira as colunas reais no SQL Server (`INFORMATION_SCHEMA.COLUMNS`) |
| `Only plain objects... can be passed to Client Components` | Linha crua do `node:sqlite` (null-prototype) | Mapeie explicitamente para objeto literal antes de retornar de `lib/control-db.ts` |
| `Another next dev server is already running` | Já existe um `next dev` em outra porta (ex.: `3000`) | Use o servidor ativo ou finalize o PID antes de subir outro |
| Resposta vazia ou lenta com IA local | Ollama desligado ou modelo rodando em CPU sem `think: false` | Confirme `http://localhost:11434/api/tags` e priorize interceptações determinísticas |
| Ícone da Lia aparece gigante | CSS em cache após troca de asset | Mantenha `width`, `height` e `style` explícitos e recarregue com `Ctrl+F5` |

---

## 15. Convenções de Git e Pull Request

- **Branches:** `feat/<modulo>`, `fix/<problema>`, `docs/<assunto>`.
- **Commits:** claros e objetivos em português ou inglês consistente (ex.: `feat(fiscal): adiciona base fiscal editavel no admin`).
- **Antes de abrir PR:**
  - [ ] `npx tsc --noEmit` passou sem erros.
  - [ ] `npm run test:regression` passou (quando alterar consultas/rotas).
  - [ ] Nenhum segredo (`.env.local`, senhas, tokens, `data/control.db`) foi incluído no commit.
  - [ ] Nenhum `any` foi adicionado em código novo.
  - [ ] Mudanças em regras do ERP foram documentadas neste manual ou em `ai_notes`.
