import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, CATEGORIES, ALL_CATEGORY_ID } from '../js/data/products.js';
import { calculateShipping, sanitizeCep, maskCep, validateCep } from '../js/domain/shippingService.js';
import { filterProducts } from '../js/domain/catalog.js';
import { normalizeText } from '../js/domain/validation.js';

test('catálogo oficial atualizado: refscatalogo com árvores, guirlandas, iluminação e enfeites', () => {
  const allCategoryIds = CATEGORIES.map((c) => c.id);

  assert.ok(allCategoryIds.includes('iluminacao'), 'Categoria iluminacao deve existir');
  assert.ok(allCategoryIds.includes('guirlandas'), 'Categoria guirlandas deve existir');
  assert.ok(allCategoryIds.includes('arvores'), 'Categoria arvores deve existir');
  assert.ok(allCategoryIds.includes('enfeites'), 'Categoria enfeites deve existir');

  // Verifica que os produtos de iluminação LED do refscatalogo estão presentes
  const leds = PRODUCTS.filter((p) => p.category === 'iluminacao');
  assert.equal(leds.length, 3, 'Devem existir 3 produtos de iluminação LED');

  for (const product of PRODUCTS) {
    assert.ok(product.imageId.startsWith('/assets/catalogo/'), `Imagem principal do produto ${product.id} deve ser de assets/catalogo/`);
  }
});

test('catálogo contém apenas as 4 categorias reais com produtos cadastrados', () => {
  const expectedCategories = ['todos', 'arvores', 'guirlandas', 'iluminacao', 'enfeites'];
  assert.deepEqual(CATEGORIES.map((c) => c.id), expectedCategories);

  // Cada categoria possui produtos cadastrados no catálogo
  for (const catId of ['arvores', 'guirlandas', 'iluminacao', 'enfeites']) {
    const prods = PRODUCTS.filter((p) => p.category === catId);
    assert.ok(prods.length > 0, `Categoria ${catId} deve possuir produtos cadastrados`);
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

test('hotfix: produtos possuem overview completo e ficha técnica baseada em dados confirmados', () => {
  for (const p of PRODUCTS) {
    assert.ok(p.overview && p.overview.length > 50, `Produto ${p.id} deve ter overview detalhado`);
    assert.ok(p.packageContents && p.packageContents.length > 10, `Produto ${p.id} deve ter conteúdo da embalagem`);
    assert.ok(p.usageRecommendations && p.usageRecommendations.length > 10, `Produto ${p.id} deve ter recomendações de uso`);
    assert.ok(Array.isArray(p.secondaryImages), `Produto ${p.id} deve ter array de imagens secundárias`);
  }
});

test('auditoria de integridade visual: imagens secundárias representam exclusivamente o mesmo produto', () => {
  // Cada um dos 9 produtos possui exatamente 3 imagens (1 principal e 2 secundárias)
  for (const p of PRODUCTS) {
    assert.ok(Array.isArray(p.secondaryImages), `Produto ${p.id} deve ter secondaryImages`);
    assert.equal(p.secondaryImages.length, 2, `Produto ${p.id} deve ter exatamente 2 imagens secundárias (total 3 imagens)`);
  }

  // Gnomos utilizam exclusivamente foto de gnomos
  const gnomos = PRODUCTS.find((p) => p.id === 'dec-gnomos-par');
  assert.ok(gnomos.imageId.includes('gnomos'));
  assert.ok(gnomos.secondaryImages.every((img) => img.includes('gnomos')));

  // Papai Noel utiliza exclusivamente imagens de Papai Noel
  const papaiNoel = PRODUCTS.find((p) => p.id === 'dec-papainoel-escada');
  assert.ok(papaiNoel.imageId.includes('papainoel'));
  assert.ok(papaiNoel.secondaryImages.every((img) => img.includes('papainoel')));

  // Guirlandas não compartilham imagens entre si
  const guirSimples = PRODUCTS.find((p) => p.id === 'guir-verde-tradicional');
  const guirLuxo = PRODUCTS.find((p) => p.id === 'guir-luxo-dourada');
  assert.ok(guirSimples.imageId.includes('guir-verde'));
  assert.ok(guirSimples.secondaryImages.every((img) => img.includes('guir-verde')));
  assert.ok(guirLuxo.imageId.includes('guir-luxo'));
  assert.ok(guirLuxo.secondaryImages.every((img) => img.includes('guir-luxo')));

  // Árvores de 1,80 m e 2,10 m utilizam imagens correspondentes às respectivas versões
  const arv180 = PRODUCTS.find((p) => p.id === 'arv-pinheiro-180');
  const arv210 = PRODUCTS.find((p) => p.id === 'arv-pinheiro-210');
  assert.ok(arv180.imageId.includes('arv-180'));
  assert.ok(arv180.secondaryImages.every((img) => img.includes('arv-180')));
  assert.ok(arv210.imageId.includes('arv-210'));
  assert.ok(arv210.secondaryImages.every((img) => img.includes('arv-210')));

  // Cordões LED utilizam apenas imagens que representam o mesmo produto
  const led20 = PRODUCTS.find((p) => p.id === 'led-200-quente-20m');
  const led50 = PRODUCTS.find((p) => p.id === 'led-500-branco-50m');
  const led100 = PRODUCTS.find((p) => p.id === 'led-800-multicor-100m');
  assert.ok(led20.imageId.includes('led-quente'));
  assert.ok(led20.secondaryImages.every((img) => img.includes('led-quente')));
  assert.ok(led50.imageId.includes('led-branco'));
  assert.ok(led50.secondaryImages.every((img) => img.includes('led-branco')));
  assert.ok(led100.imageId.includes('led-multicor'));
  assert.ok(led100.secondaryImages.every((img) => img.includes('led-multicor')));
});

test('auditoria de integridade comercial: distinção entre estoque, confirmação de preço e compra', () => {
  // Apenas as árvores possuem preços confirmados por dados comerciais preexistentes e estão liberadas para compra
  const confirmed = PRODUCTS.filter((p) => p.priceStatus === 'CONFIRMED');
  assert.deepEqual(confirmed.map((p) => p.id), ['arv-pinheiro-180', 'arv-pinheiro-210']);
  assert.ok(confirmed.every((p) => p.available === true && p.priceCents > 0));

  // Produtos pendentes possuem priceCents null e não permitem compra por valor nulo
  const pending = PRODUCTS.filter((p) => p.priceStatus === 'PENDING');
  assert.equal(pending.length, 7);
  assert.ok(pending.every((p) => p.priceCents === null && p.promoCents === null));

  // Preço pendente não é confundido com falta de estoque: produtos disponíveis mantêm available: true
  const inStockPending = pending.filter((p) => p.available === true);
  assert.equal(inStockPending.length, 6, '6 produtos estão disponíveis no catálogo sob consulta');

  // Produto efetivamente esgotado
  const outOfStock = pending.filter((p) => p.available === false);
  assert.equal(outOfStock.length, 1);
  assert.equal(outOfStock[0].id, 'dec-papainoel-escada');
});

test('hotfix: normalização e busca inteligente em múltiplos campos', () => {
  // Busca por termo acentuado encontra produto
  const r1 = filterProducts(PRODUCTS, { category: 'todos', query: 'árvore tradicional' }, 'todos');
  assert.ok(r1.some((p) => p.id === 'arv-pinheiro-180'));

  // Busca por material ou dimensão
  const r2 = filterProducts(PRODUCTS, { category: 'todos', query: 'ferro' }, 'todos');
  assert.ok(r2.length > 0);

  // Busca ignorando hífens e maiúsculas
  const r3 = filterProducts(PRODUCTS, { category: 'todos', query: 'pé-direito' }, 'todos');
  assert.ok(r3.some((p) => p.id === 'arv-pinheiro-210'));

  // Busca por termo de iluminação LED e guirlanda
  const r4 = filterProducts(PRODUCTS, { category: 'todos', query: 'ip44' }, 'todos');
  assert.ok(r4.some((p) => p.id === 'led-800-multicor-100m'));

  const r5 = filterProducts(PRODUCTS, { category: 'todos', query: 'lanterna' }, 'todos');
  assert.ok(r5.some((p) => p.id === 'guir-luxo-dourada'));
});
