/**
 * Vitrine: chips de filtro, cards de produto e botão "Adicionar à Sacola".
 *
 * Integração com o Modal de Detalhes do Produto (PDP):
 * - Clicar no card (imagem, título, etc.) ou no botão "Ver detalhes" abre o PDP.
 * - Clicar em "Adicionar à Sacola" adiciona direto à sacola sem abrir o modal.
 */
import { qs, cloneTemplate, field, setText } from './dom.js';
import { formatBRL, effectivePriceCents, discountPercent, computeInstallments } from '../domain/money.js';
import { unsplashUrl } from '../data/products.js';
import { createRequestId } from '../state/store.js';

const IMG_SIZES = '(min-width: 1100px) 25vw, (min-width: 560px) 50vw, 100vw';
const IMG_WIDTHS = [480, 720, 960, 1200];

/**
 * @param {HTMLElement} el
 * @param {string} hiddenPrefix
 * @param {string} text
 */
function setTextWithSrPrefix(el, hiddenPrefix, text) {
  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = hiddenPrefix;
  el.replaceChildren(sr, document.createTextNode(text));
}

/**
 * @param {import('../data/products.js').Product} product
 * @param {string} categoryLabel
 * @param {{ maxInstallments: number, minInstallmentCents: number }} installmentRules
 */
function createCard(product, categoryLabel, installmentRules) {
  const li = cloneTemplate('tpl-product-card');
  li.dataset.productId = product.id;

  const img = /** @type {HTMLImageElement} */ (qs('img', li));
  img.src = unsplashUrl(product.imageId, 720, 540);
  img.srcset = IMG_WIDTHS.map((w) => `${unsplashUrl(product.imageId, w, Math.round(w * 0.75))} ${w}w`).join(', ');
  img.sizes = IMG_SIZES;
  img.alt = product.imageAlt;
  img.addEventListener('error', () => {
    img.removeAttribute('srcset');
    img.alt = `${product.imageAlt} (imagem indisponível)`;
    img.classList.add('is-broken');
  }, { once: true });

  setText(field(li, 'category'), categoryLabel);
  setText(field(li, 'name'), product.name);
  setText(field(li, 'description'), product.description);

  const price = effectivePriceCents(product);
  const discount = discountPercent(product);
  const priceEl = field(li, 'price');
  if (discount > 0) {
    const old = field(li, 'old-price');
    setTextWithSrPrefix(old, 'Preço original: ', formatBRL(product.priceCents));
    old.hidden = false;
    const badge = field(li, 'discount');
    setText(badge, `-${discount}%`);
    badge.hidden = false;
    setTextWithSrPrefix(priceEl, 'Preço promocional: ', formatBRL(price));
  } else {
    setTextWithSrPrefix(priceEl, 'Preço: ', formatBRL(price));
  }

  const inst = computeInstallments(price, installmentRules);
  setText(field(li, 'installments'), inst ? `ou ${inst.count}x de ${formatBRL(inst.valueCents)} (demonstrativo)` : 'Pagamento à vista (demonstrativo)');

  const btn = /** @type {HTMLButtonElement} */ (qs('[data-action="add-to-cart"]', li));
  btn.setAttribute('aria-label', `Adicionar ${product.name} à sacola`);
  if (!product.available) {
    li.classList.add('is-unavailable');
    field(li, 'unavailable').hidden = false;
    btn.disabled = true;
    setText(qs('.btn__label', btn), 'Indisponível');
    btn.setAttribute('aria-label', `${product.name} indisponível no momento`);
  }
  return li;
}

/**
 * @param {{
 *   products: ReadonlyArray<import('../data/products.js').Product>,
 *   categories: ReadonlyArray<{ id: string, label: string }>,
 *   installmentRules: { maxInstallments: number, minInstallmentCents: number },
 *   lockMs: number,
 *   onAdd: (productId: string, requestId: string) => 'added'|'limit'|'full'|'duplicate'|'unavailable',
 *   onOpenProduct: (product: import('../data/products.js').Product) => void,
 *   onCategory: (categoryId: string) => void,
 *   onClearFilters: () => void,
 * }} options
 */
export function initProductGrid(options) {
  const { products, categories, installmentRules, lockMs, onAdd, onOpenProduct, onCategory, onClearFilters } = options;
  const grid = qs('[data-product-grid]');
  const filtersEl = qs('[data-filters]');
  const status = qs('[data-results-status]');
  const empty = qs('[data-products-empty]');
  const emptyText = qs('[data-products-empty-text]');

  const categoryLabel = new Map(categories.map((c) => [c.id, c.label]));
  const productsById = new Map(products.map((p) => [p.id, p]));

  // ----- Chips -----
  /** @type {Map<string, HTMLButtonElement>} */
  const chips = new Map();
  for (const c of categories) {
    const chip = /** @type {HTMLButtonElement} */ (cloneTemplate('tpl-filter'));
    chip.dataset.category = c.id;
    setText(chip, c.label);
    chip.addEventListener('click', () => onCategory(c.id));
    chips.set(c.id, chip);
    filtersEl.append(chip);
  }

  // ----- Cards -----
  /** @type {Map<string, HTMLElement>} */
  const cards = new Map();
  const fragment = document.createDocumentFragment();
  for (const p of products) {
    const card = createCard(p, categoryLabel.get(p.category) ?? p.category, installmentRules);
    cards.set(p.id, card);
    fragment.append(card);
  }
  grid.append(fragment);

  // ----- Delegação de eventos no grid -----
  grid.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);

    // 1. Clique no botão de adicionar à sacola
    const addBtn = /** @type {HTMLElement|null} */ (target.closest('[data-action="add-to-cart"]'));
    if (addBtn) {
      if (addBtn.hasAttribute('disabled') || addBtn.getAttribute('aria-disabled') === 'true') return;
      const card = addBtn.closest('[data-product-id]');
      const productId = /** @type {HTMLElement|null} */ (card)?.dataset.productId;
      if (!productId) return;

      const label = qs('.btn__label', addBtn);
      const original = label.textContent;
      const requestId = createRequestId();
      addBtn.setAttribute('aria-disabled', 'true');
      addBtn.classList.add('is-loading');
      setText(label, 'Adicionando…');

      setTimeout(() => {
        const result = onAdd(productId, requestId);
        addBtn.classList.remove('is-loading');
        if (result === 'added') {
          addBtn.classList.add('is-success');
          setText(label, 'Adicionado ✓');
        } else {
          setText(label, original);
        }
        setTimeout(() => {
          addBtn.classList.remove('is-success');
          setText(label, original);
          addBtn.removeAttribute('aria-disabled');
        }, Math.max(0, lockMs - 300));
      }, 300);
      return;
    }

    // 2. Clique em qualquer outra área do card (ou botão ver detalhes) abre o PDP
    const card = target.closest('[data-product-id]');
    if (card) {
      const productId = /** @type {HTMLElement} */ (card).dataset.productId;
      const product = productId ? productsById.get(productId) : null;
      if (product) onOpenProduct(product);
    }
  });

  // Acessibilidade via teclado para abrir o PDP com Enter ou Space
  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = /** @type {HTMLElement} */ (e.target);
    const card = target.closest('[data-product-id]');
    if (card && !target.closest('button')) {
      e.preventDefault();
      const productId = /** @type {HTMLElement} */ (card).dataset.productId;
      const product = productId ? productsById.get(productId) : null;
      if (product) onOpenProduct(product);
    }
  });

  qs('[data-action="clear-filters"]').addEventListener('click', onClearFilters);

  return Object.freeze({
    /**
     * @param {{ category: string, query: string }} filter
     * @param {ReadonlySet<string>} visibleIds
     */
    applyFilter(filter, visibleIds) {
      for (const [id, card] of cards) card.hidden = !visibleIds.has(id);
      for (const [id, chip] of chips) chip.setAttribute('aria-pressed', String(id === filter.category));

      const count = visibleIds.size;
      const query = filter.query.trim();
      const catLabel = categoryLabel.get(filter.category) ?? '';
      let message = `${count} ${count === 1 ? 'produto' : 'produtos'}`;
      if (filter.category !== categories[0]?.id) message += ` em ${catLabel}`;
      if (query) message += ` para “${query}”`;
      setText(status, message);

      empty.hidden = count > 0;
      grid.hidden = count === 0;
      if (count === 0) {
        setText(emptyText, query ? `Não encontramos resultados para “${query}”. Tente outro termo ou categoria.` : 'Não há produtos nesta categoria no momento.');
      }
    },
  });
}
