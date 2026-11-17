/**
 * pdpModal — Visualização Detalhada do Produto (PDP em Modal Expandido / <dialog>).
 *
 * Implementa renderização condicional estrita de dados reais cadastrados:
 * - Galeria de mídia com suporte a miniaturas apenas se houver imagens secundárias reais.
 * - Dimensões, materiais e cores renderizados somente se existirem valores reais.
 * - Seletor de quantidade e adição direta ao estado global do carrinho.
 * - Preservação estrita do scroll position, filtros e foco ao fechar.
 */
import { qs, setText } from './dom.js';
import { formatBRL, effectivePriceCents, discountPercent, computeInstallments } from '../domain/money.js';
import { unsplashUrl } from '../data/products.js';
import { createRequestId } from '../state/store.js';

/**
 * @param {{
 *   installmentRules: { maxInstallments: number, minInstallmentCents: number },
 *   maxQuantity: number,
 *   lockMs: number,
 *   categoryLabels: ReadonlyMap<string, string>,
 *   onAdd: (productId: string, quantity: number, requestId: string) => 'added'|'limit'|'full'|'duplicate'|'unavailable',
 * }} options
 */
export function initPdpModal(options) {
  const { installmentRules, maxQuantity, lockMs, categoryLabels, onAdd } = options;
  const dialog = /** @type {HTMLDialogElement} */ (qs('#pdp-dialog'));

  // Elementos do DOM
  const mainImg = /** @type {HTMLImageElement} */ (qs('[data-pdp-main-img]', dialog));
  const thumbsContainer = qs('[data-pdp-thumbs]', dialog);
  const discountBadge = qs('[data-pdp-discount]', dialog);
  const unavailableBadge = qs('[data-pdp-unavailable]', dialog);
  const categoryEl = qs('[data-pdp-category]', dialog);
  const titleEl = qs('[data-pdp-title]', dialog);
  const descEl = qs('[data-pdp-desc]', dialog);
  const currentPriceEl = qs('[data-pdp-current-price]', dialog);
  const oldPriceEl = qs('[data-pdp-old-price]', dialog);
  const installmentsEl = qs('[data-pdp-installments]', dialog);

  // Seções de detalhes condicionais
  const specsBox = qs('[data-pdp-specs]', dialog);
  const rowDimensions = qs('[data-spec-row="dimensions"]', dialog);
  const valDimensions = qs('[data-spec-val="dimensions"]', dialog);
  const rowMaterials = qs('[data-spec-row="materials"]', dialog);
  const valMaterials = qs('[data-spec-val="materials"]', dialog);
  const rowColors = qs('[data-spec-row="colors"]', dialog);
  const valColors = qs('[data-spec-val="colors"]', dialog);

  // Controles de compra
  const qtyInput = /** @type {HTMLInputElement} */ (qs('[data-pdp-qty-input]', dialog));
  const qtyDecBtn = /** @type {HTMLButtonElement} */ (qs('[data-pdp-qty-dec]', dialog));
  const qtyIncBtn = /** @type {HTMLButtonElement} */ (qs('[data-pdp-qty-inc]', dialog));
  const addBtn = /** @type {HTMLButtonElement} */ (qs('[data-pdp-add-btn]', dialog));
  const addBtnLabel = qs('.btn__label', addBtn);

  /** @type {any|null} */
  let activeProduct = null;
  /** @type {HTMLElement|null} */
  let previousFocus = null;
  let savedScrollY = 0;
  let currentQuantity = 1;

  function updateQtyUi() {
    qtyInput.value = String(currentQuantity);
    qtyDecBtn.disabled = currentQuantity <= 1 || (activeProduct && !activeProduct.available);
    qtyIncBtn.disabled = currentQuantity >= maxQuantity || (activeProduct && !activeProduct.available);
  }

  function setQuantity(n) {
    const val = Math.max(1, Math.min(maxQuantity, Math.trunc(n)));
    currentQuantity = val;
    updateQtyUi();
  }

  qtyDecBtn.addEventListener('click', () => setQuantity(currentQuantity - 1));
  qtyIncBtn.addEventListener('click', () => setQuantity(currentQuantity + 1));
  qtyInput.addEventListener('change', () => {
    const n = Number(qtyInput.value.replace(/\D/g, ''));
    setQuantity(Number.isFinite(n) && n > 0 ? n : 1);
  });

  // Botão Adicionar à Sacola dentro do PDP
  addBtn.addEventListener('click', () => {
    if (!activeProduct || !activeProduct.available || addBtn.hasAttribute('disabled')) return;
    const originalText = addBtnLabel.textContent;
    const reqId = createRequestId();

    addBtn.setAttribute('aria-disabled', 'true');
    addBtn.classList.add('is-loading');
    setText(addBtnLabel, 'Adicionando…');

    setTimeout(() => {
      const res = onAdd(activeProduct.id, currentQuantity, reqId);
      addBtn.classList.remove('is-loading');
      if (res === 'added') {
        addBtn.classList.add('is-success');
        setText(addBtnLabel, 'Adicionado ✓');
      } else {
        setText(addBtnLabel, originalText);
      }
      setTimeout(() => {
        addBtn.classList.remove('is-success');
        setText(addBtnLabel, originalText);
        addBtn.removeAttribute('aria-disabled');
      }, Math.max(0, lockMs - 300));
    }, 280);
  });

  function close() {
    if (dialog.open) {
      dialog.close();
      document.documentElement.classList.remove('has-modal');
      // Restaura exatamente a posição de rolagem e o elemento que acionou o modal
      window.scrollTo({ top: savedScrollY, behavior: 'instant' });
      previousFocus?.focus?.();
    }
  }

  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('has-modal');
    window.scrollTo({ top: savedScrollY, behavior: 'instant' });
    previousFocus?.focus?.();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
    const actionEl = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-action]'));
    if (actionEl?.dataset.action === 'close-pdp') close();
  });

  /**
   * Abre a visualização detalhada de um produto.
   * @param {import('../data/products.js').Product} product
   */
  function open(product) {
    activeProduct = product;
    previousFocus = /** @type {HTMLElement|null} */ (document.activeElement);
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    currentQuantity = 1;

    // Galeria de mídia principal
    mainImg.src = unsplashUrl(product.imageId, 960, 720);
    mainImg.alt = product.imageAlt || product.name;

    // Miniaturas (apenas se existirem no cadastro real)
    const allImages = [product.imageId, ...(product.secondaryImages || [])];
    if (allImages.length > 1) {
      thumbsContainer.hidden = false;
      thumbsContainer.replaceChildren(
        ...allImages.map((imgId, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `pdp__thumb-btn ${idx === 0 ? 'is-active' : ''}`;
          btn.setAttribute('aria-label', `Ver foto ${idx + 1} de ${product.name}`);
          const thumb = document.createElement('img');
          thumb.src = unsplashUrl(imgId, 160, 120);
          thumb.alt = '';
          thumb.loading = 'lazy';
          btn.append(thumb);
          btn.addEventListener('click', () => {
            thumbsContainer.querySelectorAll('.pdp__thumb-btn').forEach((b) => b.classList.remove('is-active'));
            btn.classList.add('is-active');
            mainImg.src = unsplashUrl(imgId, 960, 720);
          });
          return btn;
        })
      );
    } else {
      thumbsContainer.hidden = true;
      thumbsContainer.replaceChildren();
    }

    // Informações textuais
    const catLabel = categoryLabels.get(product.category) || product.category;
    setText(categoryEl, catLabel);
    setText(titleEl, product.name);
    setText(descEl, product.description);

    // Preços e descontos
    const price = effectivePriceCents(product);
    const discount = discountPercent(product);
    setText(currentPriceEl, formatBRL(price));

    if (discount > 0) {
      discountBadge.hidden = false;
      setText(discountBadge, `-${discount}%`);
      oldPriceEl.hidden = false;
      setText(oldPriceEl, formatBRL(product.priceCents));
    } else {
      discountBadge.hidden = true;
      oldPriceEl.hidden = true;
    }

    // Parcelamento
    const inst = computeInstallments(price, installmentRules);
    if (inst) {
      installmentsEl.hidden = false;
      setText(installmentsEl, `ou ${inst.count}x de ${formatBRL(inst.valueCents)} sem juros (demonstrativo)`);
    } else {
      installmentsEl.hidden = true;
    }

    // Renderização condicional estrita de especificações
    let hasAnySpec = false;

    if (product.dimensions) {
      rowDimensions.hidden = false;
      setText(valDimensions, product.dimensions);
      hasAnySpec = true;
    } else {
      rowDimensions.hidden = true;
    }

    if (product.materials) {
      rowMaterials.hidden = false;
      setText(valMaterials, product.materials);
      hasAnySpec = true;
    } else {
      rowMaterials.hidden = true;
    }

    if (product.colors) {
      rowColors.hidden = false;
      setText(valColors, product.colors);
      hasAnySpec = true;
    } else {
      rowColors.hidden = true;
    }

    specsBox.hidden = !hasAnySpec;

    // Disponibilidade
    if (product.available) {
      unavailableBadge.hidden = true;
      addBtn.disabled = false;
      setText(addBtnLabel, 'Adicionar à Sacola');
    } else {
      unavailableBadge.hidden = false;
      addBtn.disabled = true;
      setText(addBtnLabel, 'Indisponível no momento');
    }

    updateQtyUi();

    dialog.showModal();
    document.documentElement.classList.add('has-modal');
    qs('[data-action="close-pdp"]', dialog).focus();
  }

  return Object.freeze({ open, close });
}
