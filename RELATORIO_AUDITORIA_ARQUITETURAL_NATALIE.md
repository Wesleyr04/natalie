# Relatório Técnico Completo de Auditoria Arquitetural e de Banco de Dados — E-Commerce Nataliê

**Data da Auditoria:** 26 de Novembro de 2026  
**Auditor Responsável:** Arquiteto de Software Sênior & Auditor de Segurança e Código  
**Modo de Execução:** Estritamente Somente Leitura (*Read-Only*)  
**Ambiente:** Repositório Local Nataliê (`D:\Projetos\Nataliê`)  
**Status da Suíte de Testes:** 70 testes executados, 70 aprovados (0 falhas)

---

## Sumário Executivo

Este documento consolida a auditoria técnica profunda de ponta a ponta na loja virtual **Nataliê**. A análise investigou a estrutura de código, segurança, modelos de dados, persistência em PostgreSQL, transações, gateways de pagamento (migração PagueZy e isolamento legado Asaas), estado no frontend, mascaramento de dados (LGPD) e prontidão operacional para deploy em produção na plataforma Vercel.

---

## 1. Mapa do Repositório e Stack Real

### 1.1 Estrutura de Pastas e Responsabilidade de Camada

```
D:\Projetos\Nataliê\
├── .data/                  # Fallback local de persistência JSON em desenvolvimento (orders.json)
├── .vercel/                # Metadados e links de deploy da CLI Vercel (.env.preview.local, project.json)
├── api/                    # Funções Serverless (Endpoints HTTP de pedidos, pagamentos e webhooks)
│   ├── orders.js           # POST /api/orders (criação) e GET /api/orders?id=&token= (consulta)
│   ├── orders/
│   │   └── [id].js         # GET /api/orders/:id?token= (consulta direta protegida contra IDOR)
│   ├── payments/
│   │   ├── credit-card.js  # POST /api/payments/credit-card (Bloqueado por SAQ D / PCI DSS)
│   │   └── pix.js          # POST /api/payments/pix (Geração de Pix via PagueZy com fallback Asaas)
│   └── webhooks/
│       ├── asaas.js        # POST /api/webhooks/asaas (Recepção de webhooks legados Asaas)
│       └── paguezy.js      # POST /api/webhooks/paguezy (Recepção oficial de webhooks PagueZy)
├── assets/                 # Fotografias comerciais e assets estáticos (27 imagens finais de catálogo)
│   └── catalogo/           # 3 fotos por produto em alta definição para os 9 produtos canônicos
├── css/                    # Estilos CSS nativos modulares (tokens, layout, componentes, responsividade)
├── js/                     # Lógica frontend nativa em ES Modules (Vanilla JS)
│   ├── data/               # Catálogo canônico de produtos (products.js) e árvore de decisão do chatbot
│   ├── domain/             # Regras de negócio puras (carrinho, frete, moeda, validações, chatbot)
│   ├── persistence/        # Abstrações de armazenamento local não-confiável (localStorage/sessionStorage)
│   ├── state/              # Gerenciador de estado unidirecional (Store + Reducer com idempotência)
│   └── ui/                 # Componentes de interface (DOM, grid, PDP modal, checkout, chatbot widget)
├── server/                 # Camada de infraestrutura e serviços de backend (Node.js ESM)
│   ├── asaasClient.js      # Cliente HTTP legado para API v3 do Asaas
│   ├── orderService.js     # Recálculo seguro contra manipulação de preço e validação de clientes
│   ├── ordersRepository.js # Repositório unificado: PostgreSQL transacional (prod) / JSON (dev)
│   ├── paguexyClient.js    # Re-export de retrocompatibilidade
│   ├── paguezyClient.js    # Cliente HTTP oficial para API v1 da PagueZy (Headers X-Api-Key/Secret)
│   ├── paymentService.js   # Orquestrador Pix, anti-tampering, HMAC-SHA256 e máquina de estados
│   └── rateLimiter.js      # Rate Limiter por janela deslizante baseado em IP de origem
├── tests/                  # Suíte completa de testes nativos com node:test e node:assert (70 testes)
├── dev-server.mjs          # Servidor HTTP local de desenvolvimento sem dependências externas
├── index.html              # Ponto de entrada SPA/SSR estático do e-commerce
├── package.json            # Metadados e scripts do projeto
├── vercel.json             # Configuração de cabeçalhos de segurança (CSP, HSTS, frame-ancestors)
├── .env.example            # Documentação canônica das variáveis de ambiente
└── .env.local              # Variáveis de ambiente locais (não versionadas)
```

### 1.2 Dependências Reais e Scripts (`package.json`)

```json
{
  "name": "natalie-vitrine-natal",
  "version": "1.0.0",
  "private": true,
  "description": "Vitrine demonstrativa de e-commerce sazonal de produtos natalinos (HTML, CSS e JavaScript nativos).",
  "type": "module",
  "scripts": {
    "start": "node dev-server.mjs",
    "build": "node --test \"tests/*.test.mjs\"",
    "test": "node --test \"tests/*.test.mjs\""
  },
  "engines": {
    "node": ">=20"
  },
  "dependencies": {
    "pg": "^8.23.1"
  }
}
```

- **Framework / Runtime:** Zero frameworks pesados (sem React, Vue, Next.js ou Express). Frontend 100% Vanilla ES Modules e Backend 100% Node.js nativo (`>=20`).
- **Driver de Banco de Dados:** `pg` (`^8.23.1`) — Driver PostgreSQL oficial para Node.js com pooling nativo.
- **Scripts:**
  - `npm start`: Inicia o servidor de desenvolvimento local `dev-server.mjs` na porta 5173.
  - `npm test`: Executa os testes automatizados utilizando o test runner nativo do Node.js (`node:test`).
  - `npm run build`: **Configurado para rodar `node --test "tests/*.test.mjs"`**. Ou seja, a Vercel executa os 70 testes automatizados durante a etapa de build. Se qualquer teste falhar, o deploy é cancelado preventivamente.

### 1.3 Configuração de Deploy na Vercel

Configuração em `vercel.json` e `.vercelignore`:
- **Serverless Functions:** A Vercel detecta automaticamente todos os arquivos `.js` dentro da pasta `/api` e os compila como endpoints serverless independentes.
- **`cleanUrls: true`:** Remove sufixos `.html` das rotas.
- **Cabeçalhos de Segurança:** Configuração global em todas as rotas (`/(.*)`):
  - `Content-Security-Policy`: Restritivo (`default-src 'self'`), permitindo apenas imagens locais, `data:` e `https://images.unsplash.com`.
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` (anti-clickjacking)
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
- **Exclusões de Deploy (`.vercelignore`):** `tests/`, `dev-server.mjs`, `.git`, `.github`, `*.log`, `.env*`.

---

## 2. Investigação Profunda do Banco de Dados

### 2.1 Driver e Abstração Utilizados
- **Driver Real:** PostgreSQL via módulo oficial `pg` (`pg.Pool`), instanciado em `server/ordersRepository.js`.
- **ORM / Query Builder:** **Nenhum**. O projeto não utiliza Prisma, Drizzle, Sequelize ou TypeORM. As queries SQL são escritas à mão com queries parametrizadas (`$1, $2, ...`), garantindo proteção nativa contra SQL Injection e máximo controle sobre transações ACID.
- **Camada de Repositório:** A classe `OrdersRepository` isola completamente o acesso a dados de toda a camada de domínio e serviços.

### 2.2 Conexão, Pool, SSL e Timeouts
A inicialização do pool é inspecionada no construtor de `OrdersRepository`:

```javascript
this.databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? '';
this.isProduction =
  options.isProduction ??
  (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production');

if (this.databaseUrl) {
  const isLocalhost =
    this.databaseUrl.includes('localhost') || this.databaseUrl.includes('127.0.0.1');
  this.pool = new pg.Pool({
    connectionString: this.databaseUrl,
    ssl: isLocalhost ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });
}
```

- **Pooling:** `max: 10` conexões por instância de pool, com `idleTimeoutMillis: 30000` (30 segundos).
- **Timeout de Conexão:** `connectionTimeoutMillis: 5000` (5 segundos) para evitar bloqueios em caso de degradação de rede externa.
- **SSL:** Desativado em `localhost`/`127.0.0.1`, e ativado com `{ rejectUnauthorized: false }` para compatibilidade com provedores serverless como Neon, Vercel Postgres, Supabase e AWS RDS.

### 2.3 Comportamento do Security Gate em Produção

```javascript
async ensureReady() {
  if (this.isProduction && !this.databaseUrl) {
    const msg =
      'CRITICAL CONFIG ERROR: DATABASE_URL não configurada em ambiente de produção (Vercel). ' +
      'O fluxo de pagamentos foi bloqueado preventivamente conforme a política de segurança.';
    console.error(`[OrdersRepository] ${msg}`);
    throw new Error(msg);
  }

  if (this.pool) {
    await this.ensurePostgresSchema();
  } else {
    await this.ensureLocalLoaded();
  }
}
```

> [!IMPORTANT]
> **Zero Simulação em Produção:** Se a aplicação for executada em ambiente onde `NODE_ENV === 'production'` ou `VERCEL_ENV === 'production'` e a variável `DATABASE_URL` não estiver definida, **o sistema entra em BLOCK preventivo imediato**. A criação de pedidos e o fluxo financeiro são abortados e não há fallback silencioso para arquivos locais.

### 2.4 Esquema de Tabelas, Índices e Constraints (PostgreSQL)

```mermaid
erDiagram
    orders ||--o{ webhook_events : "referencia via order_id"
    orders {
        varchar(64) id PK
        varchar(64) order_token UK
        varchar(64) asaas_customer_id
        varchar(64) asaas_payment_id
        varchar(128) paguezy_payment_id
        varchar(32) status
        varchar(32) payment_method
        integer subtotal_cents
        integer shipping_cents
        integer total_cents
        jsonb items
        jsonb customer
        jsonb shipping_address
        jsonb card_details
        text pix_qr_code_base64
        text pix_copy_paste
        text pix_expiration
        jsonb events
        bigint created_at
        bigint updated_at
    }
    webhook_events {
        varchar(128) event_id PK
        varchar(64) event_type
        varchar(64) order_id FK
        jsonb payload
        bigint processed_at
    }
```

#### Tabela 1: `orders`
| Coluna | Tipo | Restrições | Finalidade |
| :--- | :--- | :--- | :--- |
| `id` | `VARCHAR(64)` | `PRIMARY KEY` | Identificador público determinístico (ex: `NTL-20261126-A1B2C3`) |
| `order_token` | `VARCHAR(64)` | `NOT NULL UNIQUE` | Token de segurança de 48 chars hex (anti-IDOR) |
| `asaas_customer_id` | `VARCHAR(64)` | `NULLABLE` | ID do cliente no Asaas (legado/fallback) |
| `asaas_payment_id` | `VARCHAR(64)` | `NULLABLE` | ID da cobrança no Asaas (legado/fallback) |
| `paguezy_payment_id` | `VARCHAR(128)` | `NULLABLE` | ID da cobrança/transação na PagueZy (`transaction_id`) |
| `status` | `VARCHAR(32)` | `NOT NULL` | Estado FSM (`PENDING`, `AWAITING_PAYMENT`, `CONFIRMED`, `FAILED`, `CANCELLED`, `PAYMENT_AMOUNT_MISMATCH`) |
| `payment_method` | `VARCHAR(32)` | `NULLABLE` | Método utilizado (`PIX`, `CREDIT_CARD`) |
| `subtotal_cents` | `INTEGER` | `NOT NULL` | Subtotal calculado rigorosamente em centavos |
| `shipping_cents` | `INTEGER` | `NOT NULL` | Valor oficial do frete em centavos |
| `total_cents` | `INTEGER` | `NOT NULL` | Total geral em centavos (anti-float rounding error) |
| `items` | `JSONB` | `NOT NULL` | Itens validados contra o catálogo canônico |
| `customer` | `JSONB` | `NOT NULL` | Dados do comprador (nome, email, cpf, phone) |
| `shipping_address` | `JSONB` | `NOT NULL` | Endereço completo de entrega |
| `card_details` | `JSONB` | `NULLABLE` | Metadados (bandeira, últimos 4 dígitos — sem PAN/CVV) |
| `pix_qr_code_base64` | `TEXT` | `NULLABLE` | Imagem base64 do QR Code Pix |
| `pix_copy_paste` | `TEXT` | `NULLABLE` | Código Copia e Cola EMV |
| `pix_expiration` | `TEXT` | `NULLABLE` | Data ISO de expiração do Pix |
| `events` | `JSONB` | `NOT NULL DEFAULT '[]'` | Trilha de auditoria cronológica de eventos |
| `created_at` | `BIGINT` | `NOT NULL` | Timestamp Epoch em ms |
| `updated_at` | `BIGINT` | `NOT NULL` | Timestamp Epoch em ms |

**Índices da Tabela `orders`:**
- `CREATE INDEX IF NOT EXISTS idx_orders_asaas_payment_id ON orders(asaas_payment_id);`
- `CREATE INDEX IF NOT EXISTS idx_orders_paguezy_payment_id ON orders(paguezy_payment_id);`
- `CREATE INDEX IF NOT EXISTS idx_orders_token ON orders(order_token);`
- `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);`

#### Tabela 2: `webhook_events`
| Coluna | Tipo | Restrições | Finalidade |
| :--- | :--- | :--- | :--- |
| `event_id` | `VARCHAR(128)` | `PRIMARY KEY` | Chave de desduplicação (`${paymentId}:${eventType}`) |
| `event_type` | `VARCHAR(64)` | `NOT NULL` | Tipo do evento reportado pelo gateway |
| `order_id` | `VARCHAR(64)` | `NULLABLE` | ID do pedido associado |
| `payload` | `JSONB` | `NOT NULL` | Payload bruto original recebido no webhook |
| `processed_at` | `BIGINT` | `NOT NULL` | Timestamp Epoch em ms do processamento |

**Índice da Tabela `webhook_events`:**
- `CREATE INDEX IF NOT EXISTS idx_webhook_events_order_id ON webhook_events(order_id);`

### 2.5 Ciclo de Vida, Migrações e Resiliência se o Banco Estiver Vazio
- **Auto-Migração DDL:** O método `ensurePostgresSchema()` é chamado sob demanda antes da primeira consulta ou gravação.
- Ele abre uma transação com `client.query('BEGIN')`, executa a DDL com cláusulas `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `ALTER TABLE ... ALTER COLUMN ... DROP NOT NULL` e `CREATE INDEX IF NOT EXISTS`, fechando com `COMMIT`.
- **Comportamento se o banco estiver vazio hoje:** O sistema **cria todas as tabelas e índices automaticamente** logo na primeira operação que chegue ao backend. O sistema **não quebra** por ausência prévia de tabelas ou por falta de seeds manuais.

### 2.6 Persistência em Desenvolvimento vs. Produção
- **Em Desenvolvimento (quando `DATABASE_URL` não está setada e fora de produção):**
  - O repositório utiliza o fallback local `server/ordersRepository.js`.
  - Mantém mapas em memória (`localOrdersById`, `localPaymentIdToOrderId`, `localProcessedWebhooks`).
  - Serializa e grava assincronamente no arquivo local `.data/orders.json`.
  - A função `safeWrite()` implementa até 5 tentativas com backoff progressivo caso o arquivo `.json` esteja ocupado por processos simultâneos (`EBUSY` / `EPERM`).
- **Em Produção:**
  - O fallback `.data/orders.json` é totalmente ignorado.
  - O uso do PostgreSQL é compulsório. As operações de alteração de pedidos (`update`) e concorrência de webhooks (`recordWebhookEvent`) executam bloqueios transacionais a nível de linha (`SELECT ... FOR UPDATE`), garantindo idempotência e consistência estrita ACID entre instâncias serverless paralelas da Vercel.

### 2.7 Estado Atual do Ambiente Local
Auditoria executada via Node.js nos arquivos `.env*` existentes:
- `.env`: **Não existe** na raiz do projeto.
- `.env.local`: **Presente**. Contém `VERCEL_OIDC_TOKEN`, `PAGUEZY_API_URL`, `PAGUEZY_COMPANY_ID`, `PAGUEZY_API_KEY` e `PAGUEZY_API_SECRET`.
- **`DATABASE_URL` no ambiente local:** **AUSENTE**. Não está configurada no `.env.local`. Por isso, ao rodar localmente com `npm start`, o projeto utiliza o fallback `.data/orders.json`.
- **`PAGUEZY_WEBHOOK_SECRET` no ambiente local:** **AUSENTE** no `.env.local` (apenas exemplificada em `.env.example`).

---

## 3. Arquitetura de Backend, APIs e Pagamentos

### 3.1 Mapeamento das Rotas em `api/`

| Rota | Arquivo | Método | Autenticação / Autorização | Rate Limit | Serviço Chamado |
| :--- | :--- | :---: | :--- | :---: | :--- |
| `/api/orders` | `api/orders.js` | `POST` | Pública (qualquer cliente montando sacola) | 15 req/min por IP | `orderService.createOrder()` |
| `/api/orders` | `api/orders.js` | `GET` | Obrigatório `token` (`x-order-token` ou `?token=`) | 60 req/min por IP | `ordersRepository.findById()` |
| `/api/orders/[id]` | `api/orders/[id].js` | `GET` | Obrigatório `token` (`x-order-token` ou `?token=`) | 60 req/min por IP | `ordersRepository.findById()` |
| `/api/payments/pix` | `api/payments/pix.js` | `POST` | Opcional `orderToken` (se enviado, valida contra pedido) | 15 req/min por IP | `paymentService.processPixPayment()` |
| `/api/payments/credit-card` | `api/payments/credit-card.js` | `POST` | **Bloqueada Preventivamente (HTTP 403 SAQ D)** | N/A | Nenhum (retorna `PCI_DSS_CARD_SUSPENDED`) |
| `/api/webhooks/paguezy` | `api/webhooks/paguezy.js` | `POST` | Assinatura criptográfica `X-PagueZy-Signature` (HMAC-SHA256) | N/A (Vercel Serverless) | `paymentService.processPaguezyWebhook()` |
| `/api/webhooks/asaas` | `api/webhooks/asaas.js` | `POST` | Token fixo `asaas-access-token` vs `ASAAS_WEBHOOK_TOKEN` | N/A (Vercel Serverless) | `paymentService.processAsaasWebhook()` |

### 3.2 Fluxo Ponta a Ponta de um Pedido (PagueZy)

```mermaid
sequenceDiagram
    autonumber
    actor Comprador as Comprador / Browser
    participant CheckoutUI as js/ui/checkout.js
    participant APIOrders as api/orders.js
    participant OrderService as server/orderService.js
    participant APIPix as api/payments/pix.js
    participant PaymentService as server/paymentService.js
    participant PaguezyClient as server/paguezyClient.js
    participant PaguezyAPI as API PagueZy (Externa)
    participant OrdersRepo as server/ordersRepository.js
    participant WebhookAPI as api/webhooks/paguezy.js

    Comprador->>CheckoutUI: Preenche dados e clica em "Gerar Chave e QR Code Pix"
    CheckoutUI->>APIOrders: POST /api/orders (items, customer, shippingAddress)
    APIOrders->>OrderService: createOrder(orderInput)
    OrderService->>OrderService: Valida CPF, e-mail, telefone, CEP
    OrderService->>OrderService: Recálculo canônico dos itens (preços canônicos) e frete
    OrderService->>OrdersRepo: create(orderData com status PENDING e orderToken)
    OrdersRepo-->>OrderService: Pedido persistido
    OrderService-->>APIOrders: Retorna pedido sanitizado + orderToken
    APIOrders-->>CheckoutUI: 201 Created { ok: true, order, orderToken }

    CheckoutUI->>APIPix: POST /api/payments/pix { orderId, orderToken }
    APIPix->>PaymentService: processPixPayment(orderId)
    PaymentService->>OrdersRepo: findById(orderId)
    PaymentService->>PaguezyClient: createPixPayment({ amount: order.totalCents, payment_method: 'pix', external_reference: order.id })
    PaguezyClient->>PaguezyAPI: POST /payments (Headers X-Api-Key e X-Api-Secret)
    PaguezyAPI-->>PaguezyClient: 200 OK { id, status: 'pending', qr_code_base64, pix_copy_paste, payment_url }
    PaguezyClient-->>PaymentService: Resposta normalizada
    PaymentService->>OrdersRepo: update(order.id, { paguezyPaymentId, status: 'AWAITING_PAYMENT', qrCode, copyPaste })
    PaymentService-->>APIPix: Pedido atualizado + dados Pix
    APIPix-->>CheckoutUI: 200 OK { ok: true, pix: { qrCodeBase64, copyPaste, ... } }
    CheckoutUI->>Comprador: Exibe QR Code e código Copia-e-Cola; inicia Polling (4s)

    Note over PaguezyAPI,WebhookAPI: Comprador realiza o pagamento no seu banco
    PaguezyAPI->>WebhookAPI: POST /api/webhooks/paguezy (Header X-PagueZy-Signature: HMAC-SHA256)
    WebhookAPI->>WebhookAPI: readRawBody(req) & JSON.parse
    WebhookAPI->>PaymentService: processPaguezyWebhook(headers, body, rawBody)
    PaymentService->>PaymentService: Valida HMAC-SHA256(rawBody, PAGUEZY_WEBHOOK_SECRET) com timingSafeEqual
    PaymentService->>OrdersRepo: recordWebhookEvent(eventId: `${transactionId}:${event}`)
    Note right of OrdersRepo: Idempotência Atômica no DB
    PaymentService->>PaymentService: Anti-Tampering: confere amount === order.totalCents
    PaymentService->>OrdersRepo: update(order.id, { status: 'CONFIRMED' })
    PaymentService-->>WebhookAPI: 200 OK { status: 'processed', newStatus: 'CONFIRMED' }
    WebhookAPI-->>PaguezyAPI: 200 OK

    CheckoutUI->>APIOrders: GET /api/orders?id=...&token=... (Polling)
    APIOrders-->>CheckoutUI: 200 OK { status: 'CONFIRMED' }
    CheckoutUI->>Comprador: Transiciona para tela de sucesso com pedido confirmado!
```

### 3.3 Status do Código Legado do Asaas
- O Asaas foi mantido como **fallback secundário isolado**.
- O cliente `server/asaasClient.js` só é acionado se a PagueZy **não** tiver credenciais e a variável `ASAAS_API_KEY` estiver configurada.
- O endpoint `api/webhooks/asaas.js` permanece funcional caso haja webhooks legados ainda direcionados para a aplicação.
- A criação de clientes no Asaas em `server/orderService.js` foi envolvida em bloco `try/catch` não-bloqueante, não impedindo a criação do pedido caso o Asaas esteja desligado.
- Os textos da interface de checkout (`js/ui/checkout.js`) foram todos desvinculados de menções ao Asaas, exibindo mensagens genéricas e profissionais ("Gerando cobrança Pix…").

---

## 4. Arquitetura de Frontend e Estado

### 4.1 Estrutura de Páginas e Componentes
- **Aplicação:** Single-Page Application (SPA) estruturada em `index.html` com renderização modular orientada a Web Standards (Custom Events, DOM nativo, `<dialog>` HTML5).
- **Catálogo de Produtos:** Definido no arquivo canônico `js/data/products.js`. Possui 9 produtos natalinos reais distribuídos em 4 categorias (`arvores`, `guirlandas`, `iluminacao`, `decoracao`), com 27 fotografias profissionais em alta resolução e galerias de 3 imagens por produto.
- **Visualização de Detalhes (PDP):** Implementada em `js/ui/pdpModal.js` utilizando a tag nativa `<dialog>`, com suporte a teclado (ESC, setas para navegar na galeria), miniaturas dinâmicas e ficha técnica.

### 4.2 Carrinho de Compras e Idempotência
- **Gerenciador de Estado:** `js/state/store.js` implementa padrão unidirecional (`getState`, `dispatch`, `subscribe`) com `js/state/reducer.js`.
- **Proteção contra Duplo Clique / Repetições:** O Store rastreia os últimos 200 `requestId` processados. Se um clique duplo ou evento repetido disparar a mesma ação com o mesmo ID, o Store descarta a ação e retorna `false`.
- **Persistência Segura (`safeStorage` e `cartRepository`):**
  - O `localStorage` é tratado como **entrada não-confiável**.
  - Valida schema version (`version === 1`), tamanho máximo bruto do JSON (20.000 caracteres), regex de ID (`^[a-z0-9-]{1,64}$`), existência do produto no catálogo ativo e quantidades inteiras permitidas (1 a 10).
  - Itens corrompidos ou inexistentes são descartados silenciosamente sem quebrar a execução do site.

### 4.3 Chatbot Determinístico (Decision Tree)
- **Implementação:** `js/domain/chatbotService.js` e `js/data/chatbotTree.js`.
- **Arquitetura 100% Determinística:** Zero NLP, Zero IA generativa no cliente, Zero input de texto livre.
- **Funcionamento:** Máquina de estados finitos que opera exclusivamente por botões clicáveis, organizados em nós de categorias (produtos, prazos, entregas, pagamentos, trocas, institucional) e respostas pré-formatadas, com botões para "Voltar ao Menu" ou "Falar no WhatsApp".

### 4.4 Comunicação Frontend-Backend e Proteção de Dados (LGPD)
- O checkout comunica-se via `fetch()` enviando dados para `/api/orders` e `/api/payments/pix`.
- **Mascaramento Rigoroso de PII (LGPD):** O backend higieniza o pedido através da função `sanitizeOrderOutput` (`server/orderService.js`):
  - **CPF:** Mascarado como `***.***.123-**`. O CPF completo nunca é retornado para o frontend nas consultas.
  - **E-mail:** Mascarado como `m***a@exemplo.com`.
  - **Telefone:** Mascarado como `(11) *****-7777`.
  - **Endereço:** Retorna apenas Cidade, UF e CEP com sufixo oculto (`01310-***`). Logradouro completo e número da residência são omitidos da resposta pública.

---

## 5. Variáveis de Ambiente (Inventário Completo)

Todas as variáveis `process.env.*` identificadas no código-fonte através de análise estática:

| Nome da Variável | Arquivo(s) Onde é Lida | Obrigatória em Produção? | Comportamento se Ausente |
| :--- | :--- | :---: | :--- |
| `DATABASE_URL` | `server/ordersRepository.js` | **SIM (CRÍTICA)** | **Em produção:** Dispara o Security Gate (`throw new Error`) e bloqueia preventivamente todo o fluxo financeiro. **Em dev:** Faz fallback para `.data/orders.json`. |
| `PAGUEZY_WEBHOOK_SECRET` | `server/paymentService.js` | **SIM (CRÍTICA)** | Rejeita requisições de webhook com HTTP 500 (`CONFIG_ERROR`). Impede recebimento de confirmações da PagueZy. |
| `PAGUEZY_API_KEY` | `server/paguezyClient.js` | **SIM (CRÍTICA)** | O cliente PagueZy é desativado (`hasCredentials() = false`), caindo para fallback ou erro ao tentar gerar Pix. |
| `PAGUEZY_API_SECRET` | `server/paguezyClient.js` | **SIM (CRÍTICA)** | O cliente PagueZy não autentica chamadas à API oficial, impedindo geração de cobranças Pix. |
| `PAGUEZY_API_URL` | `server/paguezyClient.js` | NÃO | Assume a URL base canônica oficial: `https://paguezy.com/api/v1`. |
| `PAGUEZY_POSTBACK_URL` | `server/paguezyClient.js` | NÃO | Assume string vazia `""` (webhooks são disparados para a URL cadastrada no painel da PagueZy). |
| `PAGUEZY_COMPANY_ID` | `server/paguezyClient.js` *(em .env.example/.env.local)* | NÃO | Opcional, metadado informativo. Não bloqueia operações se ausente. |
| `NODE_ENV` | `server/ordersRepository.js` | NÃO | Se for `'production'`, ativa as regras estritas do Security Gate. Se ausente, assume dev. |
| `VERCEL_ENV` | `server/ordersRepository.js` | NÃO | Injetada pela Vercel (`production`, `preview`, `development`). Se `'production'`, ativa o Security Gate. |
| `ASAAS_API_KEY` | `server/asaasClient.js` | NÃO | Desativa o fallback do gateway legado Asaas se ausente. |
| `ASAAS_ENV` | `server/asaasClient.js` | NÃO | Assume `'sandbox'` (`https://sandbox.asaas.com/api/v3`). Se `'production'`, usa `https://api.asaas.com/api/v3`. |
| `ASAAS_WEBHOOK_TOKEN` | `server/paymentService.js` | NÃO | Rejeita requisições ao endpoint legado `/api/webhooks/asaas` se ausente. |
| `PORT` | `dev-server.mjs` | NÃO | Assume a porta padrão local `5173`. |

---

## 6. Segurança, Testes e Prontidão para Produção

### 6.1 Resumo dos Controles de Segurança Ativos

1. **Autenticação Criptográfica de Webhooks (HMAC-SHA256):**
   - O webhook da PagueZy em `server/paymentService.js` calcula o HMAC-SHA256 do payload bruto contra `PAGUEZY_WEBHOOK_SECRET` e valida o cabeçalho `X-PagueZy-Signature` em tempo constante usando `crypto.timingSafeEqual` para neutralizar ataques de temporização (*timing attacks*).
2. **Anti-Tampering em Centavos (Prevenção contra Adulteração de Valores):**
   - O backend nunca confia nos valores declarados no frontend ou no webhook. Todos os itens são recalculados contra a base canônica `PRODUCTS`. No webhook, o valor recebido em centavos é confrontado rigorosamente com `order.totalCents`. Se houver divergência, o pedido transita para `PAYMENT_AMOUNT_MISMATCH` e a aprovação é rejeitada.
3. **Idempotência Atômica Multi-Instância:**
   - Em `server/ordersRepository.js`, os webhooks são registrados no PostgreSQL com `INSERT INTO webhook_events (...) ON CONFLICT (event_id) DO NOTHING`. Se `rowCount === 0`, o evento já foi processado em outra instância serverless e é ignorado sem duplicidade.
4. **Proteção contra IDOR (Insecure Direct Object References):**
   - Endpoints `/api/orders` e `/api/orders/[id]` exigem o `orderToken` (gerado com 24 bytes de entropia criptográfica = 48 chars hex). Consultas por ID puro sem o token de posse retornam `403 Forbidden`.
5. **Rate Limiting em Memória:**
   - `server/rateLimiter.js` aplica janela deslizante por IP em todas as rotas públicas (15 req/min para criação de pedidos/Pix e 60 req/min para polling de status).
6. **Bloqueio Preventivo PCI DSS (SAQ D):**
   - Endpoint `/api/payments/credit-card` retorna `403 Forbidden` (`PCI_DSS_CARD_SUSPENDED`), impedindo que números de cartão (PAN) ou CVV cheguem ao servidor antes da homologação de tokenização client-side.
7. **Mascaramento LGPD:**
   - A saída pública oculta completamente dados sensíveis do cliente (CPF, telefone, e-mail e endereço).

### 6.2 Cobertura da Suíte de Testes Automatizados

A execução de `npm test` valida **70 testes passando com 0 falhas**:

```
✔ API /api/orders: POST cria pedido e GET busca pedido (19.5ms)
✔ API /api/payments/pix: gera cobrança Pix vinculada ao pedido (7.2ms)
✔ API /api/payments/credit-card: bloqueio preventivo de cartão sob política PCI DSS (SAQ D) (0.8ms)
✔ API /api/webhooks/asaas: validação de token e payload (0.8ms)
✔ AsaasClient: URLs canônicas de Sandbox e Produção (2.0ms)
✔ AsaasClient: lança AsaasApiError quando ausente a chave em chamada protegida (1.9ms)
✔ Validação de CPF: dígitos verificadores, tamanho e sequências repetidas (0.6ms)
✔ OrderService: recálculo canônico previne manipulação de preço pelo cliente (21.6ms)
✔ OrderService: rejeição de produtos inexistentes e dados incompletos (1.0ms)
✔ PCI DSS: Algoritmo de Luhn e detecção de bandeira de cartão (0.8ms)
✔ PaymentService: geração de cobrança Pix (7.9ms)
✔ PCI DSS: captura direta de cartão é bloqueada preventivamente (SAQ D) (4.4ms)
✔ Webhook Asaas: validação de token e idempotência estrita (12.7ms)
✔ addItem adiciona, soma e respeita limites (3.9ms)
✔ addItem respeita número máximo de linhas (0.4ms)
✔ funções do carrinho são imutáveis (0.4ms)
✔ setQuantity remove com zero e limita valores altos (0.3ms)
✔ removeItem e countItems (0.3ms)
✔ computeTotals usa preço do catálogo, ignora inexistentes e indisponíveis (0.5ms)
✔ computeTotals sem frete válido (0.2ms)
✔ cartSignature é independente da ordem (1.7ms)
✔ money: preço efetivo, desconto e formatação (1.0ms)
✔ money: parcelamento demonstrativo (0.6ms)
✔ chatbot: nó raiz contém a mensagem oficial e as 6 categorias obrigatórias (3.1ms)
✔ chatbot: cada um dos 6 submenus possui exatamente 4 perguntas vinculadas a respostas válidas (0.5ms)
✔ chatbot: conformidade estrita das respostas com as regras da Nataliê (1.4ms)
✔ chatbot: máquina de estados e fluxo de navegação determinística (0.8ms)
✔ contagem: antes do Natal no mesmo ano (4.1ms)
✔ contagem: no dia de Natal e virada de ano (0.5ms)
✔ CEP: máscara, sanitização e validação (0.5ms)
✔ frete simulado é identificado e determinístico (0.6ms)
✔ filtros por categoria e busca sem acentos (2.6ms)
✔ todas as categorias de produtos existem (0.3ms)
✔ validação de quantidade e busca (0.5ms)
✔ store ignora ações duplicadas pelo requestId (idempotência) (1.0ms)
✔ reducer de frete seleciona e limpa opções (0.7ms)
✔ catálogo oficial atualizado: refscatalogo com árvores, guirlandas, iluminação e enfeites (2.1ms)
✔ catálogo contém apenas as 4 categorias reais com produtos cadastrados (1.4ms)
✔ campos opcionais de produtos possuem apenas dados reais (0.5ms)
✔ shippingService: regra comercial de frete grátis (R$ 0,00) após consulta (0.8ms)
✔ shippingService: validação e tratamento de erros de CEP (0.4ms)
✔ hotfix: produtos possuem overview completo e ficha técnica baseada em dados confirmados (0.4ms)
✔ auditoria de integridade visual: imagens secundárias representam exclusivamente o mesmo produto (3.6ms)
✔ auditoria de integridade comercial: distinção entre estoque, confirmação de preço e compra (0.6ms)
✔ hotfix: normalização e busca inteligente em múltiplos campos (4.5ms)
✔ PaguezyClient: Headers obrigatórios, Base URL e postbackUrl configuráveis (3.4ms)
✔ PaguezyClient: validação de amount positivo e envio de external_reference e postbackUrl (2.2ms)
✔ PaguezyClient: lança PaguezyApiError quando chamado sem credenciais (1.0ms)
✔ normalizePixResponse: normaliza paymentUrl, separa QR Code e rejeita resposta sem ID com 502 (0.8ms)
✔ PaymentService: geração de cobrança Pix e gravação de paguezyPaymentId (26.1ms)
✔ Webhook PagueZy: autenticação estrita por HMAC-SHA256 (header X-PagueZy-Signature) (2.6ms)
✔ Webhook PagueZy: Anti-Tampering (conferência do valor pago em centavos contra o pedido) (8.4ms)
✔ Webhook PagueZy: Idempotência atômica por transaction_id + event (11.5ms)
✔ Webhook PagueZy: Máquina de estados impede confirmação de pedidos cancelados (7.5ms)
✔ Endpoint API /api/webhooks/paguezy: validação de método HTTP, rawBody e assinatura HMAC (8.8ms)
✔ carrega carrinho válido (5.6ms)
✔ JSON corrompido é descartado com segurança (0.4ms)
✔ estrutura ou versão inválida (0.3ms)
✔ sanitiza itens inválidos, duplicados e quantidades excessivas (0.4ms)
✔ payload gigante é rejeitado (0.3ms)
✔ save grava apenas id e quantidade (0.5ms)
✔ storage indisponível ou com erro não quebra a aplicação (0.6ms)
✔ tema aceita apenas valores conhecidos (0.3ms)
✔ Security Gate: bloqueia inicialização em produção se DATABASE_URL ausente (1.9ms)
✔ Segurança de Endpoints: IDOR — Rejeição de consultas sem token ou com token inválido (11.7ms)
✔ LGPD & Privacidade: Mascaramento estrito de PII em respostas públicas (0.3ms)
✔ Auditoria PCI DSS: Bloqueio de captura direta de cartão no backend (SAQ D) (0.3ms)
✔ Webhook: Proteção contra adulteração de valores (Amount Tampering) (8.1ms)
✔ Webhook: Máquina de estados impede confirmação de pedido cancelado (8.3ms)
✔ Rate Limiter: Proteção contra excesso de requisições por IP (0.3ms)

ℹ tests 70 | pass 70 | fail 0 | cancelled 0 | skipped 0 | todo 0
```

---

### 6.3 Checklist de Bloqueios para Subir em Produção Hoje

```markdown
- [ ] 1. PROVISIONAMENTO DO POSTGRESQL (CRÍTICO - BLOQUEANTE)
      - Provisionar uma instância PostgreSQL (Vercel Postgres / Neon / Supabase).
      - Configurar a variável de ambiente DATABASE_URL no painel da Vercel (Production).
      - Motivo: Sem ela, o Security Gate derrubará qualquer requisição com HTTP 500 no checkout.

- [ ] 2. CONFIGURAÇÃO DAS VARIÁVEIS DA PAGUEZY NA VERCEL (CRÍTICO - BLOQUEANTE)
      - PAGUEZY_API_KEY (chave pública de produção pk_live_...)
      - PAGUEZY_API_SECRET (chave secreta de produção sk_live_...)
      - PAGUEZY_WEBHOOK_SECRET (segredo de assinatura HMAC-SHA256 gerado no painel da PagueZy)
      - Motivo: Sem o segredo, os webhooks de confirmação de pagamento retornarão HTTP 500.

- [ ] 3. CADASTRO DO WEBHOOK NO PAINEL DA PAGUEZY (OPERACIONAL)
      - Cadastrar a URL de destino: https://<seu-dominio>.vercel.app/api/webhooks/paguezy
      - Selecionar o evento oficial de pagamento: payment.paid / payment.updated.

- [ ] 4. VERIFICAÇÃO DE MIGRATIONS NO PRIMEIRO ACESSO (TRANSPARENTE)
      - Nenhuma ação manual de script SQL é necessária. O backend criará as tabelas e índices
        automaticamente na primeira chamada via ensurePostgresSchema().
```
