/**
 * Ponto de entrada: conecta dados, estado, regras de negócio e componentes de interface.
 *
 * Integração:
 * - Vitrine e Catálogo Saneado (Árvores de Natal, Enfeites e Decoração, Mesa Posta)
 * - PDP Expandido (Visualização Detalhada em Modal) com preservação de scroll e filtros
 * - Módulo Desacoplado de Frete com cálculo pós-consulta e campos de endereço
 * - Modal Institucional e Políticas Legais (LGPD, CDC, Termos de Uso, Sobre a Loja)
 * - Menu Hambúrguer com alternância visual e acessibilidade
 */
import { STORE_CONFIG as config } from './config.js';
import { PRODUCTS, CATEGORIES, ALL_CATEGORY_ID } from './data/products.js';
import { getBrowserStorage, createSafeStorage } from './persistence/safeStorage.js';
import { createCartRepository } from './persistence/cartRepository.js';
import { createThemeRepository } from './persistence/themeRepository.js';
import { indexById, filterProducts, resolveCategory } from './domain/catalog.js';
import { computeTotals, countItems, cartSignature } from './domain/cart.js';
import { parseQuantity, sanitizeSearchQuery } from './domain/validation.js';
import { createStore } from './state/store.js';
import { ActionTypes, createInitialState, createReducer, selectShippingCents } from './state/reducer.js';
import { qs } from './ui/dom.js';
import { createToaster } from './ui/toast.js';
import { initHeader } from './ui/header.js';
import { initCountdown } from './ui/countdownView.js';
import { initProductGrid } from './ui/productGrid.js';
import { initCartDrawer } from './ui/cartDrawer.js';
import { initShippingForm } from './ui/shippingForm.js';
import { initCheckout } from './ui/checkout.js';
import { initTheme } from './ui/theme.js';
import { initLegalModal } from './ui/legalModal.js';
import { initPdpModal } from './ui/pdpModal.js';
import { initChatbotWidget } from './ui/chatbotWidget.js';

function bootstrap() {
  const catalog = indexById(PRODUCTS);
  const categoryLabels = new Map(CATEGORIES.map((c) => [c.id, c.label]));
  const limits = Object.freeze({ maxQuantity: config.maxQuantityPerItem, maxLines: config.maxCartLines });
  const storage = createSafeStorage(getBrowserStorage());
  const cartRepo = createCartRepository(storage, config.storageKeys.cart, (id) => catalog.has(id), limits);
  const themeRepo = createThemeRepository(storage, config.storageKeys.theme);

  const toaster = createToaster(qs('[data-toast-region]'));
  initTheme(themeRepo);

  // Inicializa o modal de páginas institucionais e políticas legais
  const legalModal = initLegalModal();

  // ----- Estado inicial (com recuperação segura da sacola) -----
  const loaded = cartRepo.load();
  const store = createStore(
    createReducer(limits),
    createInitialState({ cart: loaded.items, category: ALL_CATEGORY_ID }),
  );

  if (loaded.status === 'corrupted') {
    toaster.show('Não foi possível recuperar sua sacola salva. Ela foi reiniciada.', { type: 'error', duration: 5000 });
  } else if (loaded.status === 'sanitized') {
    cartRepo.save(loaded.items);
    toaster.show('Alguns itens salvos eram inválidos e foram ajustados.', { type: 'info', duration: 5000 });
  }
  if (!storage.available) {
    toaster.show('Seu navegador não permite salvar a sacola. Ela será perdida ao recarregar a página.', { duration: 6000 });
  }

  const getTotals = (state = store.getState()) => computeTotals(state.cart, catalog, selectShippingCents(state));

  // ----- Ações compartilhadas de carrinho -----
  /**
   * Adiciona um produto à sacola com quantidade e requestId para idempotência.
   * @param {string} productId
   * @param {number} quantity
   * @param {string} requestId
   */
  function handleAddToCart(productId, quantity = 1, requestId) {
    const product = catalog.get(productId);
    if (!product || !product.available) {
      toaster.show('Este produto está indisponível no momento.', { type: 'error' });
      return 'unavailable';
    }
    const accepted = store.dispatch({ type: ActionTypes.CART_ADD, productId, quantity, requestId });
    if (!accepted) return 'duplicate';

    const status = store.getState().lastCartStatus;
    if (status === 'limit') {
      toaster.show(`Limite de ${limits.maxQuantity} unidades por item atingido.`, { type: 'error' });
    } else if (status === 'full') {
      toaster.show('Sua sacola atingiu o número máximo de produtos diferentes.', { type: 'error' });
    } else {
      const msg = quantity > 1 ? `${quantity}x ${product.name} adicionados à sacola.` : `${product.name} foi adicionado à sacola.`;
      toaster.show(msg, {
        type: 'success',
        action: { label: 'Ver sacola', onClick: () => drawer.open() },
      });
    }
    return status ?? 'added';
  }

  /** @param {string} productId */
  function removeWithUndo(productId) {
    const item = store.getState().cart.find((i) => i.productId === productId);
    const product = catalog.get(productId);
    if (!item || !product) return;
    store.dispatch({ type: ActionTypes.CART_REMOVE, productId });
    toaster.show(`${product.name} removido da sacola.`, {
      duration: 5000,
      action: {
        label: 'Desfazer',
        onClick: () => store.dispatch({ type: ActionTypes.CART_ADD, productId, quantity: item.quantity }),
      },
    });
  }

  /** @param {string} raw */
  function setSearch(raw) {
    const query = sanitizeSearchQuery(raw, config.maxSearchLength);
    // Auto-Reset de Categoria ao Pesquisar (Item 4): busca em todo o catálogo
    if (query.trim().length > 0 && store.getState().filter.category !== ALL_CATEGORY_ID) {
      store.dispatch({ type: ActionTypes.FILTER_CATEGORY, category: ALL_CATEGORY_ID });
    }
    store.dispatch({ type: ActionTypes.FILTER_QUERY, query });
  }

  function clearFilters() {
    store.dispatch({ type: ActionTypes.FILTER_CATEGORY, category: ALL_CATEGORY_ID });
    store.dispatch({ type: ActionTypes.FILTER_QUERY, query: '' });
    header.setSearchValue('');
  }

  function handleGoHome() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    clearFilters();
    header.closeMenu?.();
    pdp.close?.();
    drawer.close?.();
    legalModal.close?.();
    chatbot?.close?.();
  }

  // ----- Interface do Chatbot de Atendimento Determinístico -----
  const chatbot = initChatbotWidget();

  // ----- Interface do PDP Modal -----
  const pdp = initPdpModal({
    installmentRules: config.installments,
    maxQuantity: limits.maxQuantity,
    lockMs: config.addToCartLockMs,
    categoryLabels,
    onAdd: (id, qty, reqId) => handleAddToCart(id, qty, reqId),
  });

  // ----- Interface do Cabeçalho e Vitrine -----
  const header = initHeader({
    onSearch: setSearch,
    onCategoryLink: (id) => {
      store.dispatch({ type: ActionTypes.FILTER_CATEGORY, category: resolveCategory(id, CATEGORIES, ALL_CATEGORY_ID) });
    },
    onOpenCart: () => drawer.open(),
  });

  const grid = initProductGrid({
    products: PRODUCTS,
    categories: CATEGORIES,
    installmentRules: config.installments,
    lockMs: config.addToCartLockMs,
    onCategory: (id) => store.dispatch({ type: ActionTypes.FILTER_CATEGORY, category: resolveCategory(id, CATEGORIES, ALL_CATEGORY_ID) }),
    onClearFilters: clearFilters,
    onAdd: (productId, requestId) => handleAddToCart(productId, 1, requestId),
    onOpenProduct: (product) => pdp.open(product),
  });

  const drawer = initCartDrawer({
    maxQuantity: limits.maxQuantity,
    onRemove: removeWithUndo,
    onSetQuantity: (productId, raw) => {
      const parsed = typeof raw === 'number' ? (Number.isInteger(raw) ? raw : null) : parseQuantity(raw, 0, 99);
      if (parsed === null) {
        toaster.show(`Informe uma quantidade entre 1 e ${limits.maxQuantity}.`, { type: 'error' });
        drawer.render(getTotals(), countItems(store.getState().cart));
        return;
      }
      if (parsed <= 0) return removeWithUndo(productId);
      if (parsed > limits.maxQuantity) {
        toaster.show(`Limite de ${limits.maxQuantity} unidades por item.`, { type: 'error' });
      }
      store.dispatch({ type: ActionTypes.CART_SET_QTY, productId, quantity: Math.min(parsed, limits.maxQuantity) });
      drawer.render(getTotals(), countItems(store.getState().cart));
    },
    onCheckout: (button) => {
      drawer.close();
      checkout.start(button);
    },
  });

  const shippingForm = initShippingForm({
    onResult: (result) => store.dispatch({ type: ActionTypes.SHIPPING_RESULT, result }),
    onSelect: (optionId) => store.dispatch({ type: ActionTypes.SHIPPING_SELECT, optionId }),
    onClear: () => store.dispatch({ type: ActionTypes.SHIPPING_CLEAR }),
  });

  const checkout = initCheckout({
    getSnapshot: () => {
      const state = store.getState();
      const totals = getTotals(state);
      return {
        signature: `${cartSignature(state.cart)}#${state.shipping.selectedId ?? 'sem-frete'}`,
        count: countItems(state.cart),
        totalCents: totals.totalCents,
        blocked: totals.hasUnavailable,
      };
    },
    getState: () => store.getState(),
    getTotals: () => getTotals(store.getState()),
    clearCart: () => {
      store.dispatch({ type: ActionTypes.CART_REPLACE, items: [] });
      store.dispatch({ type: ActionTypes.SHIPPING_CLEAR });
    },
    toast: toaster,
    catalog,
  });

  // Listener para navegação da Logo e "Início" (Item 3)
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-action="go-home"]'));
    if (target) {
      e.preventDefault();
      handleGoHome();
    }
  });

  // ----- Renderização reativa -----
  /** @param {import('./state/reducer.js').AppState} state */
  function renderCart(state) {
    const count = countItems(state.cart);
    header.setCartCount(count);
    drawer.render(getTotals(state), count);
  }

  /** @param {import('./state/reducer.js').AppState} state */
  function renderFilter(state) {
    const visible = filterProducts(PRODUCTS, state.filter, ALL_CATEGORY_ID);
    grid.applyFilter(state.filter, new Set(visible.map((p) => p.id)));
  }

  let warnedSaveFailure = false;
  store.subscribe((state, prev) => {
    if (state.cart !== prev.cart) {
      const saved = cartRepo.save(state.cart);
      if (!saved && storage.available && !warnedSaveFailure) {
        warnedSaveFailure = true;
        toaster.show('Não foi possível salvar a sacola neste navegador.', { type: 'error' });
      }
    }
    if (state.cart !== prev.cart || state.shipping !== prev.shipping) renderCart(state);
    if (state.shipping !== prev.shipping) shippingForm.render(state.shipping);
    if (state.filter !== prev.filter) renderFilter(state);
  });

  // Sincroniza a sacola entre abas abertas via storage event
  window.addEventListener('storage', (e) => {
    if (e.key !== config.storageKeys.cart) return;
    const next = cartRepo.load();
    if (cartSignature(next.items) !== cartSignature(store.getState().cart)) {
      store.dispatch({ type: ActionTypes.CART_REPLACE, items: next.items });
    }
  });

  // Primeira renderização
  const initial = store.getState();
  renderCart(initial);
  renderFilter(initial);
  shippingForm.render(initial.shipping);
  initCountdown();

  const year = document.querySelector('[data-current-year]');
  if (year) year.textContent = String(new Date().getFullYear());
}

try {
  bootstrap();
} catch (error) {
  console.error('[Nataliê] Falha ao iniciar a vitrine:', error);
  const grid = document.querySelector('[data-product-grid]');
  if (grid) {
    const msg = document.createElement('li');
    msg.className = 'alert alert--warning';
    msg.textContent = 'Não foi possível carregar a vitrine. Recarregue a página para tentar novamente.';
    grid.replaceChildren(msg);
  }
}
