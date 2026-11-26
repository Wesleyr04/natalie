/**
 * server/paymentService.js — Orquestração de pagamentos Pix, Cartão e Webhooks do Asaas.
 *
 * Requisitos de Segurança & PCI DSS:
 * - A captura direta de dados de cartão de crédito (PAN e CVV) no backend está BLOQUEADA
 *   preventivamente pela Auditoria de Segurança PCI DSS (SAQ D), condicionada à homologação
 *   de tokenização client-side pelo gateway.
 * - Pagamento Pix 100% preservado e operacional (zero escopo PCI).
 * - Validação estrita de token de webhook, conferência de valores (anti-tampering),
 *   máquina de estados finita e proteção contra confirmação de pedidos cancelados.
 */
import crypto from 'node:crypto';
import { ordersRepository } from './ordersRepository.js';
import { AsaasClient } from './asaasClient.js';
import { PaguezyClient, normalizePixResponse } from './paguezyClient.js';

/**
 * Valida o algoritmo de Luhn para números de cartão de crédito.
 * @param {string} cardNumber
 * @returns {boolean}
 */
export function isValidCardNumber(cardNumber) {
  const digits = String(cardNumber ?? '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

/**
 * Identifica a bandeira aproximada pelo número do cartão.
 * @param {string} cardNumber
 * @returns {string}
 */
export function detectCardBrand(cardNumber) {
  const d = String(cardNumber ?? '').replace(/\D/g, '');
  if (/^(4011|438935|451416|4576|504175|627780|636297|636368|5067|5090)/.test(d)) return 'ELO';
  if (/^3841/.test(d)) return 'HIPERCARD';
  if (/^3[47]/.test(d)) return 'AMEX';
  if (/^(6011|65|64[4-9])/.test(d)) return 'DISCOVER';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'MASTERCARD';
  if (/^4/.test(d)) return 'VISA';
  return 'OUTROS';
}

/**
 * Processa a geração de cobrança Pix para um pedido.
 * Prioriza a PagueZy como gateway oficial (com amount em centavos e sem pré-cadastro de cliente).
 * Mantém fallback para Asaas e demonstração local resiliente.
 *
 * @param {string} orderId
 */
export async function processPixPayment(orderId) {
  const order = await ordersRepository.findById(orderId);
  if (!order) {
    throw new Error(`Pedido não encontrado: ${orderId}`);
  }

  const paguezy = new PaguezyClient();
  const asaas = new AsaasClient();
  const valueInBrl = order.totalCents / 100;

  let paymentId = `PAY-SIM-${order.id}`;
  let paguezyPaymentId = null;
  let asaasPaymentId = null;
  let pixQrCodeBase64 = '';
  let pixCopyPaste = '';
  let pixExpiration = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  // 1. Provedor Prioritário: PAGUEZY
  if (paguezy.hasCredentials()) {
    try {
      const response = await paguezy.createPixPayment({
        amount: order.totalCents, // Valor oficial em centavos (ex: 1500)
        payment_method: 'pix',
        external_reference: order.id,
        description: `Nataliê — Pedido ${order.id}`,
        customer: {
          name: order.customer.name,
          email: order.customer.email,
          cpf: order.customer.cpfCnpj,
          phone: order.customer.phone,
        },
      });

      const normalized = normalizePixResponse(response);
      paguezyPaymentId = normalized.paymentId;
      paymentId = normalized.paymentId;
      pixQrCodeBase64 = normalized.qrCodeBase64;
      pixCopyPaste = normalized.copyPaste;
      pixExpiration = normalized.expirationDate || pixExpiration;
    } catch (err) {
      console.error('[PaymentService] Erro ao gerar Pix na PagueZy:', err);
      throw new Error(`Falha ao gerar cobrança Pix via PagueZy: ${err.message}`);
    }
  } else if (asaas.hasApiKey()) {
    // 2. Fallback Retrocompatível: ASAAS
    try {
      const dueDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const payment = await asaas.createPixPayment({
        customer: order.asaasCustomerId,
        value: valueInBrl,
        dueDate,
        description: `Nataliê — Pedido ${order.id}`,
        externalReference: order.id,
      });

      asaasPaymentId = payment.id;
      paymentId = payment.id;

      const qrCodeData = await asaas.getPixQrCode(payment.id);
      pixQrCodeBase64 = qrCodeData.encodedImage;
      pixCopyPaste = qrCodeData.payload;
      pixExpiration = qrCodeData.expirationDate || pixExpiration;
    } catch (err) {
      console.error('[PaymentService] Erro ao gerar Pix no Asaas:', err);
      throw new Error(`Falha ao gerar cobrança Pix: ${err.message}`);
    }
  } else {
    // 3. Fallback de demonstração e testes locais sem chaves configuradas
    pixCopyPaste = `00020126580014br.gov.bcb.pix0136natalie-sandbox-${order.id}520400005303986540${valueInBrl.toFixed(2)}5802BR5915NATALIE VITRINE6009SAO PAULO62070503***6304ABCD`;
    pixQrCodeBase64 = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
        <rect width="200" height="200" fill="#fff"/>
        <rect x="20" y="20" width="50" height="50" fill="#0B2F1F"/>
        <rect x="30" y="30" width="30" height="30" fill="#fff"/>
        <rect x="37" y="37" width="16" height="16" fill="#0B2F1F"/>
        <rect x="130" y="20" width="50" height="50" fill="#0B2F1F"/>
        <rect x="140" y="30" width="30" height="30" fill="#fff"/>
        <rect x="147" y="37" width="16" height="16" fill="#0B2F1F"/>
        <rect x="20" y="130" width="50" height="50" fill="#0B2F1F"/>
        <rect x="30" y="140" width="30" height="30" fill="#fff"/>
        <rect x="37" y="147" width="16" height="16" fill="#0B2F1F"/>
        <rect x="90" y="30" width="20" height="20" fill="#D4AF37"/>
        <rect x="90" y="90" width="20" height="20" fill="#4A0E17"/>
        <rect x="130" y="90" width="30" height="20" fill="#0B2F1F"/>
        <rect x="90" y="150" width="50" height="30" fill="#0B2F1F"/>
        <text x="100" y="105" font-size="10" fill="#fff" text-anchor="middle" font-family="sans-serif">NATALIÊ</text>
      </svg>`
    ).toString('base64');
    paguezyPaymentId = paymentId;
  }

  const updatedOrder = await ordersRepository.update(order.id, {
    asaasPaymentId: asaasPaymentId || undefined,
    paguezyPaymentId: paguezyPaymentId || undefined,
    status: 'AWAITING_PAYMENT',
    paymentMethod: 'PIX',
    pixQrCodeBase64,
    pixCopyPaste,
    pixExpiration,
  });

  return {
    order: updatedOrder,
    pix: {
      qrCodeBase64: pixQrCodeBase64,
      copyPaste: pixCopyPaste,
      expiration: pixExpiration,
      valueCents: order.totalCents,
    },
  };
}

/**
 * Processa pagamento com cartão de crédito de forma segura.
 * NUNCA armazena número completo ou CVV.
 *
 * @param {string} orderId
 * @param {{
 *   holderName: string,
 *   number: string,
 *   expiryMonth: string,
 *   expiryYear: string,
 *   ccv: string,
 *   installmentCount?: number
 * }} cardInput
 */
/**
 * Processamento de cartão de crédito bloqueado preventivamente por Auditoria PCI DSS.
 *
 * @param {string} orderId
 * @param {any} cardInput
 */
export async function processCreditCardPayment(orderId, cardInput) {
  const error = new Error(
    'PAGAMENTO COM CARTÃO SUSPENSO (AUDITORIA PCI DSS): A captura direta de dados do cartão (PAN e CVV) ' +
      'no servidor foi desabilitada preventivamente (SAQ D). A liberação está condicionada à homologação de ' +
      'tokenização client-side pelo gateway Asaas. Por favor, utilize o Pix (100% operacional e seguro).'
  );
  error.code = 'PCI_DSS_CARD_SUSPENDED';
  error.status = 403;
  throw error;
}

/**
 * Processa notificação oficial de Webhook do Asaas com autenticação estrita,
 * verificação de valores, máquina de estados e proteção contra eventos fora de ordem.
 *
 * @param {string} receivedToken
 * @param {{
 *   id?: string,
 *   event: string,
 *   payment: {
 *     id: string,
 *     status: string,
 *     value: number,
 *     externalReference?: string
 *   }
 * }} webhookBody
 */
export async function processAsaasWebhook(receivedToken, webhookBody) {
  // 1. Validação Obrigatória de Token de Autenticação do Webhook
  const expectedToken = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expectedToken || typeof expectedToken !== 'string' || expectedToken.trim().length < 8) {
    const error = new Error('CONFIG_ERROR: ASAAS_WEBHOOK_TOKEN não configurado no servidor.');
    error.status = 500;
    throw error;
  }
  if (!receivedToken || receivedToken !== expectedToken) {
    const error = new Error('Acesso não autorizado: token de autenticação do webhook inválido.');
    error.status = 401;
    throw error;
  }

  const eventType = webhookBody?.event;
  const payment = webhookBody?.payment;
  if (!eventType || !payment?.id) {
    const error = new Error('Payload do webhook inválido: ausência de evento ou cobrança.');
    error.status = 400;
    throw error;
  }

  // 2. Chave única para controle de idempotência
  const eventId = webhookBody.id || `${payment.id}_${eventType}_${payment.status}`;

  // 3. Identifica o pedido pelo externalReference ou pelo asaasPaymentId
  let order = null;
  if (payment.externalReference) {
    order = await ordersRepository.findById(payment.externalReference);
  }
  if (!order) {
    order = await ordersRepository.findByPaymentId(payment.id);
  }

  // 4. Registro atômico com idempotência
  const { duplicate } = await ordersRepository.recordWebhookEvent(
    eventId,
    eventType,
    webhookBody,
    order ? order.id : undefined
  );

  if (duplicate) {
    return { status: 'ignored', reason: 'duplicate_event', eventId };
  }

  if (!order) {
    return { status: 'acknowledged', reason: 'order_not_found', paymentId: payment.id };
  }

  // 5. Conferência de valor cobrado vs valor do pedido (Prevenção contra adulteração / tampering)
  if (typeof payment.value === 'number') {
    const paymentCents = Math.round(payment.value * 100);
    if (paymentCents !== order.totalCents) {
      console.error(
        `[Security Alert] Divergência de valor no Webhook do Asaas! Pedido: ${order.id}, esperado: ${order.totalCents}, recebido: ${paymentCents}`
      );
      await ordersRepository.update(order.id, {
        status: 'PAYMENT_AMOUNT_MISMATCH',
      });
      return {
        status: 'rejected',
        reason: 'amount_mismatch',
        orderId: order.id,
        expectedCents: order.totalCents,
        receivedCents: paymentCents,
      };
    }
  }

  // 6. Máquina de Estados e Proteção contra Eventos fora de ordem ou confirmação de pedidos cancelados
  const TERMINAL_STATUSES = new Set(['CANCELLED', 'FAILED', 'PAYMENT_AMOUNT_MISMATCH']);
  if (TERMINAL_STATUSES.has(order.status) && ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(eventType)) {
    console.warn(
      `[Webhook] Tentativa de confirmar pedido previamente finalizado ou inconsistente: ${order.id} (${order.status})`
    );
    return {
      status: 'ignored',
      reason: 'order_in_terminal_state',
      orderId: order.id,
      currentStatus: order.status,
    };
  }

  if (
    ['CONFIRMED', 'RECEIVED'].includes(order.status) &&
    ['PAYMENT_AWAITING_PAYMENT', 'PAYMENT_CREATED'].includes(eventType)
  ) {
    return {
      status: 'ignored',
      reason: 'stale_event_ignored',
      orderId: order.id,
      currentStatus: order.status,
    };
  }

  // 7. Transições financeiras permitidas
  let newStatus = order.status;
  if (['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'].includes(eventType)) {
    newStatus = 'CONFIRMED';
  } else if (['PAYMENT_OVERDUE'].includes(eventType)) {
    newStatus = 'FAILED';
  } else if (['PAYMENT_REFUNDED', 'PAYMENT_DELETED'].includes(eventType)) {
    newStatus = 'CANCELLED';
  }

  if (newStatus !== order.status) {
    await ordersRepository.update(order.id, {
      status: newStatus,
    });
  }

  return { status: 'processed', orderId: order.id, newStatus, eventType };
}

/**
 * Processa notificação oficial de Webhook da PagueZy com autenticação estrita via HMAC-SHA256,
 * verificação de valores em centavos (anti-tampering), idempotência atômica e máquina de estados oficial.
 *
 * @param {Record<string, string|undefined>} receivedHeaders
 * @param {any} webhookBody
 * @param {string|Buffer|any} [rawBody]
 */
export async function processPaguezyWebhook(receivedHeaders, webhookBody, rawBody) {
  // 1. Validação Obrigatória de Autenticação do Webhook (HMAC-SHA256)
  const expectedSecret = process.env.PAGUEZY_WEBHOOK_SECRET;

  if (!expectedSecret || typeof expectedSecret !== 'string' || expectedSecret.trim().length < 8) {
    const error = new Error('CONFIG_ERROR: PAGUEZY_WEBHOOK_SECRET não configurado no servidor.');
    error.status = 500;
    throw error;
  }

  const headerKeys = Object.keys(receivedHeaders || {});
  const sigKey = headerKeys.find((k) => k.toLowerCase() === 'x-paguezy-signature');
  const incomingSig = sigKey ? String(receivedHeaders[sigKey] || '').trim().toLowerCase() : '';

  if (!incomingSig) {
    const error = new Error('Acesso não autorizado: assinatura x-paguezy-signature ausente.');
    error.status = 401;
    throw error;
  }

  const rawPayload = typeof rawBody === 'string' ? rawBody : JSON.stringify(webhookBody ?? {});
  const expectedSig = crypto
    .createHmac('sha256', expectedSecret)
    .update(rawPayload, 'utf8')
    .digest('hex')
    .toLowerCase();

  const incomingBuf = Buffer.from(incomingSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (incomingBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(incomingBuf, expectedBuf)) {
    const error = new Error('Acesso não autorizado: assinatura do webhook PagueZy inválida.');
    error.status = 401;
    throw error;
  }

  // 2. Extração dos dados oficiais do evento e pagamento
  const eventHeaderKey = headerKeys.find((k) => k.toLowerCase() === 'x-paguezy-event');
  const eventType = String(
    (eventHeaderKey ? receivedHeaders[eventHeaderKey] : null) ||
    webhookBody?.event ||
    webhookBody?.type ||
    'payment.updated'
  ).trim();

  const payment = webhookBody?.payment || webhookBody?.data || webhookBody || {};
  const paymentId = String(
    payment.transaction_id ||
    webhookBody?.transaction_id ||
    payment.id ||
    payment.payment_id ||
    webhookBody?.id ||
    ''
  ).trim();

  if (!paymentId) {
    const error = new Error('Payload do webhook PagueZy inválido: ausência do identificador de cobrança.');
    error.status = 400;
    throw error;
  }

  const rawStatus = String(payment.status || webhookBody?.status || '').toUpperCase();
  const externalId =
    payment.external_reference ||
    webhookBody?.external_reference ||
    payment.external_id ||
    payment.externalReference ||
    webhookBody?.external_id ||
    webhookBody?.externalReference;

  // 3. Controle de Idempotência Atômica (${paymentId}:${eventType})
  const eventId = `${paymentId}:${eventType}`;

  // 4. Identifica o pedido
  let order = null;
  if (externalId) {
    order = await ordersRepository.findById(externalId);
  }
  if (!order) {
    order = await ordersRepository.findByPaymentId(paymentId);
  }

  const { duplicate } = await ordersRepository.recordWebhookEvent(
    eventId,
    eventType,
    webhookBody,
    order ? order.id : undefined
  );

  if (duplicate) {
    return { status: 'ignored', reason: 'duplicate_event', eventId };
  }

  if (!order) {
    return { status: 'acknowledged', reason: 'order_not_found', paymentId };
  }

  // 5. Conferência Anti-Tampering de Valores em Centavos (Rigor de Engenharia)
  const receivedAmountRaw = payment.amount ?? payment.value ?? webhookBody?.amount;
  if (receivedAmountRaw !== undefined && receivedAmountRaw !== null) {
    let paymentCents = Number(receivedAmountRaw);
    if (!Number.isInteger(paymentCents) && paymentCents > 0) {
      paymentCents = Math.round(paymentCents * 100);
    }

    if (paymentCents !== order.totalCents) {
      console.error(
        `[Security Alert] Divergência de valor no Webhook PagueZy! Pedido: ${order.id}, esperado: ${order.totalCents}, recebido: ${paymentCents}`
      );
      await ordersRepository.update(order.id, {
        status: 'PAYMENT_AMOUNT_MISMATCH',
      });
      return {
        status: 'rejected',
        reason: 'amount_mismatch',
        orderId: order.id,
        expectedCents: order.totalCents,
        receivedCents: paymentCents,
      };
    }
  }

  // 6. Máquina de Estados e Proteção contra regressão ou confirmação de pedidos terminais
  const TERMINAL_STATUSES = new Set(['CANCELLED', 'FAILED', 'PAYMENT_AMOUNT_MISMATCH']);
  const isPaidEvent = eventType.toLowerCase() === 'payment.paid' && rawStatus === 'PAID';

  if (TERMINAL_STATUSES.has(order.status) && isPaidEvent) {
    console.warn(
      `[Webhook PagueZy] Tentativa de confirmar pedido previamente finalizado ou inconsistente: ${order.id} (${order.status})`
    );
    return {
      status: 'ignored',
      reason: 'order_in_terminal_state',
      orderId: order.id,
      currentStatus: order.status,
    };
  }

  if (
    ['CONFIRMED', 'RECEIVED'].includes(order.status) &&
    ['PENDING', 'AWAITING_PAYMENT', 'WAITING'].includes(rawStatus)
  ) {
    return {
      status: 'ignored',
      reason: 'stale_event_ignored',
      orderId: order.id,
      currentStatus: order.status,
    };
  }

  // 7. Transições financeiras permitidas
  let newStatus = order.status;
  if (isPaidEvent) {
    newStatus = 'CONFIRMED';
  } else if (['FAILED', 'EXPIRED', 'ERROR'].includes(rawStatus)) {
    newStatus = 'FAILED';
  } else if (['CANCELED', 'CANCELLED', 'REFUNDED', 'CHARGEBACK', 'VOIDED'].includes(rawStatus)) {
    newStatus = 'CANCELLED';
  }

  if (newStatus !== order.status) {
    await ordersRepository.update(order.id, {
      status: newStatus,
    });
  }

  return { status: 'processed', orderId: order.id, newStatus, eventType, paymentId };
}
