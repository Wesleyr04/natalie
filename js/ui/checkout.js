/**
 * "Finalizar pedido" — DEMONSTRATIVO.
 *
 * Não existe checkout real. Esta etapa:
 * - bloqueia cliques repetidos enquanto processa;
 * - gera uma referência local IDEMPOTENTE: o mesmo conteúdo de sacola
 *   reutiliza a mesma referência (base para Idempotency-Key no servidor);
 * - informa claramente que nenhum pedido foi enviado.
 */
import { qs, setText } from './dom.js';
import { formatBRL } from '../domain/money.js';
import { createRequestId } from '../state/store.js';

/**
 * @param {{ getSnapshot: () => { signature: string, count: number, totalCents: number, blocked: boolean } }} deps
 */
export function initCheckout(deps) {
  const dialog = /** @type {HTMLDialogElement} */ (qs('#checkout-dialog'));
  const itemsEl = qs('[data-checkout-items]', dialog);
  const totalEl = qs('[data-checkout-total]', dialog);
  const refEl = qs('[data-checkout-ref]', dialog);

  /** @type {Map<string, string>} assinatura da sacola → referência */
  const drafts = new Map();
  let processing = false;
  /** @type {HTMLButtonElement|null} */
  let activeButton = null;

  dialog.addEventListener('close', () => {
    processing = false;
    if (activeButton) {
      activeButton.disabled = false;
      activeButton.textContent = 'Finalizar pedido';
      activeButton.focus();
    }
  });

  /** @param {HTMLButtonElement} button */
  function start(button) {
    if (processing || dialog.open) return; // trava contra duplo clique
    const snap = deps.getSnapshot();
    if (snap.count === 0 || snap.blocked) return;

    processing = true;
    activeButton = button;
    button.disabled = true;
    button.textContent = 'Processando…';

    setTimeout(() => {
      let ref = drafts.get(snap.signature);
      if (!ref) {
        ref = `NTL-${createRequestId().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
        drafts.set(snap.signature, ref);
      }
      setText(itemsEl, `${snap.count} ${snap.count === 1 ? 'item' : 'itens'}`);
      setText(totalEl, formatBRL(snap.totalCents));
      setText(refEl, ref);
      dialog.showModal();
    }, 500);
  }

  return Object.freeze({ start });
}

