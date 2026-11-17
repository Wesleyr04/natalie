/**
 * Repositório do carrinho.
 *
 * Os dados do localStorage são tratados como NÃO CONFIÁVEIS:
 * - limite de tamanho do JSON bruto;
 * - verificação de estrutura, versão e tipos;
 * - descarte de produtos inexistentes;
 * - normalização de quantidades e remoção de duplicados;
 * - recuperação segura (carrinho vazio) em caso de dados corrompidos.
 */

const SCHEMA_VERSION = 1;
const MAX_RAW_LENGTH = 20000;
const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

/**
 * @typedef {'ok'|'empty'|'corrupted'|'sanitized'} LoadStatus
 */

/**
 * Valida e normaliza um valor desconhecido como lista de itens.
 * @param {unknown} data
 * @param {(id: string) => boolean} productExists
 * @param {{ maxQuantity: number, maxLines: number }} limits
 * @returns {{ items: ReadonlyArray<{productId: string, quantity: number}>, sanitized: boolean } | null}
 */
export function parseCartPayload(data, productExists, limits) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null;
  const record = /** @type {Record<string, unknown>} */ (data);
  if (record.version !== SCHEMA_VERSION || !Array.isArray(record.items)) return null;

  let sanitized = false;
  /** @type {Map<string, number>} */
  const merged = new Map();

  for (const entry of record.items) {
    if (entry === null || typeof entry !== 'object') { sanitized = true; continue; }
    const { productId, quantity } = /** @type {Record<string, unknown>} */ (entry);
    if (typeof productId !== 'string' || !ID_PATTERN.test(productId) || !productExists(productId)) {
      sanitized = true;
      continue;
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1) {
      sanitized = true;
      continue;
    }
    const previous = merged.get(productId) ?? 0;
    if (previous) sanitized = true;
    let q = previous + quantity;
    if (q > limits.maxQuantity) { q = limits.maxQuantity; sanitized = true; }
    merged.set(productId, q);
  }

  let items = [...merged.entries()].map(([productId, quantity]) => Object.freeze({ productId, quantity }));
  if (items.length > limits.maxLines) {
    items = items.slice(0, limits.maxLines);
    sanitized = true;
  }
  return { items: Object.freeze(items), sanitized };
}

/**
 * @param {ReturnType<import('./safeStorage.js').createSafeStorage>} storage
 * @param {string} key
 * @param {(id: string) => boolean} productExists
 * @param {{ maxQuantity: number, maxLines: number }} limits
 */
export function createCartRepository(storage, key, productExists, limits) {
  return Object.freeze({
    /** @returns {{ items: ReadonlyArray<{productId: string, quantity: number}>, status: LoadStatus }} */
    load() {
      const raw = storage.read(key);
      if (raw === null || raw === '') return { items: Object.freeze([]), status: 'empty' };
      if (raw.length > MAX_RAW_LENGTH) {
        storage.remove(key);
        return { items: Object.freeze([]), status: 'corrupted' };
      }
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        storage.remove(key);
        return { items: Object.freeze([]), status: 'corrupted' };
      }
      const parsed = parseCartPayload(data, productExists, limits);
      if (!parsed) {
        storage.remove(key);
        return { items: Object.freeze([]), status: 'corrupted' };
      }
      return { items: parsed.items, status: parsed.sanitized ? 'sanitized' : 'ok' };
    },

    /** @param {ReadonlyArray<{productId: string, quantity: number}>} items */
    save(items) {
      const payload = {
        version: SCHEMA_VERSION,
        items: items.map(({ productId, quantity }) => ({ productId, quantity })),
      };
      return storage.write(key, JSON.stringify(payload));
    },
  });
}

