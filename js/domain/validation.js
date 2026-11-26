/**
 * Validações e normalizações puras de entradas externas.
 * Validação no cliente melhora a experiência, mas NÃO substitui a validação
 * no servidor em uma futura integração.
 */

/**
 * Converte um valor desconhecido em inteiro dentro de [min, max].
 * Retorna null se o valor não for um inteiro válido.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @returns {number|null}
 */
export function parseQuantity(value, min, max) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d{1,4}$/.test(trimmed)) return null;
    n = Number(trimmed);
  } else {
    return null;
  }
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/**
 * Limita um inteiro ao intervalo informado.
 * @param {number} n
 * @param {number} min
 * @param {number} max
 */
export function clampInt(n, min, max) {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * Remove acentos, caixa e espaços excedentes para comparação de textos.
 * @param {string} text
 */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_.,/\\()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Higieniza o termo de busca digitado pelo usuário:
 * remove caracteres de controle e limita o tamanho.
 * O resultado só é usado para comparação/`textContent`, nunca como HTML.
 * @param {unknown} input
 * @param {number} maxLength
 */
export function sanitizeSearchQuery(input, maxLength) {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>]/g, '')
    .slice(0, maxLength)
    .replace(/\s+/g, ' ')
    .trimStart();
}

