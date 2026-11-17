/**
 * Formulário de simulação de frete por CEP (máscara, campos opcionais, validação e resultado).
 *
 * Desacoplado da regra de negócio, consumindo o shippingService.
 */
import { qs, cloneTemplate, field, setText } from './dom.js';
import { maskCep, validateCep, calculateShipping } from '../domain/shippingService.js';
import { formatBRL } from '../domain/money.js';

/**
 * @param {{
 *   onResult: (result: any) => void,
 *   onSelect: (optionId: string) => void,
 *   onClear: () => void,
 * }} handlers
 */
export function initShippingForm(handlers) {
  const form = /** @type {HTMLFormElement} */ (qs('[data-shipping-form]'));
  const input = /** @type {HTMLInputElement} */ (qs('[data-cep-input]'));
  const numberInput = /** @type {HTMLInputElement|null} */ (form.querySelector('[data-cep-number]'));
  const complementInput = /** @type {HTMLInputElement|null} */ (form.querySelector('[data-cep-complement]'));
  const submit = /** @type {HTMLButtonElement} */ (qs('[data-shipping-submit]'));
  const error = qs('[data-cep-error]');
  const resultBox = qs('[data-shipping-result]');
  const region = qs('[data-shipping-region]');
  const optionsEl = qs('[data-shipping-options]');

  let busy = false;
  let lastCep = '';
  /** @type {any} */
  let renderedResult = null;

  const setError = (msg) => {
    setText(error, msg);
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  input.addEventListener('input', () => {
    const masked = maskCep(input.value);
    if (input.value !== masked) input.value = masked;
    if (error.textContent) setError('');
    if (lastCep && masked.replace('-', '') !== lastCep) {
      lastCep = '';
      handlers.onClear();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    const check = validateCep(input.value);
    if (!check.valid) {
      setError(check.reason);
      input.focus();
      return;
    }

    busy = true;
    submit.disabled = true;
    setText(submit, 'Calculando…');

    const addressDetails = {
      number: numberInput ? numberInput.value : '',
      complement: complementInput ? complementInput.value : '',
    };

    setTimeout(() => {
      const calculation = calculateShipping(check.digits, [], addressDetails);
      busy = false;
      submit.disabled = false;
      setText(submit, 'Calcular');

      if (!calculation.isValid) {
        setError(calculation.error || 'Não foi possível consultar o frete para este CEP.');
        return;
      }

      lastCep = check.digits;
      setError('');

      // Formata para o formato esperado pelo reducer
      const result = {
        cep: calculation.cep,
        regionLabel: calculation.regionLabel,
        isSimulation: true,
        options: calculation.options.map((o) => ({
          id: o.id,
          label: o.name,
          priceCents: o.priceCents,
          days: o.estimatedDays,
          priceFormatted: o.priceFormatted,
        })),
      };

      handlers.onResult(result);
    }, 350);
  });

  optionsEl.addEventListener('change', (e) => {
    const radio = /** @type {HTMLInputElement} */ (e.target);
    if (radio.name === 'shipping-option') handlers.onSelect(radio.value);
  });

  return Object.freeze({
    /** @param {{ result: any|null, selectedId: string|null }} shipping */
    render(shipping) {
      const { result, selectedId } = shipping;
      resultBox.hidden = !result;
      if (!result) {
        renderedResult = null;
        optionsEl.replaceChildren();
        return;
      }
      if (result === renderedResult) {
        for (const radio of optionsEl.querySelectorAll('input[type="radio"]')) {
          /** @type {HTMLInputElement} */ (radio).checked = /** @type {HTMLInputElement} */ (radio).value === selectedId;
        }
        return;
      }
      renderedResult = result;
      setText(region, `Destino: ${result.cep} (${result.regionLabel}) — prazo estimado para demonstração`);
      const nodes = result.options.map((opt) => {
        const label = cloneTemplate('tpl-shipping-option');
        const radio = /** @type {HTMLInputElement} */ (qs('input', label));
        radio.value = opt.id;
        radio.checked = opt.id === selectedId;
        setText(field(label, 'label'), opt.label);
        setText(field(label, 'days'), `${opt.days[0]} a ${opt.days[1]} dias úteis (estimativa)`);
        setText(field(label, 'price'), opt.priceCents === 0 ? 'Grátis' : formatBRL(opt.priceCents));
        return label;
      });
      optionsEl.replaceChildren(...nodes);
    },
  });
}
