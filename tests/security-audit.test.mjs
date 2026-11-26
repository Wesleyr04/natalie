/**
 * tests/security-audit.test.mjs — Bateria de testes de segurança, conformidade e governança.
 *
 * Cobre:
 * 1. Security Gate de Produção: bloqueio sem DATABASE_URL em ambiente de produção.
 * 2. Proteção contra IDOR: obrigatoriedade e validação de token em consultas a pedidos.
 * 3. Conformidade LGPD: mascaramento e higienização de PII na saída da API.
 * 4. Auditoria PCI DSS: bloqueio preventivo de captura de cartão sem tokenização client-side.
 * 5. Auditoria de Webhook: validação de token, conferência de valores (anti-tampering),
 *    máquina de estados finita e proteção contra confirmação de pedidos cancelados.
 * 6. Rate Limiting: proteção contra DoS e abuso de requisições.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { OrdersRepository, ordersRepository } from '../server/ordersRepository.js';
import { createOrder, sanitizeOrderOutput } from '../server/orderService.js';
import { processCreditCardPayment, processAsaasWebhook } from '../server/paymentService.js';
import { rateLimiter } from '../server/rateLimiter.js';
import ordersHandler from '../api/orders.js';
import cardHandler from '../api/payments/credit-card.js';
import { PRODUCTS } from '../js/data/products.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

test('Security Gate: bloqueia inicialização em produção se DATABASE_URL ausente', async () => {
  const prodRepoWithoutDb = new OrdersRepository({
    isProduction: true,
    databaseUrl: '',
  });

  await assert.rejects(
    async () => {
      await prodRepoWithoutDb.ensureReady();
    },
    (err) => {
      assert.match(err.message, /DATABASE_URL não configurada em ambiente de produção/);
      return true;
    }
  );
});

test('Segurança de Endpoints: IDOR — Rejeição de consultas sem token ou com token inválido', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const order = await createOrder({
    items: [{ productId: targetProduct.id, quantity: 1 }],
    customer: { name: 'Audit User', email: 'audit@exemplo.com', cpfCnpj: '52998224725', phone: '11988887777' },
    shippingAddress: { postalCode: '01310100', street: 'Rua Audit', number: '10', city: 'São Paulo', state: 'SP' },
  });

  // 1. Consulta sem token: deve ser rejeitada com 403 Forbidden
  const reqNoToken = {
    method: 'GET',
    url: `/api/orders?id=${order.id}`,
    query: { id: order.id },
    headers: {},
  };
  const resNoToken = createMockRes();
  await ordersHandler(reqNoToken, resNoToken);

  assert.equal(resNoToken.statusCode, 403);
  assert.equal(resNoToken.body.ok, false);
  assert.match(resNoToken.body.error, /token de segurança/);

  // 2. Consulta com token falso: deve ser rejeitada com 403 Forbidden
  const reqBadToken = {
    method: 'GET',
    url: `/api/orders?id=${order.id}&token=token_falsificado_hack`,
    query: { id: order.id, token: 'token_falsificado_hack' },
    headers: {},
  };
  const resBadToken = createMockRes();
  await ordersHandler(reqBadToken, resBadToken);

  assert.equal(resBadToken.statusCode, 403);
  assert.equal(resBadToken.body.ok, false);
  assert.match(resBadToken.body.error, /token de validação inválido/);

  // 3. Consulta com token legítimo: deve retornar 200 OK
  const reqValidToken = {
    method: 'GET',
    url: `/api/orders?id=${order.id}&token=${order.orderToken}`,
    query: { id: order.id, token: order.orderToken },
    headers: {},
  };
  const resValidToken = createMockRes();
  await ordersHandler(reqValidToken, resValidToken);

  assert.equal(resValidToken.statusCode, 200);
  assert.equal(resValidToken.body.ok, true);
  assert.equal(resValidToken.body.order.id, order.id);
});

test('LGPD & Privacidade: Mascaramento estrito de PII em respostas públicas', () => {
  const rawOrder = {
    id: 'NTL-20261118-TESTE',
    orderToken: 'secret_token_123',
    status: 'CONFIRMED',
    paymentMethod: 'PIX',
    subtotalCents: 10000,
    shippingCents: 0,
    totalCents: 10000,
    items: [],
    customer: {
      name: 'Carlos Drummond de Andrade',
      email: 'carlos.drummond@itapira.mg.gov.br',
      cpfCnpj: '52998224725',
      phone: '31987654321',
    },
    shippingAddress: {
      postalCode: '35900000',
      street: 'Rua do Poeta',
      number: '42',
      neighborhood: 'Centro',
      city: 'Itabira',
      state: 'MG',
    },
    createdAt: 1700000000,
    updatedAt: 1700000000,
  };

  const sanitized = sanitizeOrderOutput(rawOrder);

  // CPF completo NUNCA deve ser retornado
  assert.equal(sanitized.customer.cpfCnpj, '***.***.247-**');
  // E-mail mascarado
  assert.match(sanitized.customer.email, /^c\*+d@/);
  // Telefone mascarado
  assert.equal(sanitized.customer.phone, '(31) *****-4321');
  // CEP mascarado
  assert.equal(sanitized.shippingAddress.postalCode, '35900-***');
  // Rua e número não expostos na saída pública
  assert.equal(sanitized.shippingAddress.street, undefined);
  assert.equal(sanitized.shippingAddress.number, undefined);
});

test('Auditoria PCI DSS: Bloqueio de captura direta de cartão no backend (SAQ D)', async () => {
  // Chamada de serviço rejeitada com código específico
  await assert.rejects(
    async () => await processCreditCardPayment('NTL-1', {}),
    (err) => {
      assert.equal(err.code, 'PCI_DSS_CARD_SUSPENDED');
      assert.equal(err.status, 403);
      return true;
    }
  );

  // Endpoint rejeitado com HTTP 403
  const res = createMockRes();
  await cardHandler({ method: 'POST' }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'PCI_DSS_CARD_SUSPENDED');
});

test('Webhook: Proteção contra adulteração de valores (Amount Tampering)', async () => {
  const originalToken = process.env.ASAAS_WEBHOOK_TOKEN;
  process.env.ASAAS_WEBHOOK_TOKEN = 'token-seguro-webhook-2026';

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'User Tamper', email: 'tamper@exemplo.com', cpfCnpj: '52998224725', phone: '11988887777' },
      shippingAddress: { postalCode: '01310100', street: 'Rua X', number: '1', city: 'SP', state: 'SP' },
    });

    // Simula webhook do Asaas reportando valor inferior (ex: R$ 1,00 em vez do total real)
    const tamperedPayload = {
      id: `evt_tamper_${Date.now()}`,
      event: 'PAYMENT_RECEIVED',
      payment: {
        id: `pay_tamper_${Date.now()}`,
        status: 'RECEIVED',
        value: 1.0, // R$ 1,00 divergente
        externalReference: order.id,
      },
    };

    const result = await processAsaasWebhook('token-seguro-webhook-2026', tamperedPayload);
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason, 'amount_mismatch');

    // Pedido NÃO DEVE ser confirmado!
    const reloaded = await ordersRepository.findById(order.id);
    assert.equal(reloaded.status, 'PAYMENT_AMOUNT_MISMATCH');
  } finally {
    process.env.ASAAS_WEBHOOK_TOKEN = originalToken;
  }
});

test('Webhook: Máquina de estados impede confirmação de pedido cancelado', async () => {
  const originalToken = process.env.ASAAS_WEBHOOK_TOKEN;
  process.env.ASAAS_WEBHOOK_TOKEN = 'token-seguro-webhook-2026';

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'User Cancelled', email: 'canc@exemplo.com', cpfCnpj: '52998224725', phone: '11988887777' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Y', number: '2', city: 'SP', state: 'SP' },
    });

    // Cancela o pedido
    await ordersRepository.update(order.id, { status: 'CANCELLED' });

    // Webhook atrasado tenta confirmar pedido que já foi cancelado
    const lateWebhook = {
      id: `evt_late_${Date.now()}`,
      event: 'PAYMENT_CONFIRMED',
      payment: {
        id: `pay_late_${Date.now()}`,
        status: 'CONFIRMED',
        value: order.totalCents / 100,
        externalReference: order.id,
      },
    };

    const result = await processAsaasWebhook('token-seguro-webhook-2026', lateWebhook);
    assert.equal(result.status, 'ignored');
    assert.equal(result.reason, 'order_in_terminal_state');

    const checkOrder = await ordersRepository.findById(order.id);
    assert.equal(checkOrder.status, 'CANCELLED');
  } finally {
    process.env.ASAAS_WEBHOOK_TOKEN = originalToken;
  }
});

test('Rate Limiter: Proteção contra excesso de requisições por IP', () => {
  rateLimiter.reset();
  const testKey = 'test_ip_127_0_0_1';

  // Permite até 3 requisições
  assert.equal(rateLimiter.check(testKey, 3, 1000).allowed, true);
  assert.equal(rateLimiter.check(testKey, 3, 1000).allowed, true);
  assert.equal(rateLimiter.check(testKey, 3, 1000).allowed, true);

  // Quarta requisição dentro da mesma janela é bloqueada
  const blocked = rateLimiter.check(testKey, 3, 1000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.resetMs > 0);
});
