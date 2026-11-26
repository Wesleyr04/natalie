import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getNextChristmas, getChristmasCountdown } from '../js/domain/countdown.js';
import { sanitizeCep, maskCep, validateCep, simulateShipping, calculateShipping } from '../js/domain/shipping.js';
import { filterProducts, resolveCategory } from '../js/domain/catalog.js';
import { parseQuantity, sanitizeSearchQuery, normalizeText } from '../js/domain/validation.js';
import { PRODUCTS, CATEGORIES, ALL_CATEGORY_ID } from '../js/data/products.js';
import { createStore } from '../js/state/store.js';
import { createReducer, createInitialState, ActionTypes, selectShippingCents } from '../js/state/reducer.js';

test('contagem: antes do Natal no mesmo ano', () => {
  const now = new Date(2026, 10, 16, 13, 30, 0);
  assert.deepEqual(getNextChristmas(now), new Date(2026, 11, 25));
  const c = getChristmasCountdown(now);
  assert.equal(c.isChristmas, false);
  assert.equal(c.days, 38);
  assert.equal(c.hours, 10);
  assert.equal(c.minutes, 30);
});

test('contagem: no dia de Natal e virada de ano', () => {
  assert.equal(getChristmasCountdown(new Date(2026, 11, 25, 10)).isChristmas, true);
  assert.deepEqual(getNextChristmas(new Date(2026, 11, 26, 0, 0, 1)), new Date(2027, 11, 25));
  assert.deepEqual(getNextChristmas(new Date(2026, 11, 31, 23, 59)), new Date(2027, 11, 25));
  const lastSecond = getChristmasCountdown(new Date(2026, 11, 24, 23, 59, 59));
  assert.deepEqual([lastSecond.days, lastSecond.hours, lastSecond.minutes, lastSecond.seconds], [0, 0, 0, 1]);
});

test('CEP: máscara, sanitização e validação', () => {
  assert.equal(sanitizeCep('01310-100abc'), '01310100');
  assert.equal(maskCep('01310100'), '01310-100');
  assert.equal(maskCep('0131'), '0131');
  assert.equal(validateCep('01310-100').valid, true);
  assert.equal(validateCep('1234').valid, false);
  assert.equal(validateCep('').valid, false);
  assert.equal(validateCep('00000-000').valid, false);
  assert.equal(validateCep('<script>').valid, false);
});

test('frete simulado é identificado e determinístico', () => {
  const a = calculateShipping('01310100', [], { number: '100', complement: 'Apto 12' });
  const b = calculateShipping('01310100');
  assert.equal(a.isValid, true);
  assert.equal(a.isSimulated, true);
  assert.equal(a.cep, '01310-100');
  assert.equal(a.addressDetails.number, '100');
  assert.equal(a.addressDetails.complement, 'Apto 12');
  assert.equal(a.options.length, 1);
  assert.equal(a.options[0].priceCents, 0, 'Regra comercial: Frete Grátis após consulta de CEP válido');
  assert.equal(a.options[0].priceFormatted, 'Grátis');
  assert.deepEqual(a.options[0].estimatedDays, [2, 4]);

  const invalid = calculateShipping('1234');
  assert.equal(invalid.isValid, false);
  assert.ok(invalid.error);
});

test('filtros por categoria e busca sem acentos', () => {
  const all = filterProducts(PRODUCTS, { category: ALL_CATEGORY_ID, query: '' }, ALL_CATEGORY_ID);
  assert.equal(all.length, PRODUCTS.length);
  const enf = filterProducts(PRODUCTS, { category: 'enfeites', query: '' }, ALL_CATEGORY_ID);
  assert.ok(enf.length > 0 && enf.every((p) => p.category === 'enfeites'));
  const busca = filterProducts(PRODUCTS, { category: ALL_CATEGORY_ID, query: 'ARVORE' }, ALL_CATEGORY_ID);
  assert.ok(busca.length >= 2 && busca.every((p) => normalizeText(`${p.name} ${p.description} ${p.overview ?? ''}`).includes('arvore')));
  assert.equal(filterProducts(PRODUCTS, { category: 'mesa-posta', query: 'luz' }, ALL_CATEGORY_ID).length, 0);
  assert.equal(resolveCategory('invalida', CATEGORIES, ALL_CATEGORY_ID), ALL_CATEGORY_ID);
  assert.equal(resolveCategory('arvores', CATEGORIES, ALL_CATEGORY_ID), 'arvores');
});

test('todas as categorias de produtos existem', () => {
  const ids = new Set(CATEGORIES.map((c) => c.id));
  for (const p of PRODUCTS) assert.ok(ids.has(p.category), p.id);
  assert.equal(new Set(PRODUCTS.map((p) => p.id)).size, PRODUCTS.length, 'ids únicos');
});

test('validação de quantidade e busca', () => {
  assert.equal(parseQuantity('3', 1, 10), 3);
  assert.equal(parseQuantity(' 3 ', 1, 10), 3);
  assert.equal(parseQuantity('3.5', 1, 10), null);
  assert.equal(parseQuantity('-1', 1, 10), null);
  assert.equal(parseQuantity('11', 1, 10), null);
  assert.equal(parseQuantity('abc', 1, 10), null);
  assert.equal(parseQuantity({}, 1, 10), null);
  assert.equal(sanitizeSearchQuery('<img src=x onerror=alert(1)>', 60), 'img src=x onerror=alert(1)');
  assert.equal(sanitizeSearchQuery('a'.repeat(100), 60).length, 60);
  assert.equal(sanitizeSearchQuery(42, 60), '');
});

test('store ignora ações duplicadas pelo requestId (idempotência)', () => {
  const limits = { maxQuantity: 10, maxLines: 50 };
  const store = createStore(createReducer(limits), createInitialState({ cart: [], category: ALL_CATEGORY_ID }));
  const id = PRODUCTS[0].id;
  assert.equal(store.dispatch({ type: ActionTypes.CART_ADD, productId: id, requestId: 'r1' }), true);
  assert.equal(store.dispatch({ type: ActionTypes.CART_ADD, productId: id, requestId: 'r1' }), false);
  assert.equal(store.getState().cart[0].quantity, 1);
  store.dispatch({ type: ActionTypes.CART_ADD, productId: id, requestId: 'r2' });
  assert.equal(store.getState().cart[0].quantity, 2);
});

test('reducer de frete seleciona e limpa opções', () => {
  const limits = { maxQuantity: 10, maxLines: 50 };
  const reducer = createReducer(limits);
  let s = createInitialState({ cart: [], category: ALL_CATEGORY_ID });
  const result = simulateShipping('30130010');
  s = reducer(s, { type: ActionTypes.SHIPPING_RESULT, result });
  assert.equal(selectShippingCents(s), 0);
  assert.equal(s.shipping.selectedId, result.options[0].id);
  const same = reducer(s, { type: ActionTypes.SHIPPING_SELECT, optionId: 'inexistente' });
  assert.equal(same, s);
  s = reducer(s, { type: ActionTypes.SHIPPING_CLEAR });
  assert.equal(selectShippingCents(s), null);
});

