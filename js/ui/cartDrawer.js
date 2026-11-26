/**
 * Sacola de compras (drawer em <dialog> nativo: foco contido e tecla Esc).
 * Linhas são atualizadas por chave para preservar foco e estado dos inputs.
 */
import { qs, cloneTemplate, field, setText } from './dom.js';
import { formatBRL } from '../domain/money.js';
import { unsplashUrl } from '../data/products.js';

/**
 * @param {{
 *   maxQuantity: number,
 *   onSetQuantity: (productId: string, raw: string|number) => void,
 *   onRemove: (productId: string) => void,
 *   onCheckout: (button: HTMLButtonElement) => void,
 * }} handlers
 */
export function initCartDrawer(handlers) {
  const dialog = /** @type {HTMLDialogElement} */ (qs('#cart-dialog'));
  const linesEl = qs('[data-cart-lines]');
  const emptyEl = qs('[data-cart-empty]');
  const footer = qs('[data-cart-footer]');
  const unavailableAlert = qs('[data-cart-unavailable]');
  const headingCount = qs('[data-cart-heading-count]');
  const originalRow = qs('[data-summary-original-row]');
  const originalEl = qs('[data-summary-original]');
  const subtotalLabel = qs('[data-summary-subtotal-label]');
  const subtotalEl = qs('[data-summary-subtotal]');
  const savingsRow = qs('[data-summary-savings-row]');
  const savingsEl = qs('[data-summary-savings]');
  const shippingEl = qs('[data-summary-shipping]');
  const totalEl = qs('[data-summary-total]');
  const checkoutBtn = /** @type {HTMLButtonElement} */ (qs('[data-action="checkout"]', dialog));

  /** @type {HTMLElement|null} */
  let opener = null;

  function open() {
    if (dialog.open) return;
    opener = /** @type {HTMLElement|null} */ (document.activeElement);
    dialog.showModal();
    document.documentElement.classList.add('has-modal');
    qs('[data-action="close-cart"]', dialog).focus();
  }
  function close() {
    if (dialog.open) dialog.close();
  }
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('has-modal');
    opener?.focus?.();
  });
  // Clique no backdrop fecha (o próprio <dialog> recebe o clique fora do painel).
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

  dialog.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const actionEl = /** @type {HTMLElement|null} */ (target.closest('[data-action]'));
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'close-cart') return close();
    if (action === 'continue-shopping') {
      close();
      document.getElementById('produtos')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (action === 'checkout') return handlers.onCheckout(checkoutBtn);

    const line = /** @type {HTMLElement|null} */ (actionEl.closest('[data-product-id]'));
    const productId = line?.dataset.productId;
    if (!line || !productId) return;
    const input = /** @type {HTMLInputElement} */ (field(line, 'qty'));
    const current = Number(input.dataset.committed ?? input.value);

    if (action === 'qty-increase') handlers.onSetQuantity(productId, current + 1);
    else if (action === 'qty-decrease') handlers.onSetQuantity(productId, current - 1);
    else if (action === 'remove-item') handlers.onRemove(productId);
  });

  // Edição direta da quantidade: aplica ao confirmar (change/Enter).
  linesEl.addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (!input.matches('[data-field="qty"]')) return;
    const productId = /** @type {HTMLElement|null} */ (input.closest('[data-product-id]'))?.dataset.productId;
    if (productId) handlers.onSetQuantity(productId, input.value);
  });
  linesEl.addEventListener('input', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (input.matches('[data-field="qty"]')) input.value = input.value.replace(/\D/g, '').slice(0, 2);
  });
  linesEl.addEventListener('keydown', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (e.key === 'Enter' && input.matches('[data-field="qty"]')) {
      e.preventDefault();
      input.blur();
    }
  });

  /** @type {Map<string, HTMLElement>} */
  const lineEls = new Map();

  /**
   * @param {any} line
   */
  function upsertLine(line) {
    const { product, quantity, unitCents, lineCents, available } = line;
    let el = lineEls.get(product.id);
    if (!el) {
      el = cloneTemplate('tpl-cart-line');
      el.dataset.productId = product.id;
      const img = /** @type {HTMLImageElement} */ (qs('img', el));
      img.src = unsplashUrl(product.imageId, 192, 192);
      img.alt = '';
      setText(field(el, 'name'), product.name);
      const group = qs('.qty', el);
      group.setAttribute('aria-label', `Quantidade de ${product.name}`);
      const input = /** @type {HTMLInputElement} */ (field(el, 'qty'));
      input.setAttribute('aria-label', `Quantidade de ${product.name}`);
      qs('[data-action="remove-item"]', el).setAttribute('aria-label', `Remover ${product.name} da sacola`);
      lineEls.set(product.id, el);
    }
    setText(field(el, 'unit'), `${formatBRL(unitCents)} cada`);
    setText(field(el, 'line-total'), available ? formatBRL(lineCents) : '—');
    field(el, 'unavailable').hidden = available;
    el.classList.toggle('is-unavailable', !available);

    const input = /** @type {HTMLInputElement} */ (field(el, 'qty'));
    input.dataset.committed = String(quantity);
    if (input.value !== String(quantity)) input.value = String(quantity);
    const dec = /** @type {HTMLButtonElement} */ (qs('[data-action="qty-decrease"]', el));
    const inc = /** @type {HTMLButtonElement} */ (qs('[data-action="qty-increase"]', el));
    inc.disabled = quantity >= handlers.maxQuantity || !available;
    dec.setAttribute('aria-label', quantity <= 1 ? `Remover ${product.name}` : `Diminuir quantidade de ${product.name}`);
    inc.setAttribute('aria-label', `Aumentar quantidade de ${product.name}`);
    return el;
  }

  return Object.freeze({
    open,
    close,
    isOpen: () => dialog.open,

    /**
     * @param {ReturnType<import('../domain/cart.js').computeTotals>} totals
     * @param {number} count
     */
    render(totals, count) {
      const seen = new Set();
      totals.lines.forEach((line, index) => {
        const el = upsertLine(line);
        seen.add(line.product.id);
        if (linesEl.children[index] !== el) linesEl.insertBefore(el, linesEl.children[index] ?? null);
      });
      for (const [id, el] of lineEls) {
        if (!seen.has(id)) {
          // Se o foco estava na linha removida, move para o título da sacola.
          if (el.contains(document.activeElement)) qs('[data-action="close-cart"]', dialog).focus();
          el.remove();
          lineEls.delete(id);
        }
      }

      const isEmpty = totals.lines.length === 0;
      emptyEl.hidden = !isEmpty;
      linesEl.hidden = isEmpty;
      footer.hidden = isEmpty;
      unavailableAlert.hidden = !totals.hasUnavailable;
      setText(headingCount, isEmpty ? '' : `(${count} ${count === 1 ? 'item' : 'itens'})`);

      const hasSavings = totals.savingsCents > 0;
      if (originalRow && originalEl) {
        originalRow.hidden = !hasSavings;
        setText(originalEl, formatBRL(totals.originalSubtotalCents));
      }
      savingsRow.hidden = !hasSavings;
      setText(savingsEl, `− ${formatBRL(totals.savingsCents)}`);
      if (subtotalLabel) {
        setText(subtotalLabel, hasSavings ? 'Subtotal com desconto' : 'Subtotal dos itens');
      }
      setText(subtotalEl, formatBRL(totals.subtotalCents));

      const isFreeShipping = totals.shippingCents === 0;
      const shippingLabel = totals.shippingCents === null ? 'Consulte o CEP' : (isFreeShipping ? 'Grátis' : formatBRL(totals.shippingCents));
      setText(shippingEl, shippingLabel);
      setText(totalEl, formatBRL(totals.totalCents));
      checkoutBtn.disabled = isEmpty || totals.hasUnavailable;
    },
  });
}
