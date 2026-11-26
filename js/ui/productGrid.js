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
  const isLocal =
    typeof product.imageId === 'string' &&
    (product.imageId.startsWith('/') ||
      product.imageId.startsWith('assets/') ||
      product.imageId.endsWith('.webp') ||
      product.imageId.endsWith('.png') ||
      product.imageId.endsWith('.jpg') ||
      product.imageId.endsWith('.svg'));

  img.src = unsplashUrl(product.imageId, 720, 540);
  if (!isLocal) {
    img.srcset = IMG_WIDTHS.map((w) => `${unsplashUrl(product.imageId, w, Math.round(w * 0.75))} ${w}w`).join(', ');
    img.sizes = IMG_SIZES;
  } else {
    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
  }
  img.alt = product.imageAlt;
  img.addEventListener('error', () => {
    img.removeAttribute('srcset');
    img.alt = `${product.imageAlt} (imagem indisponível)`;
    img.classList.add('is-broken');
  }, { once: true });

  setText(field(li, 'category'), categoryLabel);
  setText(field(li, 'name'), product.name);
  setText(field(li, 'description'), product.description);

  const hasConfirmedPrice = product.priceStatus === 'CONFIRMED' && Number.isFinite(product.priceCents) && product.priceCents > 0;
  const isAvailable = product.available === true;
  const canPurchase = isAvailable && hasConfirmedPrice;

  const price = hasConfirmedPrice ? effectivePriceCents(product) : null;
  const discount = hasConfirmedPrice ? discountPercent(product) : 0;
  const priceEl = field(li, 'price');
  const oldPriceEl = field(li, 'old-price');
  const discountBadge = field(li, 'discount');
  const unavBadge = field(li, 'unavailable');
  const instEl = field(li, 'installments');

  if (hasConfirmedPrice) {
    if (discount > 0) {
      setTextWithSrPrefix(oldPriceEl, 'Preço original: ', formatBRL(product.priceCents));
      oldPriceEl.hidden = false;
      setText(discountBadge, `-${discount}%`);
      discountBadge.hidden = false;
      setTextWithSrPrefix(priceEl, 'Preço promocional: ', formatBRL(price));
    } else {
      if (oldPriceEl) oldPriceEl.hidden = true;
      if (discountBadge) discountBadge.hidden = true;
      setTextWithSrPrefix(priceEl, 'Preço: ', formatBRL(price));
    }
    const inst = computeInstallments(price, installmentRules);
    setText(instEl, inst ? `ou ${inst.count}x de ${formatBRL(inst.valueCents)} sem juros` : 'Pagamento à vista');
  } else {
    if (oldPriceEl) oldPriceEl.hidden = true;
    if (discountBadge) discountBadge.hidden = true;
    setTextWithSrPrefix(priceEl, 'Situação comercial: ', 'Preço sob consulta');
    setText(instEl, 'Valor sob confirmação comercial');
  }

  const btn = /** @type {HTMLButtonElement} */ (qs('[data-action="add-to-cart"]', li));
  btn.setAttribute('aria-label', `Adicionar ${product.name} à sacola`);

  if (canPurchase) {
    li.classList.remove('is-unavailable');
    if (unavBadge) unavBadge.hidden = true;
    btn.disabled = false;
    setText(qs('.btn__label', btn), 'Adicionar à Sacola');
    btn.setAttribute('aria-label', `Adicionar ${product.name} à sacola`);
  } else if (!isAvailable) {
    // Esgotado / indisponível real no estoque
    li.classList.add('is-unavailable');
    if (unavBadge) {
      unavBadge.hidden = false;
      setText(unavBadge, 'Esgotado');
    }
    btn.disabled = true;
    setText(qs('.btn__label', btn), 'Esgotado');
    btn.setAttribute('aria-label', `${product.name} esgotado no momento`);
  } else {
    // Em catálogo / disponível, mas com preço em confirmação (Sob consulta)
    li.classList.remove('is-unavailable');
    if (unavBadge) {
      unavBadge.hidden = false;
      setText(unavBadge, 'Sob consulta');
    }
    btn.disabled = true;
    setText(qs('.btn__label', btn), 'Sob consulta');
    btn.setAttribute('aria-label', `${product.name} com preço sob consulta`);
  }

  // Galeria dinâmica de 3 imagens no card
  const allImages = [product.imageId, ...(product.secondaryImages || [])];
  const galleryEl = field(li, 'gallery-thumbs');
  if (galleryEl && allImages.length > 1) {
    galleryEl.innerHTML = '';
    allImages.forEach((imgSrc, idx) => {
      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = `product-card__thumb${idx === 0 ? ' is-active' : ''}`;
      thumbBtn.setAttribute('role', 'tab');
      thumbBtn.setAttribute('aria-selected', String(idx === 0));
      thumbBtn.setAttribute('aria-label', `Ver imagem ${idx + 1} de ${allImages.length} de ${product.name}`);

      const thumbImg = document.createElement('img');
      thumbImg.src = unsplashUrl(imgSrc, 120, 120);
      thumbImg.alt = '';
      thumbImg.loading = 'lazy';
      thumbImg.width = 44;
      thumbImg.height = 44;
      thumbBtn.appendChild(thumbImg);

      const activateImage = (e) => {
        if (e) {
          e.stopPropagation();
        }
        if (img.getAttribute('src') === imgSrc || img.src.endsWith(imgSrc)) return;

        img.style.opacity = '0.6';
        img.src = unsplashUrl(imgSrc, 720, 720);
        img.onload = () => { img.style.opacity = '1'; };
        setTimeout(() => { img.style.opacity = '1'; }, 200);

        galleryEl.querySelectorAll('.product-card__thumb').forEach((b) => {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        thumbBtn.classList.add('is-active');
        thumbBtn.setAttribute('aria-selected', 'true');
      };

      thumbBtn.addEventListener('click', activateImage);
      thumbBtn.addEventListener('mouseenter', activateImage);
      thumbBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          activateImage(e);
        }
      });

      galleryEl.appendChild(thumbBtn);
    });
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

    // 2. Clique em miniatura de galeria NÃO deve abrir o PDP
    if (target.closest('.product-card__thumb')) return;

    // 3. Clique em qualquer outra área do card (ou botão ver detalhes) abre o PDP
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
    if (target.closest('.product-card__thumb') || target.closest('button')) return;
    const card = target.closest('[data-product-id]');
    if (card) {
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
