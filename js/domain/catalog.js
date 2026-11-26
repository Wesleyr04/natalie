/**
 * Regras de catálogo: filtros por categoria e busca textual. Funções puras.
 */
import { normalizeText } from './validation.js';

/**
 * @template {{ category: string, name: string, description: string }} P
 * @param {ReadonlyArray<P>} products
 * @param {{ category: string, query: string }} filter
 * @param {string} allCategoryId
 * @returns {P[]}
 */
export function filterProducts(products, filter, allCategoryId) {
  const terms = normalizeText(filter.query).split(' ').filter(Boolean);
  return products.filter((p) => {
    if (filter.category !== allCategoryId && p.category !== filter.category) return false;
    if (terms.length === 0) return true;
    const haystack = normalizeText(
      `${p.name} ${p.description} ${p.category} ${p.dimensions ?? ''} ${p.materials ?? ''} ${p.colors ?? ''} ${p.overview ?? ''} ${p.packageContents ?? ''}`
    );
    return terms.every((t) => haystack.includes(t));
  });
}

/**
 * Valida se o id de categoria existe; caso contrário retorna o padrão.
 * @param {unknown} id
 * @param {ReadonlyArray<{ id: string }>} categories
 * @param {string} fallback
 */
export function resolveCategory(id, categories, fallback) {
  return typeof id === 'string' && categories.some((c) => c.id === id) ? id : fallback;
}

/**
 * Indexa produtos por id.
 * @template {{ id: string }} P
 * @param {ReadonlyArray<P>} products
 * @returns {ReadonlyMap<string, P>}
 */
export function indexById(products) {
  return new Map(products.map((p) => [p.id, p]));
}

