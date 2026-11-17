/**
 * Frete — Fachada do domínio que delega para o shippingService desacoplado.
 */
import { sanitizeCep, maskCep, validateCep, calculateShipping } from './shippingService.js';

export { sanitizeCep, maskCep, validateCep, calculateShipping };

/**
 * Função de simulação legada (mantida para compatibilidade com a store e testes existentes).
 * @param {string} digits
 */
export function simulateShipping(digits) {
  const res = calculateShipping(digits);
  if (!res.isValid) return null;
  return Object.freeze({
    cep: res.cep,
    regionLabel: res.regionLabel,
    isSimulation: true,
    options: Object.freeze(
      res.options.map((o) =>
        Object.freeze({
          id: o.id,
          label: `${o.name} (simulada)`,
          priceCents: o.priceCents,
          days: o.estimatedDays,
        })
      )
    ),
  });
}
