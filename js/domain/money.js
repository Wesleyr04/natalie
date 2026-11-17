/**
 * Utilitários monetários puros. Todos os valores trafegam em CENTAVOS.
 */

const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** @param {number} cents */
export function formatBRL(cents) {
  const safe = Number.isFinite(cents) ? cents : 0;
  return formatter.format(safe / 100);
}

/**
 * Preço efetivamente cobrado: promocional (se válido e menor) ou o preço cheio.
 * @param {{ priceCents: number, promoCents: number|null }} product
 */
export function effectivePriceCents(product) {
  const { priceCents, promoCents } = product;
  if (Number.isInteger(promoCents) && promoCents > 0 && promoCents < priceCents) return promoCents;
  return priceCents;
}

/**
 * Percentual de desconto arredondado (0 quando não há promoção válida).
 * @param {{ priceCents: number, promoCents: number|null }} product
 */
export function discountPercent(product) {
  const effective = effectivePriceCents(product);
  if (effective >= product.priceCents || product.priceCents <= 0) return 0;
  return Math.round((1 - effective / product.priceCents) * 100);
}

/**
 * Calcula o parcelamento demonstrativo.
 * A parcela é arredondada PARA CIMA para nunca subestimar o valor.
 * @param {number} cents
 * @param {{ maxInstallments: number, minInstallmentCents: number }} rules
 * @returns {{ count: number, valueCents: number } | null}
 */
export function computeInstallments(cents, rules) {
  if (!Number.isInteger(cents) || cents <= 0) return null;
  const byMinimum = Math.floor(cents / rules.minInstallmentCents);
  const count = Math.min(rules.maxInstallments, byMinimum);
  if (count < 2) return null;
  return { count, valueCents: Math.ceil(cents / count) };
}

