/**
 * tests/paguezy.test.mjs — Suíte completa de testes para a integração do Gateway PagueZy.
 *
 * Cobre:
 * - Configuração, headers obrigatórios (X-Api-Key, X-Api-Secret), Base URL e postbackUrl
 * - Criação de cobrança Pix enviando external_reference e postbackUrl
 * - Normalização com extração de paymentUrl, separação de QR Code e lançamento de erro 502 sem id
 * - Idempotência estrita em Webhooks com transaction_id + event
 * - Autenticação HMAC-SHA256 oficial (X-PagueZy-Signature) e header X-PagueZy-Event
 * - Rigor de Engenharia: Prevenção contra Adulteração de Valores (Anti-Tampering)
 * - Máquina de Estados Finita: Proteção contra reversão de status terminais
 * - Endpoint Serverless /api/webhooks/paguezy com bodyParser: false
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { PaguezyClient, normalizePixResponse, PaguezyApiError } from '../server/paguezyClient.js';
import { ordersRepository } from '../server/ordersRepository.js';
import { createOrder } from '../server/orderService.js';
import { processPixPayment, processPaguezyWebhook } from '../server/paymentService.js';
import paguezyWebhookHandler from '../api/webhooks/paguezy.js';
import { PRODUCTS } from '../js/data/products.js';

function computeHmacSignature(secret, body) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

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

test('PaguezyClient: Headers obrigatórios, Base URL e postbackUrl configuráveis', () => {
  const originalUrl = process.env.PAGUEZY_API_URL;
  const originalKey = process.env.PAGUEZY_API_KEY;
  const originalSecret = process.env.PAGUEZY_API_SECRET;
  const originalPostback = process.env.PAGUEZY_POSTBACK_URL;

  try {
    delete process.env.PAGUEZY_API_URL;
    delete process.env.PAGUEZY_API_KEY;
    delete process.env.PAGUEZY_API_SECRET;
    delete process.env.PAGUEZY_POSTBACK_URL;

    const defaultClient = new PaguezyClient();
    assert.equal(defaultClient.baseUrl, 'https://paguezy.com/api/v1');
    assert.equal(defaultClient.hasCredentials(), false);
    assert.equal(defaultClient.postbackUrl, '');

    const clientWithKeys = new PaguezyClient({
      apiKey: 'pk_test_sample_key_123',
      apiSecret: 'sk_test_sample_secret_456',
      baseUrl: 'https://sandbox.paguezy.com/api/v1',
      postbackUrl: 'https://natalie.com.br/api/webhooks/paguezy',
    });

    assert.equal(clientWithKeys.baseUrl, 'https://sandbox.paguezy.com/api/v1');
    assert.equal(clientWithKeys.hasCredentials(), true);
    assert.equal(clientWithKeys.postbackUrl, 'https://natalie.com.br/api/webhooks/paguezy');

    const headers = clientWithKeys.getHeaders();
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers['X-Api-Key'], 'pk_test_sample_key_123');
    assert.equal(headers['X-Api-Secret'], 'sk_test_sample_secret_456');
  } finally {
    if (originalUrl) process.env.PAGUEZY_API_URL = originalUrl;
    if (originalKey) process.env.PAGUEZY_API_KEY = originalKey;
    if (originalSecret) process.env.PAGUEZY_API_SECRET = originalSecret;
    if (originalPostback) process.env.PAGUEZY_POSTBACK_URL = originalPostback;
  }
});

test('PaguezyClient: validação de amount positivo e envio de external_reference e postbackUrl', async () => {
  const client = new PaguezyClient({
    apiKey: 'pk_test_123',
    apiSecret: 'sk_test_456',
    postbackUrl: 'https://natalie.com.br/default-webhook',
  });

  // Validação de amount inválido
  await assert.rejects(
    async () => {
      await client.createPixPayment({ amount: 0 });
    },
    (err) => {
      assert.ok(err instanceof PaguezyApiError);
      assert.equal(err.status, 400);
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await client.createPixPayment({ amount: -500 });
    },
    (err) => {
      assert.ok(err instanceof PaguezyApiError);
      assert.equal(err.status, 400);
      return true;
    }
  );

  await assert.rejects(
    async () => {
      await client.createPixPayment({ amount: NaN });
    },
    (err) => {
      assert.ok(err instanceof PaguezyApiError);
      assert.equal(err.status, 400);
      return true;
    }
  );

  // Mock do método _request para inspecionar payload construído
  let capturedPath = '';
  let capturedInit = null;
  client._request = async (path, init) => {
    capturedPath = path;
    capturedInit = init;
    return { id: 'trans_test_999', status: 'pending' };
  };

  await client.createPixPayment({
    amount: 2500,
    externalReference: 'NTL-2026-EXT-REF',
    customer: {
      name: 'Cliente Teste',
      document: '123.456.789-00',
      email: 'teste@exemplo.com',
      phone: '11999998888',
    },
  });

  assert.equal(capturedPath, '/payments');
  assert.equal(capturedInit.method, 'POST');
  const sentPayload = JSON.parse(capturedInit.body);

  assert.equal(sentPayload.amount, 2500);
  assert.equal(sentPayload.payment_method, 'pix');
  assert.equal(sentPayload.external_reference, 'NTL-2026-EXT-REF');
  assert.equal(sentPayload.postbackUrl, 'https://natalie.com.br/default-webhook');
  assert.equal(sentPayload.customer.document, '12345678900');
  assert.equal(sentPayload.customer.email, 'teste@exemplo.com');
});

test('PaguezyClient: lança PaguezyApiError quando chamado sem credenciais', async () => {
  const clientWithoutKey = new PaguezyClient({ apiKey: '', apiSecret: '' });
  await assert.rejects(
    async () => {
      await clientWithoutKey.createPixPayment({ amount: 1500, payment_method: 'pix' });
    },
    (err) => {
      assert.ok(err instanceof PaguezyApiError);
      assert.equal(err.status, 401);
      assert.match(err.message, /PAGUEZY_API_KEY e PAGUEZY_API_SECRET/);
      return true;
    }
  );
});

test('normalizePixResponse: normaliza paymentUrl, separa QR Code e rejeita resposta sem ID com 502', () => {
  // 1. Resposta válida com payment_url
  const response = {
    id: 'pay_pz_111',
    payment_url: 'https://paguezy.com/pay/pay_pz_111',
    qr_code_base64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    pix_copy_paste: '00020126580014br.gov.bcb.pix...',
    expiration_date: '2026-12-25T23:59:59Z',
  };
  const norm = normalizePixResponse(response);
  assert.equal(norm.paymentId, 'pay_pz_111');
  assert.equal(norm.paymentUrl, 'https://paguezy.com/pay/pay_pz_111');
  assert.equal(norm.qrCodeBase64, 'iVBORw0KGgoAAAANSUhEUg==');
  assert.equal(norm.copyPaste, '00020126580014br.gov.bcb.pix...');

  // 2. Resposta sem id deve lançar PaguezyApiError com status 502
  assert.throws(
    () => {
      normalizePixResponse({ status: 'pending', amount: 1500 });
    },
    (err) => {
      assert.ok(err instanceof PaguezyApiError);
      assert.equal(err.status, 502);
      assert.match(err.message, /Identificador de cobrança ausente/);
      return true;
    }
  );

  // 3. Resposta com base64 já desprovido de prefixo mantém o base64 puro sem duplicar
  const normRaw = normalizePixResponse({
    id: 'pay_pz_222',
    qr_code_base64: 'iVBORw0KGgoAAAANSUhEUgAA_RAW_BASE64',
    pix_copy_paste: '000201...',
  });
  assert.equal(normRaw.qrCodeBase64, 'iVBORw0KGgoAAAANSUhEUgAA_RAW_BASE64');

  // 4. Resposta com qr_code contendo data:image/ extrai o base64 limpo
  const normDataUri = normalizePixResponse({
    id: 'pay_pz_333',
    pix: { qr_code: 'data:image/png;base64,QUJDREVGRw==' },
  });
  assert.equal(normDataUri.qrCodeBase64, 'QUJDREVGRw==');

  // 5. Resposta sem imagem retorna string vazia sem quebrar
  const normNoImg = normalizePixResponse({
    id: 'pay_pz_444',
    copy_paste: '0002012658...',
  });
  assert.equal(normNoImg.qrCodeBase64, '');
  assert.equal(normNoImg.copyPaste, '0002012658...');
});

test('Backend QRCode: quando a PagueZy retorna apenas pix_copy_paste sem qr_code_base64, gera data:image/png;base64, válido', async () => {
  const originalKey = process.env.PAGUEZY_API_KEY;
  const originalSecret = process.env.PAGUEZY_API_SECRET;
  process.env.PAGUEZY_API_KEY = 'pk_test_mock_123';
  process.env.PAGUEZY_API_SECRET = 'sk_test_mock_456';

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      id: 'tx_pz_no_qr_img',
      status: 'pending',
      amount: 1500,
      pix: {
        copy_paste: '00020126580014br.gov.bcb.pix0136natalie-mock-key52040000530398654015.005802BR5915NATALIE6009SAO PAULO62070503***6304ABCD',
        // qr_code_base64 propositalmente omitido
      },
    }),
  });

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Sem Imagem', email: 'cliente.semimg@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Av Paulista', number: '100', city: 'São Paulo', state: 'SP' },
    });

    const result = await processPixPayment(order.id);

    assert.ok(result.pix);
    assert.equal(result.pix.copyPaste, '00020126580014br.gov.bcb.pix0136natalie-mock-key52040000530398654015.005802BR5915NATALIE6009SAO PAULO62070503***6304ABCD');
    // Garante que o backend gerou uma imagem válida começando com data:image/png;base64,
    assert.ok(result.pix.qrCodeBase64.startsWith('data:image/png;base64,'));
    assert.ok(result.pix.qrCodeBase64.length > 100);
    // Garante que não há duplicação do prefixo
    assert.equal(result.pix.qrCodeBase64.indexOf('data:image/png;base64,data:'), -1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey) process.env.PAGUEZY_API_KEY = originalKey;
    else delete process.env.PAGUEZY_API_KEY;
    if (originalSecret) process.env.PAGUEZY_API_SECRET = originalSecret;
    else delete process.env.PAGUEZY_API_SECRET;
  }
});

test('PaymentService: geração de cobrança Pix e gravação de paguezyPaymentId', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const order = await createOrder({
    items: [{ productId: targetProduct.id, quantity: 1 }],
    customer: { name: 'Cliente PagueZy', email: 'cliente.pz@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
    shippingAddress: { postalCode: '01310100', street: 'Av Paulista', number: '100', city: 'São Paulo', state: 'SP' },
  });

  const pixResult = await processPixPayment(order.id);

  assert.ok(pixResult.pix);
  assert.ok(pixResult.pix.qrCodeBase64.length > 30, 'Deve gerar QR Code representativo');
  assert.ok(pixResult.pix.copyPaste.length > 20, 'Deve gerar string copia e cola');
  assert.equal(pixResult.pix.valueCents, order.totalCents);
  assert.equal(pixResult.order.status, 'AWAITING_PAYMENT');
  assert.equal(pixResult.order.paymentMethod, 'PIX');

  // Verifica que o pedido pode ser localizado pelo Payment ID
  const foundByPayment = await ordersRepository.findByPaymentId(
    pixResult.order.paguezyPaymentId || pixResult.order.asaasPaymentId
  );
  assert.ok(foundByPayment);
  assert.equal(foundByPayment.id, order.id);
});

test('Webhook PagueZy: autenticação estrita por HMAC-SHA256 (header X-PagueZy-Signature)', async () => {
  const originalSecret = process.env.PAGUEZY_WEBHOOK_SECRET;
  process.env.PAGUEZY_WEBHOOK_SECRET = 'secret-paguezy-hmac-test-2026';

  try {
    const payload = {
      event: 'payment.paid',
      transaction_id: 'tx_hmac_test_01',
      payment: {
        transaction_id: 'tx_hmac_test_01',
        status: 'PAID',
        amount: 5000,
      },
    };
    const rawPayload = JSON.stringify(payload);

    // 1. Rejeição de requisição sem assinatura
    await assert.rejects(
      async () => {
        await processPaguezyWebhook({}, payload, rawPayload);
      },
      (err) => {
        assert.equal(err.status, 401);
        assert.match(err.message, /assinatura x-paguezy-signature ausente/i);
        return true;
      }
    );

    // 2. Rejeição de requisição com assinatura incorreta
    await assert.rejects(
      async () => {
        await processPaguezyWebhook(
          { 'x-paguezy-signature': 'assinatura-invalida-hex-falsa' },
          payload,
          rawPayload
        );
      },
      (err) => {
        assert.equal(err.status, 401);
        assert.match(err.message, /assinatura do webhook PagueZy inválida/i);
        return true;
      }
    );

    // 3. Rejeição quando PAGUEZY_WEBHOOK_SECRET não estiver configurado
    delete process.env.PAGUEZY_WEBHOOK_SECRET;
    await assert.rejects(
      async () => {
        await processPaguezyWebhook({ 'x-paguezy-signature': 'abc' }, payload, rawPayload);
      },
      (err) => {
        assert.equal(err.status, 500);
        assert.match(err.message, /PAGUEZY_WEBHOOK_SECRET não configurado/i);
        return true;
      }
    );
  } finally {
    process.env.PAGUEZY_WEBHOOK_SECRET = originalSecret;
  }
});

test('Webhook PagueZy: Anti-Tampering (conferência do valor pago em centavos contra o pedido)', async () => {
  const originalSecret = process.env.PAGUEZY_WEBHOOK_SECRET;
  const webhookSecret = 'pz-secret-tamper-check-2026';
  process.env.PAGUEZY_WEBHOOK_SECRET = webhookSecret;

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente AntiTamper', email: 'tamper.pz@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Segura', number: '500', city: 'São Paulo', state: 'SP' },
    });

    const tamperedPayload = {
      event: 'payment.paid',
      transaction_id: `tx_tamper_${Date.now()}`,
      external_reference: order.id,
      payment: {
        transaction_id: `tx_tamper_${Date.now()}`,
        status: 'PAID',
        amount: 100, // R$ 1,00 divergente do total da ordem
        external_reference: order.id,
      },
    };
    const rawPayload = JSON.stringify(tamperedPayload);
    const signature = computeHmacSignature(webhookSecret, rawPayload);

    const result = await processPaguezyWebhook(
      {
        'x-paguezy-signature': signature,
        'x-paguezy-event': 'payment.paid',
      },
      tamperedPayload,
      rawPayload
    );

    assert.equal(result.status, 'rejected');
    assert.equal(result.reason, 'amount_mismatch');

    // Pedido não deve ser confirmado e deve ser marcado preventivamente com PAYMENT_AMOUNT_MISMATCH
    const updated = await ordersRepository.findById(order.id);
    assert.equal(updated.status, 'PAYMENT_AMOUNT_MISMATCH');
  } finally {
    process.env.PAGUEZY_WEBHOOK_SECRET = originalSecret;
  }
});

test('Webhook PagueZy: Idempotência atômica por transaction_id + event', async () => {
  const originalSecret = process.env.PAGUEZY_WEBHOOK_SECRET;
  const webhookSecret = 'pz-secret-idempotency-2026';
  process.env.PAGUEZY_WEBHOOK_SECRET = webhookSecret;

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Idempotencia', email: 'idem.pz@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Idem', number: '10', city: 'São Paulo', state: 'SP' },
    });

    const transactionId = `tx_pz_idem_${Date.now()}`;
    await ordersRepository.update(order.id, { paguezyPaymentId: transactionId });

    const webhookPayload = {
      event: 'payment.paid',
      transaction_id: transactionId,
      external_reference: order.id,
      payment: {
        transaction_id: transactionId,
        status: 'PAID',
        amount: order.totalCents, // Valor exato em centavos
        external_reference: order.id,
      },
    };
    const rawPayload = JSON.stringify(webhookPayload);
    const signature = computeHmacSignature(webhookSecret, rawPayload);

    const headers = {
      'x-paguezy-signature': signature,
      'x-paguezy-event': 'payment.paid',
    };

    // 1º processamento: deve aprovar
    const res1 = await processPaguezyWebhook(headers, webhookPayload, rawPayload);
    assert.equal(res1.status, 'processed');
    assert.equal(res1.newStatus, 'CONFIRMED');

    const confirmed = await ordersRepository.findById(order.id);
    assert.equal(confirmed.status, 'CONFIRMED');

    // 2º processamento com o mesmo eventId: deve ser ignorado pela idempotência
    const res2 = await processPaguezyWebhook(headers, webhookPayload, rawPayload);
    assert.equal(res2.status, 'ignored');
    assert.equal(res2.reason, 'duplicate_event');
  } finally {
    process.env.PAGUEZY_WEBHOOK_SECRET = originalSecret;
  }
});

test('Webhook PagueZy: Máquina de estados impede confirmação de pedidos cancelados', async () => {
  const originalSecret = process.env.PAGUEZY_WEBHOOK_SECRET;
  const webhookSecret = 'pz-secret-fsm-2026';
  process.env.PAGUEZY_WEBHOOK_SECRET = webhookSecret;

  try {
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Cancelado', email: 'cancel.pz@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Cancel', number: '20', city: 'São Paulo', state: 'SP' },
    });

    // Cancela o pedido antes
    await ordersRepository.update(order.id, { status: 'CANCELLED' });

    const transactionId = `tx_late_${Date.now()}`;
    const webhookPayload = {
      event: 'payment.paid',
      transaction_id: transactionId,
      external_reference: order.id,
      payment: {
        transaction_id: transactionId,
        status: 'PAID',
        amount: order.totalCents,
        external_reference: order.id,
      },
    };
    const rawPayload = JSON.stringify(webhookPayload);
    const signature = computeHmacSignature(webhookSecret, rawPayload);

    const res = await processPaguezyWebhook(
      {
        'x-paguezy-signature': signature,
        'x-paguezy-event': 'payment.paid',
      },
      webhookPayload,
      rawPayload
    );

    assert.equal(res.status, 'ignored');
    assert.equal(res.reason, 'order_in_terminal_state');

    const finalOrder = await ordersRepository.findById(order.id);
    assert.equal(finalOrder.status, 'CANCELLED');
  } finally {
    process.env.PAGUEZY_WEBHOOK_SECRET = originalSecret;
  }
});

test('Endpoint API /api/webhooks/paguezy: validação de método HTTP, rawBody e assinatura HMAC', async () => {
  const originalSecret = process.env.PAGUEZY_WEBHOOK_SECRET;
  const webhookSecret = 'endpoint-secret-paguezy-2026';
  process.env.PAGUEZY_WEBHOOK_SECRET = webhookSecret;

  try {
    // 1. Método inválido GET deve retornar 405
    const resGet = createMockRes();
    await paguezyWebhookHandler({ method: 'GET' }, resGet);
    assert.equal(resGet.statusCode, 405);
    assert.equal(resGet.body.ok, false);

    // 2. POST com assinatura ausente deve retornar 401
    const resNoAuth = createMockRes();
    await paguezyWebhookHandler({ method: 'POST', headers: {}, body: {} }, resNoAuth);
    assert.equal(resNoAuth.statusCode, 401);
    assert.equal(resNoAuth.body.ok, false);

    // 3. POST com assinatura HMAC válida e rawBody stream
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Handler', email: 'handler.pz@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Handler', number: '30', city: 'São Paulo', state: 'SP' },
    });

    const transactionId = `tx_endpoint_${Date.now()}`;
    const payload = {
      event: 'payment.paid',
      transaction_id: transactionId,
      external_reference: order.id,
      payment: {
        transaction_id: transactionId,
        status: 'PAID',
        amount: order.totalCents,
        external_reference: order.id,
      },
    };
    const rawBody = JSON.stringify(payload);
    const signature = computeHmacSignature(webhookSecret, rawBody);

    const resValid = createMockRes();
    await paguezyWebhookHandler(
      {
        method: 'POST',
        headers: {
          'x-paguezy-signature': signature,
          'x-paguezy-event': 'payment.paid',
        },
        rawBody,
      },
      resValid
    );

    assert.equal(resValid.statusCode, 200);
    assert.equal(resValid.body.ok, true);
    assert.equal(resValid.body.result.newStatus, 'CONFIRMED');
  } finally {
    process.env.PAGUEZY_WEBHOOK_SECRET = originalSecret;
  }
});
