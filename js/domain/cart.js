/**
 * Regras do carrinho — funções PURAS e IMUTÁVEIS.
 *
 * O carrinho guarda apenas { productId, quantity }. Preços NUNCA são
 * armazenados no carrinho: são sempre obtidos do catálogo no momento do
 * cálculo, evitando confiar em valores persistidos no navegador.
 */
import { effectivePriceCents } from './money.js';
import { clampInt } from './validation.js';

/** @typedef {{ productId: string, quantity: number }} CartItem */

/**
 * @param {ReadonlyArray<CartItem>} items
 * @param {string} productId
 * @param {number} amount
 * @param {{ maxQuantity: number, maxLines: number }} limits
 * @returns {{ items: ReadonlyArray<CartItem>, status: 'added'|'limit'|'full' }}
 */
export function addItem(items, productId, amount, limits) {
  const qty = clampInt(amount, 1, limits.maxQuantity);
  const existing = items.find((i) => i.productId === productId);

  if (existing) {
    if (existing.quantity >= limits.maxQuantity) return { items, status: 'limit' };
    const quantity = Math.min(limits.maxQuantity, existing.quantity + qty);
    return {
      items: Object.freeze(items.map((i) => (i.productId === productId ? Object.freeze({ productId, quantity }) : i))),
      status: 'added',
    };
  }

  if (items.length >= limits.maxLines) return { items, status: 'full' };
  return { items: Object.freeze([...items, Object.freeze({ productId, quantity: qty })]), status: 'added' };
}

/**
 * @param {ReadonlyArray<CartItem>} items
 * @param {string} productId
 */
export function removeItem(items, productId) {
  if (!items.some((i) => i.productId === productId)) return items;
  return Object.freeze(items.filter((i) => i.productId !== productId));
}

/**
 * Define a quantidade de um item. Quantidade < 1 remove o item.
 * @param {ReadonlyArray<CartItem>} items
 * @param {string} productId
 * @param {number} quantity
 * @param {number} maxQuantity
 */
export function setQuantity(items, productId, quantity, maxQuantity) {
  if (!Number.isFinite(quantity)) return items;
  if (quantity < 1) return removeItem(items, productId);
  const q = clampInt(quantity, 1, maxQuantity);
  let changed = false;
  const next = items.map((i) => {
    if (i.productId !== productId || i.quantity === q) return i;
    changed = true;
    return Object.freeze({ productId, quantity: q });
  });
  return changed ? Object.freeze(next) : items;
}

/** @param {ReadonlyArray<CartItem>} items */
export function countItems(items) {
  return items.reduce((sum, i) => sum + i.quantity, 0);
}

/**
 * Calcula linhas e totais do carrinho a partir do catálogo.
 * Itens cujo produto não existe mais são descartados; itens indisponíveis
 * ficam marcados e não entram no total.
 *
 * @param {ReadonlyArray<CartItem>} items
 * @param {ReadonlyMap<string, import('../data/products.js').Product>} catalog
 * @param {number|null} shippingCents
 */
export function computeTotals(items, catalog, shippingCents = null) {
  const lines = [];
  let originalSubtotalCents = 0;
  let subtotalCents = 0;
  let savingsCents = 0;
  let hasUnavailable = false;

  for (const item of items) {
    const product = catalog.get(item.productId);
    if (!product) continue;
    const hasConfirmedPrice = Number.isFinite(product.priceCents) && product.priceCents > 0;
    const available = product.available === true && hasConfirmedPrice;
    const unitCents = hasConfirmedPrice ? effectivePriceCents(product) : 0;
    const lineCents = unitCents * item.quantity;
    const originalLineCents = (product.priceCents ?? 0) * item.quantity;
    if (available) {
      originalSubtotalCents += originalLineCents;
      subtotalCents += lineCents;
      savingsCents += (product.priceCents - unitCents) * item.quantity;
    } else {
      hasUnavailable = true;
    }
    lines.push(Object.freeze({ product, quantity: item.quantity, unitCents, lineCents, available }));
  }

  const shipping = Number.isInteger(shippingCents) && shippingCents >= 0 ? shippingCents : null;
  return Object.freeze({
    lines: Object.freeze(lines),
    originalSubtotalCents,
    subtotalCents,
    savingsCents,
    shippingCents: shipping,
    totalCents: subtotalCents + (shipping ?? 0),
    hasUnavailable,
  });
}

/**
 * Gera uma assinatura determinística do conteúdo do carrinho.
 * Usada como base para chave de idempotência do rascunho de pedido.
 * @param {ReadonlyArray<CartItem>} items
 */
export function cartSignature(items) {
  return [...items]
    .sort((a, b) => a.productId.localeCompare(b.productId))
    .map((i) => `${i.productId}x${i.quantity}`)
    .join('|');
}

