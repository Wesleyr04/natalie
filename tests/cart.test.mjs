import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addItem, removeItem, setQuantity, countItems, computeTotals, cartSignature } from '../js/domain/cart.js';
import { formatBRL, effectivePriceCents, discountPercent, computeInstallments } from '../js/domain/money.js';
import { PRODUCTS } from '../js/data/products.js';
import { indexById } from '../js/domain/catalog.js';

const limits = { maxQuantity: 10, maxLines: 3 };
const catalog = indexById(PRODUCTS);

test('addItem adiciona, soma e respeita limites', () => {
  let r = addItem([], 'a', 1, limits);
  assert.equal(r.status, 'added');
  assert.deepEqual(r.items, [{ productId: 'a', quantity: 1 }]);
  r = addItem(r.items, 'a', 4, limits);
  assert.equal(r.items[0].quantity, 5);
  r = addItem(r.items, 'a', 50, limits);
  assert.equal(r.items[0].quantity, 10, 'limita ao máximo');
  const limited = addItem(r.items, 'a', 1, limits);
  assert.equal(limited.status, 'limit');
  assert.equal(limited.items, r.items, 'não cria novo array quando nada muda');
});

test('addItem respeita número máximo de linhas', () => {
  let items = [];
  for (const id of ['a', 'b', 'c']) items = addItem(items, id, 1, limits).items;
  const r = addItem(items, 'd', 1, limits);
  assert.equal(r.status, 'full');
  assert.equal(r.items.length, 3);
});

test('funções do carrinho são imutáveis', () => {
  const original = Object.freeze([Object.freeze({ productId: 'a', quantity: 2 })]);
  const next = setQuantity(original, 'a', 3, 10);
  assert.notEqual(next, original);
  assert.equal(original[0].quantity, 2);
  assert.equal(setQuantity(original, 'a', 2, 10), original, 'mesma quantidade → mesma referência');
});

test('setQuantity remove com zero e limita valores altos', () => {
  const items = [{ productId: 'a', quantity: 2 }];
  assert.deepEqual(setQuantity(items, 'a', 0, 10), []);
  assert.equal(setQuantity(items, 'a', 99, 10)[0].quantity, 10);
  assert.equal(setQuantity(items, 'a', Number.NaN, 10), items);
});

test('removeItem e countItems', () => {
  const items = [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 3 }];
  assert.equal(countItems(items), 5);
  assert.deepEqual(removeItem(items, 'a'), [{ productId: 'b', quantity: 3 }]);
  assert.equal(removeItem(items, 'x'), items);
});

test('computeTotals usa preço do catálogo, ignora inexistentes e indisponíveis', () => {
  const promo = { ...PRODUCTS[0], id: 'fixture-promo', priceCents: 12000, promoCents: 9490, available: true };
  const unavailable = { ...PRODUCTS[1], id: 'fixture-unavail', available: false };
  const testCatalog = indexById([...PRODUCTS, promo, unavailable]);
  const items = [
    { productId: promo.id, quantity: 2 },
    { productId: unavailable.id, quantity: 1 },
    { productId: 'nao-existe', quantity: 5 },
  ];
  const t = computeTotals(items, testCatalog, 1990);
  assert.equal(t.lines.length, 2);
  assert.equal(t.subtotalCents, promo.promoCents * 2);
  assert.equal(t.savingsCents, (promo.priceCents - promo.promoCents) * 2);
  assert.equal(t.totalCents, promo.promoCents * 2 + 1990);
  assert.equal(t.hasUnavailable, true);
});

test('computeTotals sem frete válido', () => {
  const p = PRODUCTS[0];
  const t = computeTotals([{ productId: p.id, quantity: 1 }], catalog, -5);
  assert.equal(t.shippingCents, null);
  assert.equal(t.totalCents, t.subtotalCents);
});

test('cartSignature é independente da ordem', () => {
  const a = [{ productId: 'x', quantity: 1 }, { productId: 'y', quantity: 2 }];
  const b = [{ productId: 'y', quantity: 2 }, { productId: 'x', quantity: 1 }];
  assert.equal(cartSignature(a), cartSignature(b));
  assert.notEqual(cartSignature(a), cartSignature([{ productId: 'x', quantity: 2 }]));
});

test('money: preço efetivo, desconto e formatação', () => {
  assert.equal(effectivePriceCents({ priceCents: 1000, promoCents: 800 }), 800);
  assert.equal(effectivePriceCents({ priceCents: 1000, promoCents: 1200 }), 1000, 'promo maior é ignorada');
  assert.equal(effectivePriceCents({ priceCents: 1000, promoCents: null }), 1000);
  assert.equal(discountPercent({ priceCents: 1000, promoCents: 750 }), 25);
  assert.equal(discountPercent({ priceCents: 1000, promoCents: null }), 0);
  assert.match(formatBRL(123456), /R\$\s?1\.234,56/);
  assert.match(formatBRL(Number.NaN), /R\$\s?0,00/);
});

test('money: parcelamento demonstrativo', () => {
  const rules = { maxInstallments: 6, minInstallmentCents: 5000 };
  assert.equal(computeInstallments(4000, rules), null, 'abaixo de 2 parcelas mínimas');
  assert.deepEqual(computeInstallments(12000, rules), { count: 2, valueCents: 6000 });
  const big = computeInstallments(74990, rules);
  assert.equal(big.count, 6);
  assert.ok(big.valueCents * big.count >= 74990, 'nunca subestima o total');
});

