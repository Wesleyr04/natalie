import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSafeStorage } from '../js/persistence/safeStorage.js';
import { createCartRepository, parseCartPayload } from '../js/persistence/cartRepository.js';
import { createThemeRepository } from '../js/persistence/themeRepository.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    dump: () => Object.fromEntries(data),
  };
}

const KEY = 'cart';
const limits = { maxQuantity: 10, maxLines: 5 };
const exists = (id) => ['arv-a', 'arv-b'].includes(id);

test('carrega carrinho válido', () => {
  const mem = memoryStorage({ [KEY]: JSON.stringify({ version: 1, items: [{ productId: 'arv-a', quantity: 2 }] }) });
  const repo = createCartRepository(createSafeStorage(mem), KEY, exists, limits);
  const r = repo.load();
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.items, [{ productId: 'arv-a', quantity: 2 }]);
});

test('JSON corrompido é descartado com segurança', () => {
  const mem = memoryStorage({ [KEY]: '{not json' });
  const repo = createCartRepository(createSafeStorage(mem), KEY, exists, limits);
  const r = repo.load();
  assert.equal(r.status, 'corrupted');
  assert.deepEqual(r.items, []);
  assert.equal(mem.getItem(KEY), null, 'remove o valor inválido');
});

test('estrutura ou versão inválida', () => {
  for (const bad of [[], 'x', 42, null, { version: 2, items: [] }, { version: 1, items: 'no' }]) {
    assert.equal(parseCartPayload(bad, exists, limits), null);
  }
});

test('sanitiza itens inválidos, duplicados e quantidades excessivas', () => {
  const payload = {
    version: 1,
    items: [
      { productId: 'arv-a', quantity: 3 },
      { productId: 'arv-a', quantity: 9 },
      { productId: 'desconhecido', quantity: 1 },
      { productId: '<script>', quantity: 1 },
      { productId: 'arv-b', quantity: 1.5 },
      { productId: 'arv-b', quantity: -1 },
      { productId: 'arv-b', quantity: '2' },
      null,
      { productId: 'arv-b', quantity: 1, price: 1 },
    ],
  };
  const r = parseCartPayload(payload, exists, limits);
  assert.equal(r.sanitized, true);
  assert.deepEqual(r.items, [
    { productId: 'arv-a', quantity: 10 },
    { productId: 'arv-b', quantity: 1 },
  ]);
  assert.equal('price' in r.items[1], false, 'campos extras (ex.: preço) são ignorados');
});

test('payload gigante é rejeitado', () => {
  const mem = memoryStorage({ [KEY]: 'x'.repeat(30000) });
  const repo = createCartRepository(createSafeStorage(mem), KEY, exists, limits);
  assert.equal(repo.load().status, 'corrupted');
});

test('save grava apenas id e quantidade', () => {
  const mem = memoryStorage();
  const repo = createCartRepository(createSafeStorage(mem), KEY, exists, limits);
  assert.equal(repo.save([{ productId: 'arv-a', quantity: 2, extra: 'x' }]), true);
  assert.deepEqual(JSON.parse(mem.getItem(KEY)), { version: 1, items: [{ productId: 'arv-a', quantity: 2 }] });
});

test('storage indisponível ou com erro não quebra a aplicação', () => {
  const none = createSafeStorage(null);
  assert.equal(none.read('k'), null);
  assert.equal(none.write('k', 'v'), false);
  const throwing = createSafeStorage({
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
    removeItem() { throw new Error('blocked'); },
  });
  assert.equal(throwing.read('k'), null);
  assert.equal(throwing.write('k', 'v'), false);
  assert.doesNotThrow(() => throwing.remove('k'));
});

test('tema aceita apenas valores conhecidos', () => {
  const mem = memoryStorage({ theme: 'roxo' });
  const repo = createThemeRepository(createSafeStorage(mem), 'theme');
  assert.equal(repo.load(), null);
  repo.save('dark');
  assert.equal(repo.load(), 'dark');
  repo.save(/** @type {any} */ ('<x>'));
  assert.equal(repo.load(), 'dark');
});

