/**
 * Header: menu hambúrguer responsivo e acessível, busca e contador da sacola.
 *
 * Em conformidade com a TAREFA 5:
 * - Alternância do ícone visual (3 linhas ↔ ícone X).
 * - Fechamento automático ao selecionar link, clicar fora ou teclar ESC.
 * - Atributos de acessibilidade aria-expanded, aria-controls e suporte completo a Tab.
 */
import { qs, qsa, setText, debounce } from './dom.js';

/**
 * @param {{
 *   onSearch: (raw: string) => void,
 *   onCategoryLink: (categoryId: string) => void,
 *   onOpenCart: () => void,
 * }} handlers
 */
export function initHeader(handlers) {
  const menuBtn = qs('[data-action="toggle-menu"]');
  const nav = qs('#primary-nav');
  const form = /** @type {HTMLFormElement} */ (qs('[data-search-form]'));
  const input = /** @type {HTMLInputElement} */ (qs('#search-input'));
  const bagBtn = qs('[data-action="open-cart"]');
  const countEl = qs('[data-cart-count]');
  const countLabel = qs('[data-cart-count-label]');
  const menuLabel = qs('.sr-only', menuBtn);
  const iconBars = qs('.icon--menu-bars', menuBtn);
  const iconClose = qs('.icon--menu-close', menuBtn);

  // ----- Controle do Menu Hambúrguer (Toggle acessível) -----
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
    setText(menuLabel, open ? 'Fechar menu' : 'Abrir menu');

    if (iconBars && iconClose) {
      iconBars.hidden = open;
      iconClose.hidden = !open;
    }
  };

  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
    setMenu(!isOpen);
  });

  // Fechamento ao pressionar ESC
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      setMenu(false);
      /** @type {HTMLElement} */ (menuBtn).focus();
    }
  });

  // Fechamento ao clicar fora (backdrop / outside click)
  document.addEventListener('click', (e) => {
    const target = /** @type {Node} */ (e.target);
    if (nav.classList.contains('is-open') && !nav.contains(target) && !menuBtn.contains(target)) {
      setMenu(false);
    }
  });

  // Fecha no redimensionamento para desktop
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => {
    if (e.matches) setMenu(false);
  });

  // ----- Links do menu de navegação -----
  for (const link of qsa('[data-category]', nav)) {
    link.addEventListener('click', () => {
      handlers.onCategoryLink(/** @type {HTMLElement} */(link).dataset.category ?? '');
      setMenu(false);
    });
  }

  for (const link of qsa('a[href^="#"]:not([data-category]), [data-action="open-legal"]', nav)) {
    link.addEventListener('click', () => {
      setMenu(false);
    });
  }

  // ----- Busca com debounce seguro e suporte ao botão X nativo -----
  const emitSearch = debounce(() => handlers.onSearch(input.value), 200);
  input.addEventListener('input', emitSearch);
  input.addEventListener('search', () => {
    handlers.onSearch(input.value);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    handlers.onSearch(input.value);
    document.getElementById('produtos')?.scrollIntoView({ block: 'start' });
  });

  // ----- Sacola -----
  bagBtn.addEventListener('click', handlers.onOpenCart);

  let lastCount = -1;
  return Object.freeze({
    closeMenu: () => setMenu(false),
    /** @param {number} count */
    setCartCount(count) {
      setText(countEl, count > 99 ? '99+' : count);
      setText(countLabel, `Sacola, ${count} ${count === 1 ? 'item' : 'itens'}`);
      countEl.classList.toggle('is-empty', count === 0);
      if (lastCount >= 0 && count > lastCount) {
        countEl.classList.remove('is-bump');
        void (/** @type {HTMLElement} */ (countEl)).offsetWidth;
        countEl.classList.add('is-bump');
      }
      lastCount = count;
    },
    /** @param {string} value */
    setSearchValue(value) {
      if (input.value !== value) input.value = value;
    },
  });
}
