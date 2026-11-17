/**
 * shippingService — Módulo desacoplado de cálculo de frete por CEP.
 *
 * Arquitetura e Regra de Negócio:
 * - Totalmente isolado da camada de UI.
 * - Assinatura padronizada: calculateShipping(cep, items, addressDetails?).
 * - Regra comercial vigente: Para qualquer CEP válido consultado, o frete retornado é R$ 0,00 (Gratuito).
 * - Prazos e regiões operam em modo de simulação interna transparente até futura integração com transportadora.
 */

/** Regiões postais pelo primeiro dígito do CEP (estrutura pública dos Correios). */
const CEP_REGIONS = Object.freeze([
  { digit: '0', label: 'Grande São Paulo', zone: 1, days: [2, 4] },
  { digit: '1', label: 'Interior e litoral de SP', zone: 1, days: [3, 5] },
  { digit: '2', label: 'RJ e ES', zone: 2, days: [3, 6] },
  { digit: '3', label: 'MG', zone: 2, days: [4, 7] },
  { digit: '4', label: 'BA e SE', zone: 3, days: [5, 8] },
  { digit: '5', label: 'PE, AL, PB e RN', zone: 3, days: [5, 9] },
  { digit: '6', label: 'CE, PI, MA, PA, AM, AC, AP e RR', zone: 4, days: [7, 12] },
  { digit: '7', label: 'DF, GO, TO, MT, MS e RO', zone: 3, days: [4, 8] },
  { digit: '8', label: 'PR e SC', zone: 2, days: [3, 6] },
  { digit: '9', label: 'RS', zone: 2, days: [4, 7] },
]);

/**
 * Mantém apenas dígitos numéricos, limitados a 8.
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeCep(value) {
  return String(value ?? '').replace(/\D/g, '').slice(0, 8);
}

/**
 * Aplica máscara 00000-000.
 * @param {unknown} value
 * @returns {string}
 */
export function maskCep(value) {
  const d = sanitizeCep(value);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/**
 * Valida formato do CEP (exatamente 8 dígitos, rejeita números repetidos).
 * @param {unknown} value
 * @returns {{ valid: true, digits: string } | { valid: false, reason: string }}
 */
export function validateCep(value) {
  const digits = sanitizeCep(value);
  if (digits.length === 0) return { valid: false, reason: 'Informe um CEP para calcular o frete.' };
  if (digits.length !== 8) return { valid: false, reason: 'O CEP deve conter 8 dígitos (formato 00000-000).' };
  if (/^(\d)\1{7}$/.test(digits)) return { valid: false, reason: 'CEP inválido. Verifique os dígitos informados.' };
  return { valid: true, digits };
}

/**
 * @typedef {Object} ShippingOption
 * @property {string} id
 * @property {string} name
 * @property {number} priceCents
 * @property {string} priceFormatted
 * @property {[number, number]} estimatedDays
 * @property {boolean} isSimulated
 */

/**
 * @typedef {Object} ShippingCalculationResult
 * @property {boolean} isValid
 * @property {string} [error]
 * @property {string} [cep]
 * @property {string} [regionLabel]
 * @property {{ number: string, complement: string }} [addressDetails]
 * @property {boolean} isSimulated
 * @property {ReadonlyArray<ShippingOption>} options
 */

/**
 * Calcula opções de frete para um CEP.
 * Ponto de extensão preparado para futuras integrações de APIs de transportadoras.
 *
 * @param {unknown} cep
 * @param {ReadonlyArray<any>} [items]
 * @param {{ number?: string, complement?: string }} [addressDetails]
 * @returns {ShippingCalculationResult}
 */
export function calculateShipping(cep, items = [], addressDetails = {}) {
  const check = validateCep(cep);
  if (!check.valid) {
    return {
      isValid: false,
      error: check.reason,
      isSimulated: true,
      options: [],
    };
  }

  const region = CEP_REGIONS.find((r) => r.digit === check.digits[0]);
  const regionLabel = region ? region.label : 'Brasil';
  const estimatedDays = region ? region.days : [4, 8];

  // Regra comercial vigente da Nataliê: Frete Grátis (R$ 0,00) para todo CEP válido consultado
  const standardOption = Object.freeze({
    id: 'padrao',
    name: 'Entrega Padrão',
    priceCents: 0,
    priceFormatted: 'Grátis',
    estimatedDays: Object.freeze([...estimatedDays]),
    isSimulated: true,
  });

  return Object.freeze({
    isValid: true,
    cep: maskCep(check.digits),
    regionLabel,
    addressDetails: Object.freeze({
      number: String(addressDetails?.number ?? '').trim().slice(0, 10),
      complement: String(addressDetails?.complement ?? '').trim().slice(0, 40),
    }),
    isSimulated: true,
    options: Object.freeze([standardOption]),
  });
}
