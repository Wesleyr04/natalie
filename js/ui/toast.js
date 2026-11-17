/**
 * Notificações não bloqueantes (toasts), anunciadas via aria-live.
 */
const MAX_TOASTS = 3;

/**
 * @param {HTMLElement} region
 */
export function createToaster(region) {
  /**
   * @param {string} message
   * @param {{ type?: 'info'|'success'|'error', duration?: number, action?: { label: string, onClick: () => void } }} [options]
   */
  function show(message, options = {}) {
    const { type = 'info', duration = 3200, action } = options;

    while (region.children.length >= MAX_TOASTS) region.firstElementChild?.remove();

    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    const text = document.createElement('span');
    text.textContent = message;
    toast.append(text);

    /** @type {ReturnType<typeof setTimeout>} */
    let timer;
    const dismiss = () => {
      clearTimeout(timer);
      if (!toast.isConnected || toast.classList.contains('is-leaving')) return;
      toast.classList.add('is-leaving');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
      setTimeout(() => toast.remove(), 400);
    };

    if (action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast__action';
      btn.textContent = action.label;
      btn.addEventListener('click', () => {
        action.onClick();
        dismiss();
      }, { once: true });
      toast.append(btn);
    }

    region.append(toast);
    timer = setTimeout(dismiss, duration);
    toast.addEventListener('mouseenter', () => clearTimeout(timer));
    toast.addEventListener('mouseleave', () => { timer = setTimeout(dismiss, 1500); });
    return dismiss;
  }

  return Object.freeze({ show });
}

