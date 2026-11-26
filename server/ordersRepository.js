/**
 * server/ordersRepository.js — Repositório persistente de Pedidos, Cobranças e Webhooks.
 *
 * Suporta:
 * 1. PERSISTÊNCIA OFICIAL EM PRODUÇÃO: PostgreSQL relacional via `DATABASE_URL` com `pg.Pool`,
 *    transações ACID atômicas, migrações automáticas de schema, índices e idempotência multi-instância.
 * 2. MODO DESENVOLVIMENTO LOCAL: Fallback exclusivo para `.data/orders.json` quando fora de produção.
 * 3. SECURITY GATE DE PRODUÇÃO: Se executado em produção (Vercel ou NODE_ENV=production) sem
 *    `DATABASE_URL`, o fluxo financeiro é bloqueado preventivamente com erro explícito.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT_DIR = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DATA_DIR = join(ROOT_DIR, '.data');
const DATA_FILE = join(DATA_DIR, 'orders.json');

/**
 * Escrita segura com retentativa para evitar concorrência local.
 * @param {string} file
 * @param {string} content
 * @param {number} [retries]
 */
async function safeWrite(file, content, retries = 5) {
  for (let i = 0; i < retries; i++) {
    try {
      await writeFile(file, content, 'utf-8');
      return;
    } catch (err) {
      if ((err.code === 'EBUSY' || err.code === 'EPERM') && i < retries - 1) {
        await new Promise((r) => setTimeout(r, 40 * (i + 1)));
        continue;
      }
      throw err;
    }
  }
}

/**
 * @typedef {Object} Order
 * @property {string} id
 * @property {string} orderToken Token de capacidade obrigatório para acesso aos detalhes do pedido
 * @property {string} [asaasCustomerId]
 * @property {string} [asaasPaymentId]
 * @property {string} [paguezyPaymentId]
 * @property {'PENDING'|'AWAITING_PAYMENT'|'CONFIRMED'|'RECEIVED'|'FAILED'|'CANCELLED'|'PAYMENT_AMOUNT_MISMATCH'} status
 * @property {'PIX'|'CREDIT_CARD'|null} paymentMethod
 * @property {number} subtotalCents
 * @property {number} shippingCents
 * @property {number} totalCents
 * @property {Array<any>} items
 * @property {{ name: string, email: string, cpfCnpj: string, phone: string }} customer
 * @property {{ postalCode: string, street: string, number: string, complement?: string, neighborhood: string, city: string, state: string }} shippingAddress
 * @property {any} [cardDetails]
 * @property {string} [pixQrCodeBase64]
 * @property {string} [pixCopyPaste]
 * @property {string} [pixExpiration]
 * @property {Array<{ event: string, timestamp: number, payload: any }>} events
 * @property {number} createdAt
 * @property {number} updatedAt
 */

export class OrdersRepository {
  constructor(options = {}) {
    this.databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? '';
    this.isProduction =
      options.isProduction ??
      (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production');

    /** @type {pg.Pool|null} */
    this.pool = null;
    this.schemaInitialized = false;

    // Fallback de desenvolvimento local
    /** @type {Map<string, Order>} */
    this.localOrdersById = new Map();
    /** @type {Map<string, string>} paymentId -> orderId */
    this.localPaymentIdToOrderId = new Map();
    /** @type {Set<string>} */
    this.localProcessedWebhooks = new Set();
    this.localLoaded = false;
    this.localSavePromise = Promise.resolve();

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
  }

  /**
   * Valida se a persistência está apta a operar.
   * Em produção, a ausência de DATABASE_URL BLOQUEIA a operação.
   */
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

  /**
   * Executa migrações automáticas e criação de índices no PostgreSQL.
   */
  async ensurePostgresSchema() {
    if (this.schemaInitialized || !this.pool) return;

    const ddl = `
      CREATE TABLE IF NOT EXISTS orders (
        id VARCHAR(64) PRIMARY KEY,
        order_token VARCHAR(64) NOT NULL UNIQUE,
        asaas_customer_id VARCHAR(64),
        asaas_payment_id VARCHAR(64),
        paguezy_payment_id VARCHAR(128),
        status VARCHAR(32) NOT NULL,
        payment_method VARCHAR(32),
        subtotal_cents INTEGER NOT NULL,
        shipping_cents INTEGER NOT NULL,
        total_cents INTEGER NOT NULL,
        items JSONB NOT NULL,
        customer JSONB NOT NULL,
        shipping_address JSONB NOT NULL,
        card_details JSONB,
        pix_qr_code_base64 TEXT,
        pix_copy_paste TEXT,
        pix_expiration TEXT,
        events JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL
      );

      ALTER TABLE orders ADD COLUMN IF NOT EXISTS paguezy_payment_id VARCHAR(128);
      ALTER TABLE orders ALTER COLUMN asaas_customer_id DROP NOT NULL;

      CREATE INDEX IF NOT EXISTS idx_orders_asaas_payment_id ON orders(asaas_payment_id);
      CREATE INDEX IF NOT EXISTS idx_orders_paguezy_payment_id ON orders(paguezy_payment_id);
      CREATE INDEX IF NOT EXISTS idx_orders_token ON orders(order_token);
      CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

      CREATE TABLE IF NOT EXISTS webhook_events (
        event_id VARCHAR(128) PRIMARY KEY,
        event_type VARCHAR(64) NOT NULL,
        order_id VARCHAR(64),
        payload JSONB NOT NULL,
        processed_at BIGINT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_webhook_events_order_id ON webhook_events(order_id);
    `;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(ddl);
      await client.query('COMMIT');
      this.schemaInitialized = true;
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[OrdersRepository] Falha ao executar migrações do PostgreSQL:', err.message);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Carrega os dados locais (fallback de desenvolvimento).
   */
  async ensureLocalLoaded(retries = 3) {
    if (this.localLoaded) return;
    for (let i = 0; i < retries; i++) {
      try {
        if (existsSync(DATA_FILE)) {
          const text = await readFile(DATA_FILE, 'utf-8');
          if (!text.trim()) {
            this.localLoaded = true;
            return;
          }
          const data = JSON.parse(text);
          if (Array.isArray(data.orders)) {
            for (const order of data.orders) {
              this.localOrdersById.set(order.id, order);
              if (order.asaasPaymentId) {
                this.localPaymentIdToOrderId.set(order.asaasPaymentId, order.id);
              }
              if (order.paguezyPaymentId) {
                this.localPaymentIdToOrderId.set(order.paguezyPaymentId, order.id);
              }
            }
          }
          if (Array.isArray(data.processedWebhookEvents)) {
            for (const eventId of data.processedWebhookEvents) {
              this.localProcessedWebhooks.add(eventId);
            }
          }
        }
        this.localLoaded = true;
        return;
      } catch (err) {
        if (i < retries - 1) {
          await new Promise((r) => setTimeout(r, 40 * (i + 1)));
          continue;
        }
        this.localLoaded = true;
      }
    }
  }

  async _saveLocal() {
    this.localSavePromise = this.localSavePromise.then(async () => {
      try {
        if (!existsSync(DATA_DIR)) {
          await mkdir(DATA_DIR, { recursive: true });
        }
        const payload = {
          version: 1,
          updatedAt: Date.now(),
          orders: Array.from(this.localOrdersById.values()),
          processedWebhookEvents: Array.from(this.localProcessedWebhooks),
        };
        await safeWrite(DATA_FILE, JSON.stringify(payload, null, 2));
      } catch (err) {
        console.error('[OrdersRepository] Falha ao persistir em .data/orders.json:', err.message);
      }
    });
    return this.localSavePromise;
  }

  /**
   * Converte uma linha do PostgreSQL para o formato Order em JavaScript.
   * @private
   */
  _rowToOrder(row) {
    if (!row) return null;
    return {
      id: row.id,
      orderToken: row.order_token,
      asaasCustomerId: row.asaas_customer_id || undefined,
      asaasPaymentId: row.asaas_payment_id || undefined,
      paguezyPaymentId: row.paguezy_payment_id || undefined,
      status: row.status,
      paymentMethod: row.payment_method || null,
      subtotalCents: Number(row.subtotal_cents),
      shippingCents: Number(row.shipping_cents),
      totalCents: Number(row.total_cents),
      items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
      customer: typeof row.customer === 'string' ? JSON.parse(row.customer) : row.customer,
      shippingAddress:
        typeof row.shipping_address === 'string'
          ? JSON.parse(row.shipping_address)
          : row.shipping_address,
      cardDetails: row.card_details
        ? typeof row.card_details === 'string'
          ? JSON.parse(row.card_details)
          : row.card_details
        : undefined,
      pixQrCodeBase64: row.pix_qr_code_base64 || undefined,
      pixCopyPaste: row.pix_copy_paste || undefined,
      pixExpiration: row.pix_expiration || undefined,
      events: typeof row.events === 'string' ? JSON.parse(row.events) : row.events || [],
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  /**
   * Cria e persiste um novo pedido com garantia de persistência e token de segurança.
   * @param {Omit<Order, 'createdAt'|'updatedAt'|'events'>} orderData
   * @returns {Promise<Order>}
   */
  async create(orderData) {
    await this.ensureReady();
    const now = Date.now();
    const order = {
      ...orderData,
      orderToken: orderData.orderToken,
      status: orderData.status || 'PENDING',
      paymentMethod: orderData.paymentMethod || null,
      events: [{ event: 'ORDER_CREATED', timestamp: now, payload: { status: orderData.status } }],
      createdAt: now,
      updatedAt: now,
    };

    if (this.pool) {
      const sql = `
        INSERT INTO orders (
          id, order_token, asaas_customer_id, asaas_payment_id, paguezy_payment_id, status, payment_method,
          subtotal_cents, shipping_cents, total_cents, items, customer, shipping_address,
          card_details, pix_qr_code_base64, pix_copy_paste, pix_expiration, events,
          created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
        ) RETURNING *;
      `;
      const values = [
        order.id,
        order.orderToken,
        order.asaasCustomerId || null,
        order.asaasPaymentId || null,
        order.paguezyPaymentId || null,
        order.status,
        order.paymentMethod,
        order.subtotalCents,
        order.shippingCents,
        order.totalCents,
        JSON.stringify(order.items),
        JSON.stringify(order.customer),
        JSON.stringify(order.shippingAddress),
        order.cardDetails ? JSON.stringify(order.cardDetails) : null,
        order.pixQrCodeBase64 || null,
        order.pixCopyPaste || null,
        order.pixExpiration || null,
        JSON.stringify(order.events),
        order.createdAt,
        order.updatedAt,
      ];

      const res = await this.pool.query(sql, values);
      return this._rowToOrder(res.rows[0]);
    }

    // Modo local
    this.localOrdersById.set(order.id, order);
    if (order.asaasPaymentId) {
      this.localPaymentIdToOrderId.set(order.asaasPaymentId, order.id);
    }
    if (order.paguezyPaymentId) {
      this.localPaymentIdToOrderId.set(order.paguezyPaymentId, order.id);
    }
    await this._saveLocal();
    return order;
  }

  /**
   * Localiza um pedido pelo identificador único.
   * @param {string} id
   * @returns {Promise<Order|null>}
   */
  async findById(id) {
    await this.ensureReady();
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM orders WHERE id = $1 LIMIT 1;', [id]);
      return res.rows[0] ? this._rowToOrder(res.rows[0]) : null;
    }
    return this.localOrdersById.get(id) || null;
  }

  /**
   * Localiza um pedido pelo ID de cobrança do Gateway (PagueZy ou Asaas).
   * @param {string} paymentId
   * @returns {Promise<Order|null>}
   */
  async findByPaymentId(paymentId) {
    await this.ensureReady();
    if (this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM orders WHERE paguezy_payment_id = $1 OR asaas_payment_id = $1 LIMIT 1;',
        [paymentId]
      );
      return res.rows[0] ? this._rowToOrder(res.rows[0]) : null;
    }
    const orderId = this.localPaymentIdToOrderId.get(paymentId);
    if (!orderId) return null;
    return this.localOrdersById.get(orderId) || null;
  }

  /**
   * Atualiza os dados de pagamento de um pedido de forma atômica e transacional.
   * @param {string} id
   * @param {Partial<Order>} updates
   * @returns {Promise<Order|null>}
   */
  async update(id, updates) {
    await this.ensureReady();

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const selectRes = await client.query(
          'SELECT * FROM orders WHERE id = $1 FOR UPDATE LIMIT 1;',
          [id]
        );
        if (selectRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return null;
        }

        const existing = this._rowToOrder(selectRes.rows[0]);
        const updated = {
          ...existing,
          ...updates,
          updatedAt: Date.now(),
        };

        const updateSql = `
          UPDATE orders SET
            asaas_payment_id = COALESCE($2, asaas_payment_id),
            paguezy_payment_id = COALESCE($3, paguezy_payment_id),
            status = COALESCE($4, status),
            payment_method = COALESCE($5, payment_method),
            card_details = COALESCE($6, card_details),
            pix_qr_code_base64 = COALESCE($7, pix_qr_code_base64),
            pix_copy_paste = COALESCE($8, pix_copy_paste),
            pix_expiration = COALESCE($9, pix_expiration),
            updated_at = $10
          WHERE id = $1 RETURNING *;
        `;
        const values = [
          id,
          updates.asaasPaymentId || null,
          updates.paguezyPaymentId || null,
          updates.status || null,
          updates.paymentMethod || null,
          updates.cardDetails ? JSON.stringify(updates.cardDetails) : null,
          updates.pixQrCodeBase64 || null,
          updates.pixCopyPaste || null,
          updates.pixExpiration || null,
          updated.updatedAt,
        ];

        const updateRes = await client.query(updateSql, values);
        await client.query('COMMIT');
        return this._rowToOrder(updateRes.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('[OrdersRepository] Erro na transação de atualização:', err.message);
        throw err;
      } finally {
        client.release();
      }
    }

    // Modo local
    const order = this.localOrdersById.get(id);
    if (!order) return null;
    Object.assign(order, updates, { updatedAt: Date.now() });
    if (updates.asaasPaymentId) {
      this.localPaymentIdToOrderId.set(updates.asaasPaymentId, order.id);
    }
    if (updates.paguezyPaymentId) {
      this.localPaymentIdToOrderId.set(updates.paguezyPaymentId, order.id);
    }
    await this._saveLocal();
    return order;
  }

  /**
   * Registra um evento de webhook com verificação atômica de idempotência.
   * No PostgreSQL, utiliza `INSERT ... ON CONFLICT (event_id) DO NOTHING`.
   * Se rowCount === 0, o evento já foi processado em outra instância serverless!
   *
   * @param {string} eventId
   * @param {string} eventType
   * @param {any} payload
   * @param {string} [orderId]
   * @returns {Promise<{ duplicate: boolean, order?: Order|null }>}
   */
  async recordWebhookEvent(eventId, eventType, payload, orderId) {
    await this.ensureReady();

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');

        // Idempotência atômica no banco de dados
        const insertEventSql = `
          INSERT INTO webhook_events (event_id, event_type, order_id, payload, processed_at)
          VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (event_id) DO NOTHING;
        `;
        const res = await client.query(insertEventSql, [
          eventId,
          eventType,
          orderId || null,
          JSON.stringify(payload),
          Date.now(),
        ]);

        if (res.rowCount === 0) {
          // Evento já foi processado anteriormente!
          await client.query('COMMIT');
          return { duplicate: true };
        }

        let order = null;
        if (orderId) {
          const selectOrder = await client.query(
            'SELECT * FROM orders WHERE id = $1 FOR UPDATE LIMIT 1;',
            [orderId]
          );
          if (selectOrder.rowCount > 0) {
            order = this._rowToOrder(selectOrder.rows[0]);
            const events = order.events || [];
            events.push({
              event: eventType,
              timestamp: Date.now(),
              payload: { eventId, status: payload?.payment?.status },
            });

            await client.query(
              'UPDATE orders SET events = $2, updated_at = $3 WHERE id = $1;',
              [orderId, JSON.stringify(events), Date.now()]
            );
          }
        }

        await client.query('COMMIT');
        return { duplicate: false, order };
      } catch (err) {
        await client.query('ROLLBACK');
        console.error('[OrdersRepository] Erro ao registrar webhook transacional:', err.message);
        throw err;
      } finally {
        client.release();
      }
    }

    // Modo local
    if (this.localProcessedWebhooks.has(eventId)) {
      return { duplicate: true };
    }
    this.localProcessedWebhooks.add(eventId);

    let order = null;
    if (orderId) {
      order = this.localOrdersById.get(orderId) || null;
      if (order) {
        order.events = order.events || [];
        order.events.push({
          event: eventType,
          timestamp: Date.now(),
          payload: { eventId, status: payload?.payment?.status },
        });
        order.updatedAt = Date.now();
      }
    }

    await this._saveLocal();
    return { duplicate: false, order };
  }

  /**
   * Fecha as conexões do pool de banco de dados (útil para testes).
   */
  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.schemaInitialized = false;
    }
  }
}

export const ordersRepository = new OrdersRepository();
