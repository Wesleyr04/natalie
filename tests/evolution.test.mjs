import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, CATEGORIES, ALL_CATEGORY_ID } from '../js/data/products.js';
import { calculateShipping, sanitizeCep, maskCep, validateCep } from '../js/domain/shippingService.js';
import { filterProducts } from '../js/domain/catalog.js';
import { normalizeText } from '../js/domain/validation.js';

test('catálogo saneado: sem produtos ou termos de iluminação/LED/pisca-pisca', () => {
  const prohibitedTerms = ['iluminação', 'iluminacao', 'pisca', 'led', 'fio de fada'];
  const allCategoryIds = CATEGORIES.map((c) => c.id);

  assert.equal(allCategoryIds.includes('iluminacao'), false, 'Categoria iluminacao não deve existir');

  for (const product of PRODUCTS) {
    const text = normalizeText(`${product.name} ${product.description} ${product.category}`);
    for (const term of prohibitedTerms) {
      assert.equal(
        text.includes(term),
        false,
        `Produto ${product.id} contém termo proibido "${term}": ${product.name}`
      );
    }
  }
});

test('catálogo contém apenas as 3 categorias reais com produtos cadastrados', () => {
  const expectedCategories = ['todos', 'arvores', 'enfeites', 'mesa-posta'];
  assert.deepEqual(CATEGORIES.map((c) => c.id), expectedCategories);

  // Cada categoria possui pelo menos um produto ativo
  for (const catId of ['arvores', 'enfeites', 'mesa-posta']) {
    const prods = PRODUCTS.filter((p) => p.category === catId);
    assert.ok(prods.length > 0, `Categoria ${catId} deve possuir produtos`);
  }
});

test('campos opcionais de produtos possuem apenas dados reais', () => {
  for (const p of PRODUCTS) {
    if (p.dimensions !== undefined) {
      assert.equal(typeof p.dimensions, 'string');
      assert.ok(p.dimensions.trim().length > 0);
    }
    if (p.materials !== undefined) {
      assert.equal(typeof p.materials, 'string');
      assert.ok(p.materials.trim().length > 0);
    }
    if (p.colors !== undefined) {
      assert.equal(typeof p.colors, 'string');
      assert.ok(p.colors.trim().length > 0);
    }
    if (p.secondaryImages !== undefined) {
      assert.ok(Array.isArray(p.secondaryImages));
      assert.ok(p.secondaryImages.length > 0);
    }
  }
});

test('shippingService: regra comercial de frete grátis (R$ 0,00) após consulta', () => {
  const ceps = ['01310100', '20040002', '30130010', '40020000', '70040010', '90010000'];

  for (const cep of ceps) {
    const res = calculateShipping(cep, [], { number: '123', complement: 'Bloco B' });
    assert.equal(res.isValid, true, `CEP ${cep} deve ser válido`);
    assert.equal(res.options.length, 1);
    assert.equal(res.options[0].priceCents, 0, 'O frete para CEP válido deve ser R$ 0,00');
    assert.equal(res.options[0].priceFormatted, 'Grátis');
    assert.equal(res.isSimulated, true);
    assert.equal(res.addressDetails.number, '123');
    assert.equal(res.addressDetails.complement, 'Bloco B');
  }
});

test('shippingService: validação e tratamento de erros de CEP', () => {
  assert.equal(calculateShipping('').isValid, false);
  assert.equal(calculateShipping('abc').isValid, false);
  assert.equal(calculateShipping('12345').isValid, false);
  assert.equal(calculateShipping('00000000').isValid, false);
  assert.equal(calculateShipping('99999999').isValid, false);

  const res = calculateShipping('123');
  assert.equal(res.isValid, false);
  assert.ok(res.error.length > 0);
  assert.deepEqual(res.options, []);
});
