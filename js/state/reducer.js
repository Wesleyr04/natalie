/**
 * Reducer da aplicação — puro e imutável.
 */
import { addItem, removeItem, setQuantity } from '../domain/cart.js';

export const ActionTypes = Object.freeze({
  CART_ADD: 'cart/add',
  CART_REMOVE: 'cart/remove',
  CART_SET_QTY: 'cart/setQuantity',
  CART_REPLACE: 'cart/replace',
  FILTER_CATEGORY: 'filter/category',
  FILTER_QUERY: 'filter/query',
  SHIPPING_RESULT: 'shipping/result',
  SHIPPING_SELECT: 'shipping/select',
  SHIPPING_CLEAR: 'shipping/clear',
});

/**
 * @typedef {Object} AppState
 * @property {ReadonlyArray<{productId: string, quantity: number}>} cart
 * @property {'added'|'limit'|'full'|null} lastCartStatus
 * @property {{ category: string, query: string }} filter
 * @property {{ result: any|null, selectedId: string|null }} shipping
 */

/**
 * @param {{ cart: AppState['cart'], category: string }} init
 * @returns {AppState}
 */
export function createInitialState(init) {
  return Object.freeze({
    cart: init.cart,
    lastCartStatus: null,
    filter: Object.freeze({ category: init.category, query: '' }),
    shipping: Object.freeze({ result: null, selectedId: null }),
  });
}

/**
 * @param {{ maxQuantity: number, maxLines: number }} limits
 * @returns {(state: AppState, action: any) => AppState}
 */
export function createReducer(limits) {
  return function reducer(state, action) {
    switch (action.type) {
      case ActionTypes.CART_ADD: {
        const { items, status } = addItem(state.cart, action.productId, action.quantity ?? 1, limits);
        return Object.freeze({ ...state, cart: items, lastCartStatus: status });
      }
      case ActionTypes.CART_REMOVE: {
        const cart = removeItem(state.cart, action.productId);
        return cart === state.cart ? state : Object.freeze({ ...state, cart, lastCartStatus: null });
      }
      case ActionTypes.CART_SET_QTY: {
        const cart = setQuantity(state.cart, action.productId, action.quantity, limits.maxQuantity);
        return cart === state.cart ? state : Object.freeze({ ...state, cart, lastCartStatus: null });
      }
      case ActionTypes.CART_REPLACE:
        return Object.freeze({ ...state, cart: action.items, lastCartStatus: null });
      case ActionTypes.FILTER_CATEGORY:
        if (state.filter.category === action.category) return state;
        return Object.freeze({ ...state, filter: Object.freeze({ ...state.filter, category: action.category }) });
      case ActionTypes.FILTER_QUERY:
        if (state.filter.query === action.query) return state;
        return Object.freeze({ ...state, filter: Object.freeze({ ...state.filter, query: action.query }) });
      case ActionTypes.SHIPPING_RESULT:
        return Object.freeze({
          ...state,
          shipping: Object.freeze({ result: action.result, selectedId: action.result?.options?.[0]?.id ?? null }),
        });
      case ActionTypes.SHIPPING_SELECT: {
        const exists = state.shipping.result?.options?.some((o) => o.id === action.optionId);
        if (!exists || state.shipping.selectedId === action.optionId) return state;
        return Object.freeze({ ...state, shipping: Object.freeze({ ...state.shipping, selectedId: action.optionId }) });
      }
      case ActionTypes.SHIPPING_CLEAR:
        if (!state.shipping.result) return state;
        return Object.freeze({ ...state, shipping: Object.freeze({ result: null, selectedId: null }) });
      default:
        return state;
    }
  };
}

/** Seleciona o valor do frete escolhido (ou null). @param {AppState} state */
export function selectShippingCents(state) {
  const { result, selectedId } = state.shipping;
  const option = result?.options?.find((o) => o.id === selectedId);
  return option ? option.priceCents : null;
}

