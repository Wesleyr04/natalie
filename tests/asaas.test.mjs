/**
 * tests/asaas.test.mjs — Suíte completa de testes para a integração do Gateway Asaas.
 *
 * Cobre:
 * - Configuração e URLs da API Asaas (Sandbox vs Produção)
 * - Validação de CPF e prevenção contra adulteração de preços (recálculo canônico)
 * - Segurança PCI-DSS: algoritmo de Luhn, detecção de bandeira e não persistência de CVV/cartão completo
 * - Geração de cobrança Pix e fallback resiliente
 * - Idempotência estrita e validação de tokens em Webhooks do Asaas
 * - Transições financeiras de status de pedidos
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { AsaasClient, getAsaasBaseUrl, AsaasApiError } from '../server/asaasClient.js';
import { ordersRepository } from '../server/ordersRepository.js';
import { isValidCpf, createOrder } from '../server/orderService.js';
import {
  isValidCardNumber,
  detectCardBrand,
  processPixPayment,
  processCreditCardPayment,
  processAsaasWebhook,
} from '../server/paymentService.js';
import { PRODUCTS } from '../js/data/products.js';
import { effectivePriceCents } from '../js/domain/money.js';

test('AsaasClient: URLs canônicas de Sandbox e Produção', () => {
  assert.equal(getAsaasBaseUrl('sandbox'), 'https://sandbox.asaas.com/api/v3');
  assert.equal(getAsaasBaseUrl('production'), 'https://api.asaas.com/api/v3');
  assert.equal(getAsaasBaseUrl('PRODUCTION'), 'https://api.asaas.com/api/v3');
  assert.equal(getAsaasBaseUrl(undefined), 'https://sandbox.asaas.com/api/v3');

  const clientSandbox = new AsaasClient({ env: 'sandbox' });
  assert.equal(clientSandbox.baseUrl, 'https://sandbox.asaas.com/api/v3');
  assert.equal(clientSandbox.hasApiKey(), false);

  const clientWithKey = new AsaasClient({ apiKey: '$aact_YTU5YTE0M2M2N2I4MTliNzk0YTI5N2U5MzdjNWZmNDQ6OjAwMDAwMDAwMDAwMDAwODcxNDI=' });
  assert.equal(clientWithKey.hasApiKey(), true);
});

test('AsaasClient: lança AsaasApiError quando ausente a chave em chamada protegida', async () => {
  const clientWithoutKey = new AsaasClient({ apiKey: '' });
  await assert.rejects(
    async () => {
      await clientWithoutKey.createCustomer({
        name: 'Teste Sem Chave',
        cpfCnpj: '00000000000',
        email: 'teste@exemplo.com',
      });
    },
    (err) => {
      assert.ok(err instanceof AsaasApiError);
      assert.equal(err.status, 401);
      assert.match(err.message, /ASAAS_API_KEY/);
      return true;
    }
  );
});

test('Validação de CPF: dígitos verificadores, tamanho e sequências repetidas', () => {
  // Inválidos
  assert.equal(isValidCpf(''), false);
  assert.equal(isValidCpf('123'), false);
  assert.equal(isValidCpf('11111111111'), false);
  assert.equal(isValidCpf('00000000000'), false);
  assert.equal(isValidCpf('12345678901'), false); // Dígito verificador incorreto

  // Válidos matematicamente (algoritmo oficial da Receita Federal)
  assert.equal(isValidCpf('52998224725'), true);
  assert.equal(isValidCpf('529.982.247-25'), true);
  assert.equal(isValidCpf('11144477735'), true);
});

test('OrderService: recálculo canônico previne manipulação de preço pelo cliente', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  assert.ok(targetProduct, 'Deve existir pelo menos um produto disponível');

  const officialPrice = effectivePriceCents(targetProduct);

  // Simula tentativa de invasor alterando o preço para 1 centavo no payload
  const orderInput = {
    items: [
      {
        productId: targetProduct.id,
        quantity: 2,
        priceCents: 1, // Tentativa maliciosa de adulteração
        totalCents: 2,
      },
    ],
    customer: {
      name: 'Maria Teste de Segurança',
      email: 'maria.seguranca@exemplo.com',
      cpfCnpj: '52998224725',
      phone: '11999998888',
    },
    shippingAddress: {
      postalCode: '01310100', // Av Paulista, SP
      street: 'Avenida Paulista',
      number: '1000',
      neighborhood: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    },
  };

  const order = await createOrder(orderInput);

  assert.ok(order.id.startsWith('NTL-'));
  assert.equal(order.items.length, 1);
  assert.equal(order.items[0].unitPriceCents, officialPrice, 'O backend DEVE usar o preço canônico oficial');
  assert.equal(order.items[0].lineTotalCents, officialPrice * 2);
  assert.equal(order.subtotalCents, officialPrice * 2);
  assert.equal(order.totalCents, officialPrice * 2 + order.shippingCents);
  assert.equal(order.status, 'PENDING');
});

test('OrderService: rejeição de produtos inexistentes e dados incompletos', async () => {
  const baseOrder = {
    items: [{ productId: 'id-inexistente-hack', quantity: 1 }],
    customer: { name: 'João', email: 'joao@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
    shippingAddress: { postalCode: '01310100', street: 'Rua A', number: '10', city: 'SP', state: 'SP' },
  };

  await assert.rejects(async () => await createOrder(baseOrder), /não localizado no catálogo/);

  // Nome inválido
  await assert.rejects(
    async () => await createOrder({ ...baseOrder, customer: { ...baseOrder.customer, name: 'ab' } }),
    /Nome do comprador é obrigatório/
  );

  // E-mail inválido
  await assert.rejects(
    async () => await createOrder({ ...baseOrder, customer: { ...baseOrder.customer, email: 'invalido' } }),
    /E-mail válido é obrigatório/
  );

  // CEP inválido
  await assert.rejects(
    async () =>
      await createOrder({
        ...baseOrder,
        shippingAddress: { ...baseOrder.shippingAddress, postalCode: '123' },
      }),
    /CEP de entrega inválido/
  );
});

test('PCI DSS: Algoritmo de Luhn e detecção de bandeira de cartão', () => {
  // Algoritmo de Luhn
  assert.equal(isValidCardNumber(''), false);
  assert.equal(isValidCardNumber('1234'), false);
  assert.equal(isValidCardNumber('4111111111111111'), true); // Visa teste oficial
  assert.equal(isValidCardNumber('4111111111111112'), false); // Inválido por checksum

  // Bandeiras
  assert.equal(detectCardBrand('4111111111111111'), 'VISA');
  assert.equal(detectCardBrand('5105105105105100'), 'MASTERCARD');
  assert.equal(detectCardBrand('378282246310005'), 'AMEX');
  assert.equal(detectCardBrand('6011111111111111'), 'DISCOVER');
  assert.equal(detectCardBrand('4011781234567890'), 'ELO');
  assert.equal(detectCardBrand('3841001234567890'), 'HIPERCARD');
  assert.equal(detectCardBrand('9999999999999999'), 'OUTROS');
});

test('PaymentService: geração de cobrança Pix', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const order = await createOrder({
    items: [{ productId: targetProduct.id, quantity: 1 }],
    customer: { name: 'Cliente Pix', email: 'cliente.pix@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
    shippingAddress: { postalCode: '01310100', street: 'Rua Pix', number: '10', city: 'São Paulo', state: 'SP' },
  });

  const pixResult = await processPixPayment(order.id);

  assert.ok(pixResult.pix);
  assert.ok(pixResult.pix.qrCodeBase64.length > 50, 'Deve gerar QR Code em base64');
  assert.ok(pixResult.pix.copyPaste.length > 20, 'Deve gerar string copia e cola');
  assert.equal(pixResult.pix.valueCents, order.totalCents);
  assert.equal(pixResult.order.status, 'AWAITING_PAYMENT');
  assert.equal(pixResult.order.paymentMethod, 'PIX');
});

test('PCI DSS: captura direta de cartão é bloqueada preventivamente (SAQ D)', async () => {
  const targetProduct = PRODUCTS.find((p) => p.available);
  const order = await createOrder({
    items: [{ productId: targetProduct.id, quantity: 1 }],
    customer: { name: 'Cliente Cartão', email: 'cliente.card@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
    shippingAddress: { postalCode: '01310100', street: 'Rua Card', number: '20', city: 'São Paulo', state: 'SP' },
  });

  await assert.rejects(
    async () => {
      await processCreditCardPayment(order.id, {
        holderName: 'CLIENTE CARTAO',
        number: '4111 1111 1111 1111',
        expiryMonth: '12',
        expiryYear: '2028',
        ccv: '123',
      });
    },
    (err) => {
      assert.equal(err.code, 'PCI_DSS_CARD_SUSPENDED');
      assert.equal(err.status, 403);
      assert.match(err.message, /PCI DSS/);
      return true;
    }
  );
});

test('Webhook Asaas: validação de token e idempotência estrita', async () => {
  const originalToken = process.env.ASAAS_WEBHOOK_TOKEN;
  process.env.ASAAS_WEBHOOK_TOKEN = 'secret-token-natalie-2026';

  try {
    // 1. Rejeição de token incorreto
    await assert.rejects(
      async () => {
        await processAsaasWebhook('token-falso', {
          id: 'evt_001',
          event: 'PAYMENT_CONFIRMED',
          payment: { id: 'pay_001', status: 'CONFIRMED', value: 100 },
        });
      },
      (err) => {
        assert.equal(err.status, 401);
        assert.match(err.message, /token de autenticação do webhook inválido/i);
        return true;
      }
    );

    // 2. Cria um pedido real para ser confirmado via webhook
    const targetProduct = PRODUCTS.find((p) => p.available);
    const order = await createOrder({
      items: [{ productId: targetProduct.id, quantity: 1 }],
      customer: { name: 'Cliente Webhook', email: 'webhook@exemplo.com', cpfCnpj: '52998224725', phone: '11999998888' },
      shippingAddress: { postalCode: '01310100', street: 'Rua Webhook', number: '30', city: 'São Paulo', state: 'SP' },
    });

    const webhookPayload = {
      id: `evt_${Date.now()}_unique`,
      event: 'PAYMENT_RECEIVED',
      payment: {
        id: `pay_${Date.now()}`,
        status: 'RECEIVED',
        value: order.totalCents / 100,
        externalReference: order.id,
      },
    };

    // 3. Primeiro processamento: deve ter sucesso
    const firstResult = await processAsaasWebhook('secret-token-natalie-2026', webhookPayload);
    assert.equal(firstResult.status, 'processed');
    assert.equal(firstResult.newStatus, 'CONFIRMED');

    const confirmedOrder = await ordersRepository.findById(order.id);
    assert.equal(confirmedOrder.status, 'CONFIRMED');

    // 4. Segundo processamento (duplicação de webhook pela rede): deve ser ignorado pela idempotência
    const secondResult = await processAsaasWebhook('secret-token-natalie-2026', webhookPayload);
    assert.equal(secondResult.status, 'ignored');
    assert.equal(secondResult.reason, 'duplicate_event');
  } finally {
    process.env.ASAAS_WEBHOOK_TOKEN = originalToken;
  }
});
