/**
 * Store mínimo e previsível (padrão reducer + assinantes).
 *
 * Idempotência: ações que carregam `requestId` são processadas no máximo
 * uma vez. Repetições acidentais (duplo clique, eventos duplicados) com o
 * mesmo `requestId` são ignoradas.
 */

const MAX_TRACKED_REQUESTS = 200;

/**
 * @template S
 * @param {(state: S, action: any) => S} reducer
 * @param {S} initialState
 */
export function createStore(reducer, initialState) {
  let state = initialState;
  /** @type {Set<(state: S, prev: S, action: any) => void>} */
  const listeners = new Set();
  /** @type {Set<string>} */
  const processed = new Set();
  let dispatching = false;

  return Object.freeze({
    getState: () => state,

    /**
     * @param {{ type: string, requestId?: string, [k: string]: unknown }} action
     * @returns {boolean} false quando a ação foi ignorada por duplicidade.
     */
    dispatch(action) {
      if (dispatching) throw new Error('Não é permitido despachar ações dentro do reducer.');
      if (action.requestId) {
        if (processed.has(action.requestId)) return false;
        processed.add(action.requestId);
        if (processed.size > MAX_TRACKED_REQUESTS) {
          processed.delete(processed.values().next().value);
        }
      }
      const prev = state;
      try {
        dispatching = true;
        state = reducer(state, action);
      } finally {
        dispatching = false;
      }
      if (state !== prev) listeners.forEach((fn) => fn(state, prev, action));
      return true;
    },

    /** @param {(state: S, prev: S, action: any) => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  });
}

/** Gera um identificador único de requisição. */
export function createRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

