/**
 * tests/api.test.mjs — Testes unitários e de integração para os handlers de rotas Serverless /api/*.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import ordersHandler from '../api/orders.js';
import orderByIdHandler from '../api/orders/[id].js';
import pixHandler from '../api/payments/pix.js';
import cardHandler from '../api/payments/credit-card.js';
import webhookHandler from '../api/webhooks/asaas.js';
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

test('API /api/orders: POST cria pedido e GET busca pedido', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const reqPost = {
    method: 'POST',
    body: {
      items: [{ productId: targetProduct.id, quantity: 2 }],
      customer: {
        name: 'Cliente API Test',
        email: 'api.test@exemplo.com',
        cpfCnpj: '52998224725',
        phone: '11988887777',
      },
      shippingAddress: {
        postalCode: '01310100',
        street: 'Av Paulista',
        number: '500',
        neighborhood: 'Bela Vista',
        city: 'São Paulo',
        state: 'SP',
      },
    },
  };

  const resPost = createMockRes();
  await ordersHandler(reqPost, resPost);

  assert.equal(resPost.statusCode, 201);
  assert.equal(resPost.body.ok, true);
  assert.ok(resPost.body.order.id);
  const orderId = resPost.body.order.id;
  const orderToken = resPost.body.orderToken;

  // GET por query param (?id=...) com validação de token (anti-IDOR)
  const reqGet = {
    method: 'GET',
    url: `/api/orders?id=${orderId}&token=${orderToken}`,
    query: { id: orderId, token: orderToken },
    headers: {},
  };
  const resGet = createMockRes();
  await ordersHandler(reqGet, resGet);

  assert.equal(resGet.statusCode, 200);
  assert.equal(resGet.body.ok, true);
  assert.equal(resGet.body.order.id, orderId);

  // GET dinâmico via /api/orders/[id] com validação de token
  const reqDynamic = {
    method: 'GET',
    url: `/api/orders/${orderId}?token=${orderToken}`,
    query: { id: orderId, token: orderToken },
    headers: {},
  };
  const resDynamic = createMockRes();
  await orderByIdHandler(reqDynamic, resDynamic);

  assert.equal(resDynamic.statusCode, 200);
  assert.equal(resDynamic.body.ok, true);
  assert.equal(resDynamic.body.order.id, orderId);
});

test('API /api/payments/pix: gera cobrança Pix vinculada ao pedido', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const reqOrder = {
    method: 'POST',
    body: {
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Pix API', email: 'pix.api@exemplo.com', cpfCnpj: '52998224725', phone: '11988887777' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Pix', number: '10', city: 'São Paulo', state: 'SP' },
    },
  };
  const resOrder = createMockRes();
  await ordersHandler(reqOrder, resOrder);
  const orderId = resOrder.body.order.id;

  const reqPix = {
    method: 'POST',
    body: { orderId },
  };
  const resPix = createMockRes();
  await pixHandler(reqPix, resPix);

  assert.equal(resPix.statusCode, 200);
  assert.equal(resPix.body.ok, true);
  assert.ok(resPix.body.pix.qrCodeBase64);
  assert.ok(resPix.body.pix.copyPaste);
});

test('API /api/payments/credit-card: bloqueio preventivo de cartão sob política PCI DSS (SAQ D)', async () => {
  const reqCard = {
    method: 'POST',
    body: {
      orderId: 'NTL-123456',
      creditCard: {
        holderName: 'CLIENTE TESTE',
        number: '4111 1111 1111 1111',
        expiryMonth: '11',
        expiryYear: '2029',
        ccv: '123',
      },
    },
  };
  const resCard = createMockRes();
  await cardHandler(reqCard, resCard);

  assert.equal(resCard.statusCode, 403);
  assert.equal(resCard.body.ok, false);
  assert.equal(resCard.body.code, 'PCI_DSS_CARD_SUSPENDED');
  assert.match(resCard.body.error, /PCI DSS/);
});

test('API /api/webhooks/asaas: validação de token e payload', async () => {
  const reqBadToken = {
    method: 'POST',
    headers: { 'asaas-access-token': 'token-errado' },
    body: { event: 'PAYMENT_RECEIVED', payment: { id: 'p1' } },
  };
  const resBadToken = createMockRes();

  const originalToken = process.env.ASAAS_WEBHOOK_TOKEN;
  process.env.ASAAS_WEBHOOK_TOKEN = 'secret-tok';

  try {
    await webhookHandler(reqBadToken, resBadToken);
    assert.equal(resBadToken.statusCode, 401);
    assert.equal(resBadToken.body.ok, false);
  } finally {
    process.env.ASAAS_WEBHOOK_TOKEN = originalToken;
  }
});
