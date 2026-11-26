/**
 * server/orderService.js — Lógica de criação, validação e recálculo seguro de pedidos.
 *
 * Princípios de Segurança:
 * - O backend NUNCA confia em preços, subtotais ou totais enviados pelo cliente.
 * - Recálculo rigoroso baseado exclusivamente nos dados oficiais do catálogo.
 * - Validação e sanitização de CPF, e-mail, telefone, CEP e dados de endereço.
 */
import { randomBytes } from 'node:crypto';
import { PRODUCTS } from '../js/data/products.js';
import { calculateShipping } from '../js/domain/shippingService.js';
import { effectivePriceCents } from '../js/domain/money.js';
import { ordersRepository } from './ordersRepository.js';
import { AsaasClient } from './asaasClient.js';

const catalogMap = new Map(PRODUCTS.map((p) => [p.id, p]));

/**
 * Valida o formato e os dígitos verificadores de um CPF brasileiro.
 * @param {string} cpfRaw
 * @returns {boolean}
 */
export function isValidCpf(cpfRaw) {
  const digits = String(cpfRaw ?? '').replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== Number(digits[10])) return false;

  return true;
}

/**
 * Gera um token de segurança de capacidade (24 bytes hex = 48 caracteres de entropia).
 * Utilizado para autorizar consultas ao pedido, neutralizando ataques de enumeração (IDOR).
 * @returns {string}
 */
export function generateOrderToken() {
  return randomBytes(24).toString('hex');
}

/**
 * Mascara e-mail para exibição segura (ex: m***a@exemplo.com).
 * @param {string} email
 * @returns {string}
 */
export function maskEmail(email) {
  if (!email || !email.includes('@')) return '***@***.***';
  const [user, domain] = email.split('@');
  if (user.length <= 2) return `${user[0]}*@${domain}`;
  return `${user[0]}${'*'.repeat(Math.max(1, user.length - 2))}${user[user.length - 1]}@${domain}`;
}

/**
 * Mascara CPF para exibição segura (ex: ***.***.123-**).
 * @param {string} cpf
 * @returns {string}
 */
export function maskCpfPii(cpf) {
  const d = String(cpf || '').replace(/\D/g, '');
  if (d.length !== 11) return '***.***.***-**';
  return `***.***.${d.slice(6, 9)}-**`;
}

/**
 * Mascara telefone para exibição segura (ex: (11) *****-7777).
 * @param {string} phone
 * @returns {string}
 */
export function maskPhonePii(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  if (d.length < 10) return '(**) *****-****';
  const ddd = d.slice(0, 2);
  const last4 = d.slice(-4);
  return `(${ddd}) *****-${last4}`;
}

/**
 * Higieniza o pedido para resposta pública ao cliente, mascarando dados pessoais (PII)
 * em conformidade com a LGPD e prevenindo vazamento de dados confidenciais.
 * @param {import('./ordersRepository.js').Order} order
 */
export function sanitizeOrderOutput(order) {
  if (!order) return null;
  return {
    id: order.id,
    orderToken: order.orderToken,
    status: order.status,
    paymentMethod: order.paymentMethod,
    subtotalCents: order.subtotalCents,
    shippingCents: order.shippingCents,
    totalCents: order.totalCents,
    items: order.items,
    customer: {
      name: order.customer.name,
      email: maskEmail(order.customer.email),
      cpfCnpj: maskCpfPii(order.customer.cpfCnpj),
      phone: maskPhonePii(order.customer.phone),
    },
    shippingAddress: {
      city: order.shippingAddress.city,
      state: order.shippingAddress.state,
      neighborhood: order.shippingAddress.neighborhood,
      postalCode: `${String(order.shippingAddress.postalCode).slice(0, 5)}-***`,
    },
    pixQrCodeBase64: order.pixQrCodeBase64,
    pixCopyPaste: order.pixCopyPaste,
    pixExpiration: order.pixExpiration,
    cardDetails: order.cardDetails,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/**
 * Gera um ID de pedido determinístico e legível.
 * Exemplo: NTL-20261118-A7B8C9
 * @returns {string}
 */
export function generateOrderId() {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `NTL-${dateStr}-${randomPart}`;
}

/**
 * Cria e valida um pedido no backend.
 * @param {{
 *   items: Array<{ productId: string, quantity: number }>,
 *   customer: { name: string, email: string, cpfCnpj: string, phone: string },
 *   shippingAddress: { postalCode: string, street: string, number: string, complement?: string, neighborhood: string, city: string, state: string }
 * }} orderInput
 */
export async function createOrder(orderInput) {
  // 1. Validação do cliente
  const customer = orderInput?.customer;
  if (!customer?.name || customer.name.trim().length < 3) {
    throw new Error('Nome do comprador é obrigatório (mínimo de 3 caracteres).');
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!customer?.email || !emailRegex.test(customer.email.trim())) {
    throw new Error('E-mail válido é obrigatório para notificações do pedido.');
  }

  const cleanCpf = String(customer?.cpfCnpj ?? '').replace(/\D/g, '');
  if (!isValidCpf(cleanCpf)) {
    throw new Error('CPF inválido. Informe um CPF válido com 11 dígitos.');
  }

  const cleanPhone = String(customer?.phone ?? '').replace(/\D/g, '');
  if (cleanPhone.length < 10 || cleanPhone.length > 11) {
    throw new Error('Telefone/WhatsApp deve conter DDD e número válido (10 ou 11 dígitos).');
  }

  // 2. Validação do endereço
  const addr = orderInput?.shippingAddress;
  const cleanCep = String(addr?.postalCode ?? '').replace(/\D/g, '');
  if (cleanCep.length !== 8) {
    throw new Error('CEP de entrega inválido (deve conter 8 dígitos).');
  }
  if (!addr?.street || !addr?.number || !addr?.city || !addr?.state) {
    throw new Error('Endereço completo (Rua, Número, Cidade e UF) é obrigatório.');
  }

  // 3. Validação e recálculo dos itens contra o catálogo canônico
  if (!Array.isArray(orderInput?.items) || orderInput.items.length === 0) {
    throw new Error('A sacola de compras está vazia.');
  }

  let subtotalCents = 0;
  const recalculatedItems = [];

  for (const item of orderInput.items) {
    const product = catalogMap.get(item.productId);
    if (!product) {
      throw new Error(`Produto não localizado no catálogo da loja: ID ${item.productId}`);
    }
    if (!product.available) {
      throw new Error(`O produto "${product.name}" está indisponível no momento.`);
    }

    const qty = Math.max(1, Math.min(10, Math.trunc(Number(item.quantity) || 1)));
    const unitPriceCents = effectivePriceCents(product);
    const lineTotalCents = unitPriceCents * qty;

    subtotalCents += lineTotalCents;
    recalculatedItems.push({
      productId: product.id,
      name: product.name,
      quantity: qty,
      unitPriceCents,
      lineTotalCents,
    });
  }

  // 4. Recálculo do frete oficial
  const shippingResult = calculateShipping(cleanCep);
  const shippingCents = shippingResult.isValid && shippingResult.options[0] ? shippingResult.options[0].priceCents : 0;
  const totalCents = subtotalCents + shippingCents;

  const orderId = generateOrderId();
  const orderToken = generateOrderToken();

  // 5. Integração com Gateway (se Asaas estiver configurado para retrocompatibilidade)
  let asaasCustomerId = `CUS-${orderId}`;
  try {
    const asaas = new AsaasClient();
    if (asaas.hasApiKey()) {
      const asaasCustomer = await asaas.createCustomer({
        name: customer.name.trim(),
        cpfCnpj: cleanCpf,
        email: customer.email.trim(),
        phone: cleanPhone,
        postalCode: cleanCep,
        address: addr.street.trim(),
        addressNumber: addr.number.trim(),
        complement: addr.complement?.trim(),
        province: addr.neighborhood?.trim(),
        externalReference: orderId,
      });
      if (asaasCustomer?.id) {
        asaasCustomerId = asaasCustomer.id;
      }
    }
  } catch (err) {
    // Não bloqueia a criação do pedido caso o Asaas falhe ou estejamos usando PagueZy
    console.warn('[OrderService] Aviso ao cadastrar cliente no Asaas (ignorado em favor da PagueZy):', err.message);
  }

  // 6. Persistência do pedido
  const order = await ordersRepository.create({
    id: orderId,
    orderToken,
    asaasCustomerId,
    status: 'PENDING',
    paymentMethod: null,
    subtotalCents,
    shippingCents,
    totalCents,
    items: recalculatedItems,
    customer: {
      name: customer.name.trim(),
      email: customer.email.trim().toLowerCase(),
      cpfCnpj: cleanCpf,
      phone: cleanPhone,
    },
    shippingAddress: {
      postalCode: cleanCep,
      street: addr.street.trim(),
      number: addr.number.trim(),
      complement: addr.complement?.trim() || '',
      neighborhood: addr.neighborhood?.trim() || '',
      city: addr.city.trim(),
      state: addr.state.trim().toUpperCase(),
    },
  });

  return order;
}
