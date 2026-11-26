/**
 * js/ui/checkout.js — Checkout Transparente Nataliê integrado ao Gateway Asaas.
 *
 * Funcionalidades:
 * - Formulário de Identificação e Entrega com validação estrita.
 * - Máscaras dinâmicas para CPF, Telefone, CEP, Cartão de Crédito e Validade.
 * - Validação de algoritmo de Luhn e detecção visual da bandeira do cartão.
 * - Aba Pix com geração de QR Code dinâmico, código Copia e Cola e Polling automático.
 * - Aba Cartão com parcelamento em até 6x sem juros (PCI-DSS compliant).
 * - Tela de confirmação de sucesso com detalhes do pedido.
 */
import { qs, qsa, setText } from './dom.js';
import { formatBRL } from '../domain/money.js';
import { generateQrSvg, buildQrCodeDataUrl } from '../domain/qrcode.js';

/**
 * Validação de dígitos verificadores de CPF.
 * @param {string} cpfRaw
 * @returns {boolean}
 */
export function isValidCpf(cpfRaw) {
  const digits = String(cpfRaw ?? '').replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== Number(digits[10])) return false;

  return true;
}

/**
 * Algoritmo de Luhn para validação de número de cartão de crédito.
 * @param {string} cardNumber
 * @returns {boolean}
 */
export function isValidCardNumber(cardNumber) {
  const digits = String(cardNumber ?? '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

/**
 * Detecção da bandeira aproximada pelo prefixo.
 * @param {string} cardNumber
 * @returns {string}
 */
export function detectCardBrand(cardNumber) {
  const d = String(cardNumber ?? '').replace(/\D/g, '');
  if (/^(4011|438935|451416|4576|504175|627780|636297|636368|5067|5090)/.test(d)) return 'ELO';
  if (/^3841/.test(d)) return 'HIPERCARD';
  if (/^3[47]/.test(d)) return 'AMEX';
  if (/^(6011|65|64[4-9])/.test(d)) return 'DISCOVER';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'MASTERCARD';
  if (/^4/.test(d)) return 'VISA';
  return 'CARTÃO';
}

/**
 * Aplica máscara de CPF: 000.000.000-00
 * @param {string} v
 */
function maskCpf(v) {
  return v
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/**
 * Aplica máscara de telefone: (00) 00000-0000 ou (00) 0000-0000
 * @param {string} v
 */
function maskPhone(v) {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length > 10) {
    return d.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (d.length > 5) {
    return d.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3');
  }
  if (d.length > 2) {
    return d.replace(/^(\d{2})(\d{0,5})$/, '($1) $2');
  }
  return d;
}

/**
 * Aplica máscara de CEP: 00000-000
 * @param {string} v
 */
function maskCep(v) {
  return v
    .replace(/\D/g, '')
    .slice(0, 8)
    .replace(/^(\d{5})(\d{1,3})$/, '$1-$2');
}

/**
 * Aplica máscara de cartão de crédito: 0000 0000 0000 0000
 * @param {string} v
 */
function maskCardNumber(v) {
  return v
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();
}

/**
 * Aplica máscara de validade do cartão: MM/AA
 * @param {string} v
 */
function maskExpiry(v) {
  return v
    .replace(/\D/g, '')
    .slice(0, 4)
    .replace(/^(\d{2})(\d{1,2})$/, '$1/$2');
}

/**
 * @param {{
 *   getSnapshot: () => { signature: string, count: number, totalCents: number, blocked: boolean },
 *   getState: () => import('../state/reducer.js').AppState,
 *   getTotals: () => { subtotalCents: number, shippingCents: number|null, totalCents: number, hasUnavailable: boolean },
 *   clearCart: () => void,
 *   toast?: { show: (msg: string, opt?: any) => void },
 *   catalog: Map<string, any>
 * }} deps
 */
export function initCheckout(deps) {
  const dialog = /** @type {HTMLDialogElement} */ (qs('#checkout-dialog'));
  if (!dialog) return { start: () => {} };

  // Elementos do Checkout
  const errorAlert = qs('[data-checkout-error]', dialog);
  const viewForm = qs('[data-checkout-view="form"]', dialog);
  const viewPix = qs('[data-checkout-view="pix-pending"]', dialog);
  const viewSuccess = qs('[data-checkout-view="success"]', dialog);

  // Inputs de Dados
  const nameInput = /** @type {HTMLInputElement} */ (qs('#checkout-name', dialog));
  const cpfInput = /** @type {HTMLInputElement} */ (qs('#checkout-cpf', dialog));
  const emailInput = /** @type {HTMLInputElement} */ (qs('#checkout-email', dialog));
  const phoneInput = /** @type {HTMLInputElement} */ (qs('#checkout-phone', dialog));

  // Inputs de Endereço
  const cepInput = /** @type {HTMLInputElement} */ (qs('#checkout-cep', dialog));
  const streetInput = /** @type {HTMLInputElement} */ (qs('#checkout-street', dialog));
  const numberInput = /** @type {HTMLInputElement} */ (qs('#checkout-number', dialog));
  const complementInput = /** @type {HTMLInputElement} */ (qs('#checkout-complement', dialog));
  const neighborhoodInput = /** @type {HTMLInputElement} */ (qs('#checkout-neighborhood', dialog));
  const cityInput = /** @type {HTMLInputElement} */ (qs('#checkout-city', dialog));
  const stateInput = /** @type {HTMLInputElement} */ (qs('#checkout-state', dialog));

  // Abas de Pagamento
  const tabPix = qs('#tab-pix', dialog);
  const tabCard = qs('#tab-card', dialog);
  const panelPix = qs('#panel-pix', dialog);
  const panelCard = qs('#panel-card', dialog);

  // Inputs do Cartão (opcionais sob bloqueio preventivo PCI DSS)
  const cardNumberInput = /** @type {HTMLInputElement|null} */ (dialog.querySelector('#checkout-card-number'));
  const cardBrandBadge = dialog.querySelector('[data-card-brand-badge]');
  const cardNameInput = /** @type {HTMLInputElement|null} */ (dialog.querySelector('#checkout-card-name'));
  const cardExpiryInput = /** @type {HTMLInputElement|null} */ (dialog.querySelector('#checkout-card-expiry'));
  const cardCcvInput = /** @type {HTMLInputElement|null} */ (dialog.querySelector('#checkout-card-ccv'));
  const installmentsSelect = /** @type {HTMLSelectElement|null} */ (dialog.querySelector('#checkout-card-installments'));

  // Resumo Lateral
  const summaryItemsContainer = qs('[data-checkout-summary-items]', dialog);
  const summarySubtotal = qs('[data-checkout-summary-subtotal]', dialog);
  const summaryShipping = qs('[data-checkout-summary-shipping]', dialog);
  const summaryTotal = qs('[data-checkout-summary-total]', dialog);

  // Elementos do Pix
  const pixQrImg = /** @type {HTMLImageElement} */ (qs('[data-pix-qr-image]', dialog));
  const pixValueText = qs('[data-pix-value]', dialog);
  const pixCopyInput = /** @type {HTMLInputElement} */ (qs('[data-pix-copy-input]', dialog));

  // Elementos de Sucesso
  const successOrderId = qs('[data-success-order-id]', dialog);
  const successCustomerName = qs('[data-success-customer-name]', dialog);
  const successPaymentMethod = qs('[data-success-payment-method]', dialog);
  const successTotal = qs('[data-success-total]', dialog);

  // Botões de Ação
  const submitPixBtn = /** @type {HTMLButtonElement} */ (qs('[data-action="submit-pix"]', dialog));
  const submitCardBtn = /** @type {HTMLButtonElement|null} */ (dialog.querySelector('[data-action="submit-card"]'));
  const copyPixBtn = qs('[data-action="copy-pix"]', dialog);
  const checkPixBtn = qs('[data-action="check-pix-status"]', dialog);
  const backToFormBtn = qs('[data-action="back-to-form"]', dialog);
  const searchCepBtn = qs('[data-action="search-cep"]', dialog);
  const closeBtn = qs('[data-action="close-checkout"]', dialog);
  const finishBtn = qs('[data-action="finish-checkout"]', dialog);

  // Estado interno do checkout
  let currentMethod = 'pix';
  let activeOrderId = null;
  let activeOrderToken = null;
  let pollingInterval = null;
  let isSubmitting = false;

  const switchToPixBtn = qs('[data-action="switch-to-pix"]', dialog);
  switchToPixBtn?.addEventListener('click', () => selectTab('pix'));

  // ----- Funções de Máscara em Tempo Real -----
  cpfInput?.addEventListener('input', (e) => {
    cpfInput.value = maskCpf(cpfInput.value);
    clearFieldError('cpf');
  });

  phoneInput?.addEventListener('input', (e) => {
    phoneInput.value = maskPhone(phoneInput.value);
    clearFieldError('phone');
  });

  cepInput?.addEventListener('input', (e) => {
    cepInput.value = maskCep(cepInput.value);
    clearFieldError('postalCode');
  });

  cardNumberInput?.addEventListener('input', (e) => {
    cardNumberInput.value = maskCardNumber(cardNumberInput.value);
    const brand = detectCardBrand(cardNumberInput.value);
    if (cardBrandBadge) setText(cardBrandBadge, brand);
    clearFieldError('cardNumber');
  });

  cardExpiryInput?.addEventListener('input', (e) => {
    cardExpiryInput.value = maskExpiry(cardExpiryInput.value);
    clearFieldError('cardExpiry');
  });

  cardCcvInput?.addEventListener('input', (e) => {
    cardCcvInput.value = cardCcvInput.value.replace(/\D/g, '').slice(0, 4);
    clearFieldError('cardCcv');
  });

  // Limpa mensagens de erro ao digitar
  [nameInput, emailInput, streetInput, numberInput, neighborhoodInput, cityInput, stateInput, cardNameInput].forEach(
    (input) => {
      input?.addEventListener('input', () => {
        clearFieldError(input.name);
      });
    }
  );

  // ----- Alternância de Abas -----
  function selectTab(method) {
    currentMethod = method;
    if (method === 'pix') {
      tabPix?.classList.add('is-active');
      tabPix?.setAttribute('aria-selected', 'true');
      tabCard?.classList.remove('is-active');
      tabCard?.setAttribute('aria-selected', 'false');

      panelPix?.classList.add('is-active');
      panelPix?.removeAttribute('hidden');
      panelCard?.classList.remove('is-active');
      panelCard?.setAttribute('hidden', 'true');
    } else {
      tabCard?.classList.add('is-active');
      tabCard?.setAttribute('aria-selected', 'true');
      tabPix?.classList.remove('is-active');
      tabPix?.setAttribute('aria-selected', 'false');

      panelCard?.classList.add('is-active');
      panelCard?.removeAttribute('hidden');
      panelPix?.classList.remove('is-active');
      panelPix?.setAttribute('hidden', 'true');
    }
  }

  tabPix?.addEventListener('click', () => selectTab('pix'));
  tabCard?.addEventListener('click', () => selectTab('card'));

  // ----- Alternância de Telas (Views) -----
  function showView(viewName) {
    if (viewForm) viewForm.hidden = viewName !== 'form';
    if (viewPix) viewPix.hidden = viewName !== 'pix-pending';
    if (viewSuccess) viewSuccess.hidden = viewName !== 'success';
    hideError();
  }

  function showError(msg) {
    if (errorAlert) {
      setText(errorAlert, msg);
      errorAlert.hidden = false;
      errorAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function hideError() {
    if (errorAlert) {
      errorAlert.hidden = true;
      setText(errorAlert, '');
    }
  }

  function setFieldError(fieldName, msg) {
    const errorEl = qs(`[data-error-for="${fieldName}"]`, dialog);
    if (errorEl) setText(errorEl, msg);
  }

  function clearFieldError(fieldName) {
    const errorEl = qs(`[data-error-for="${fieldName}"]`, dialog);
    if (errorEl) setText(errorEl, '');
  }

  function clearAllErrors() {
    hideError();
    qsa('.field-error', dialog).forEach((el) => setText(el, ''));
  }

  // ----- Busca Automática de CEP (ViaCEP) -----
  async function handleSearchCep() {
    const cleanCep = cepInput.value.replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      setFieldError('postalCode', 'Informe um CEP válido com 8 dígitos.');
      return;
    }

    try {
      if (searchCepBtn) searchCepBtn.textContent = 'Buscando…';
      const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
      const data = await res.json();
      if (data.erro) {
        setFieldError('postalCode', 'CEP não encontrado.');
      } else {
        streetInput.value = data.logradouro || streetInput.value;
        neighborhoodInput.value = data.bairro || neighborhoodInput.value;
        cityInput.value = data.localidade || cityInput.value;
        stateInput.value = data.uf || stateInput.value;
        clearFieldError('postalCode');
        numberInput.focus();
      }
    } catch {
      // Falha de rede ou offline: deixa o usuário digitar manualmente
    } finally {
      if (searchCepBtn) searchCepBtn.textContent = 'Buscar';
    }
  }

  searchCepBtn?.addEventListener('click', handleSearchCep);
  cepInput?.addEventListener('blur', () => {
    const clean = cepInput.value.replace(/\D/g, '');
    if (clean.length === 8 && !streetInput.value) {
      handleSearchCep();
    }
  });

  // ----- Validação dos Formulários -----
  function validateCustomerAndAddress() {
    clearAllErrors();
    let hasError = false;

    if (!nameInput.value || nameInput.value.trim().length < 3) {
      setFieldError('name', 'Informe seu nome completo (mínimo de 3 caracteres).');
      hasError = true;
    }

    const cleanCpf = cpfInput.value.replace(/\D/g, '');
    if (!isValidCpf(cleanCpf)) {
      setFieldError('cpf', 'CPF inválido. Verifique os 11 dígitos.');
      hasError = true;
    }

    const cleanPhone = phoneInput.value.replace(/\D/g, '');
    if (cleanPhone.length < 10 || cleanPhone.length > 11) {
      setFieldError('phone', 'Informe telefone com DDD (10 ou 11 dígitos).');
      hasError = true;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(emailInput.value.trim())) {
      setFieldError('email', 'Informe um e-mail válido para confirmação.');
      hasError = true;
    }

    const cleanCep = cepInput.value.replace(/\D/g, '');
    if (cleanCep.length !== 8) {
      setFieldError('postalCode', 'Informe um CEP válido.');
      hasError = true;
    }

    if (!streetInput.value.trim()) {
      setFieldError('street', 'Logradouro / Rua é obrigatório.');
      hasError = true;
    }

    if (!numberInput.value.trim()) {
      setFieldError('number', 'Número é obrigatório.');
      hasError = true;
    }

    if (!neighborhoodInput.value.trim()) {
      setFieldError('neighborhood', 'Bairro é obrigatório.');
      hasError = true;
    }

    if (!cityInput.value.trim()) {
      setFieldError('city', 'Cidade é obrigatória.');
      hasError = true;
    }

    if (!stateInput.value.trim() || stateInput.value.trim().length !== 2) {
      setFieldError('state', 'UF com 2 letras.');
      hasError = true;
    }

    return !hasError;
  }

  function validateCreditCard() {
    let hasError = false;

    const cleanCard = cardNumberInput.value.replace(/\D/g, '');
    if (!isValidCardNumber(cleanCard)) {
      setFieldError('cardNumber', 'Número de cartão inválido.');
      hasError = true;
    }

    if (!cardNameInput.value || cardNameInput.value.trim().length < 3) {
      setFieldError('cardHolderName', 'Informe o nome completo impresso no cartão.');
      hasError = true;
    }

    const expiryMatch = cardExpiryInput.value.match(/^(\d{2})\/(\d{2})$/);
    if (!expiryMatch) {
      setFieldError('cardExpiry', 'Validade inválida (MM/AA).');
      hasError = true;
    } else {
      const month = parseInt(expiryMatch[1], 10);
      const year = 2000 + parseInt(expiryMatch[2], 10);
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;

      if (month < 1 || month > 12) {
        setFieldError('cardExpiry', 'Mês inválido (01 a 12).');
        hasError = true;
      } else if (year < currentYear || (year === currentYear && month < currentMonth)) {
        setFieldError('cardExpiry', 'Cartão vencido.');
        hasError = true;
      }
    }

    const cleanCcv = cardCcvInput.value.replace(/\D/g, '');
    if (cleanCcv.length < 3 || cleanCcv.length > 4) {
      setFieldError('cardCcv', 'CVV deve ter 3 ou 4 dígitos.');
      hasError = true;
    }

    return !hasError;
  }

  // ----- Montagem do Payload do Pedido -----
  function buildOrderPayload() {
    const state = deps.getState();
    const items = state.cart.map((c) => ({
      productId: c.productId,
      quantity: c.quantity,
    }));

    return {
      items,
      customer: {
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        cpfCnpj: cpfInput.value.replace(/\D/g, ''),
        phone: phoneInput.value.replace(/\D/g, ''),
      },
      shippingAddress: {
        postalCode: cepInput.value.replace(/\D/g, ''),
        street: streetInput.value.trim(),
        number: numberInput.value.trim(),
        complement: complementInput.value.trim(),
        neighborhood: neighborhoodInput.value.trim(),
        city: cityInput.value.trim(),
        state: stateInput.value.trim().toUpperCase(),
      },
    };
  }

  // ----- Polling de Confirmação do Pedido com Token de Autorização -----
  function startPolling(orderId) {
    stopPolling();
    activeOrderId = orderId;

    pollingInterval = setInterval(async () => {
      try {
        const tokenQuery = activeOrderToken ? `&token=${encodeURIComponent(activeOrderToken)}` : '';
        const res = await fetch(`/api/orders?id=${encodeURIComponent(orderId)}${tokenQuery}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data?.ok && (data.order?.status === 'CONFIRMED' || data.order?.status === 'RECEIVED')) {
          stopPolling();
          handleOrderSuccess(data.order, 'Pix');
        }
      } catch (e) {
        // Ignora erros temporários de rede no polling
      }
    }, 4000);
  }

  function stopPolling() {
    if (pollingInterval) {
      clearInterval(pollingInterval);
      pollingInterval = null;
    }
  }

  // ----- Finalização com Sucesso -----
  function handleOrderSuccess(order, methodLabel) {
    stopPolling();
    setText(successOrderId, order.id);
    setText(successCustomerName, order.customer.name);
    setText(successPaymentMethod, methodLabel);
    setText(successTotal, formatBRL(order.totalCents));

    // Limpa carrinho e armazenamento
    deps.clearCart();

    showView('success');
    if (deps.toast) {
      deps.toast.show('🎉 Pedido aprovado com sucesso!', { type: 'success' });
    }
  }

  // ----- Submissão de Pagamento PIX -----
  async function handleSubmitPix() {
    if (isSubmitting) return;
    if (!validateCustomerAndAddress()) {
      showError('Por favor, corrija os dados assinalados em vermelho antes de prosseguir.');
      return;
    }

    try {
      isSubmitting = true;
      submitPixBtn.disabled = true;
      submitPixBtn.textContent = 'Gerando cobrança Pix…';
      hideError();

      // 1. Criação do pedido com recálculo seguro no backend
      const orderPayload = buildOrderPayload();
      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.ok) {
        throw new Error(orderData.error || 'Erro ao registrar pedido.');
      }

      const order = orderData.order;
      activeOrderId = order.id;
      activeOrderToken = orderData.orderToken || order.orderToken;

      // 2. Geração da Cobrança Pix
      const pixRes = await fetch('/api/payments/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, orderToken: activeOrderToken }),
      });

      const pixData = await pixRes.json();
      if (!pixRes.ok || !pixData.ok) {
        throw new Error(pixData.error || 'Erro ao gerar chave Pix.');
      }

      const pix = pixData.pix;

      // Exibe os dados do Pix com resiliência total contra imagens vazias ou corrompidas
      const copyPaste = String(pix.copyPaste || pix.pixCopyPaste || '').trim();
      pixCopyInput.value = copyPaste;
      setText(pixValueText, formatBRL(pix.valueCents));

      const applyPixFallback = () => {
        if (!pixQrImg) return;
        pixQrImg.onerror = null;
        if (copyPaste) {
          try {
            const svg = generateQrSvg(copyPaste);
            pixQrImg.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            pixQrImg.removeAttribute('hidden');
            pixQrImg.style.display = '';
            return;
          } catch (err) {
            console.warn('[Checkout] Falha ao renderizar QR Code SVG local:', err);
          }
        }
        pixQrImg.removeAttribute('src');
        pixQrImg.style.display = 'none';
      };

      const qrSrc = buildQrCodeDataUrl(pix.qrCodeBase64 || pix.pixQrCodeBase64);
      if (qrSrc) {
        pixQrImg.removeAttribute('hidden');
        pixQrImg.style.display = '';
        pixQrImg.onerror = applyPixFallback;
        pixQrImg.src = qrSrc;
      } else {
        applyPixFallback();
      }

      showView('pix-pending');
      startPolling(order.id);
    } catch (err) {
      showError(err.message || 'Ocorreu um erro ao gerar o Pix. Verifique os dados e tente novamente.');
    } finally {
      isSubmitting = false;
      submitPixBtn.disabled = false;
      submitPixBtn.textContent = 'Gerar Chave e QR Code Pix';
    }
  }

  submitPixBtn?.addEventListener('click', handleSubmitPix);

  // ----- Submissão de Pagamento CARTÃO DE CRÉDITO -----
  async function handleSubmitCard() {
    if (isSubmitting) return;
    const isCustomerValid = validateCustomerAndAddress();
    const isCardValid = validateCreditCard();

    if (!isCustomerValid || !isCardValid) {
      showError('Por favor, confira os campos destacados antes de prosseguir.');
      return;
    }

    try {
      isSubmitting = true;
      if (submitCardBtn) {
        submitCardBtn.disabled = true;
        submitCardBtn.textContent = 'Processando pagamento…';
      }
      hideError();

      // 1. Criação do pedido com recálculo seguro no backend
      const orderPayload = buildOrderPayload();
      const orderRes = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderPayload),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.ok) {
        throw new Error(orderData.error || 'Erro ao registrar pedido.');
      }

      const order = orderData.order;

      // 2. Processamento com o Cartão no Asaas
      const expiryParts = cardExpiryInput.value.split('/');
      const cardPayload = {
        orderId: order.id,
        creditCard: {
          holderName: cardNameInput.value.trim(),
          number: cardNumberInput.value.replace(/\D/g, ''),
          expiryMonth: expiryParts[0].trim(),
          expiryYear: expiryParts[1].trim(),
          ccv: cardCcvInput.value.replace(/\D/g, ''),
          installmentCount: parseInt(installmentsSelect.value, 10) || 1,
        },
      };

      const cardRes = await fetch('/api/payments/credit-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cardPayload),
      });

      const cardData = await cardRes.json();
      if (!cardRes.ok || !cardData.ok || cardData.status !== 'CONFIRMED') {
        throw new Error(cardData.error || 'Pagamento com cartão não foi aprovado pelo emissor.');
      }

      const methodLabel = `Cartão de Crédito (${cardData.card.brand} •••• ${cardData.card.lastDigits})`;
      handleOrderSuccess(cardData.order, methodLabel);
    } catch (err) {
      showError(err.message || 'Não foi possível processar o cartão. Verifique os dados ou utilize o Pix.');
    } finally {
      isSubmitting = false;
      if (submitCardBtn) {
        submitCardBtn.disabled = false;
        submitCardBtn.textContent = 'Pagar com Cartão de Crédito';
      }
    }
  }

  submitCardBtn?.addEventListener('click', handleSubmitCard);

  // Botão Copiar Pix
  copyPixBtn?.addEventListener('click', async () => {
    if (!pixCopyInput.value) return;
    try {
      await navigator.clipboard.writeText(pixCopyInput.value);
      const label = qs('[data-copy-pix-label]', copyPixBtn);
      if (label) setText(label, 'Copiado!');
      if (deps.toast) deps.toast.show('Código Pix copiado para a área de transferência!', { type: 'info' });
      setTimeout(() => {
        if (label) setText(label, 'Copiar Código');
      }, 3000);
    } catch {
      pixCopyInput.select();
      document.execCommand('copy');
      if (deps.toast) deps.toast.show('Código Pix selecionado!', { type: 'info' });
    }
  });

  // Botão Verificar Pix Manualmente
  checkPixBtn?.addEventListener('click', async () => {
    if (!activeOrderId) return;
    checkPixBtn.disabled = true;
    checkPixBtn.textContent = 'Verificando…';
    try {
      const tokenQuery = activeOrderToken ? `&token=${encodeURIComponent(activeOrderToken)}` : '';
      const res = await fetch(`/api/orders?id=${encodeURIComponent(activeOrderId)}${tokenQuery}`);
      const data = await res.json();
      if (data?.ok && (data.order?.status === 'CONFIRMED' || data.order?.status === 'RECEIVED')) {
        handleOrderSuccess(data.order, 'Pix');
      } else {
        if (deps.toast) deps.toast.show('Ainda aguardando confirmação do banco.', { type: 'info' });
      }
    } catch {
      if (deps.toast) deps.toast.show('Não foi possível verificar no momento.', { type: 'error' });
    } finally {
      checkPixBtn.disabled = false;
      checkPixBtn.textContent = 'Já paguei / Verificar agora';
    }
  });

  // Botão Voltar para o Formulário a partir do Pix
  backToFormBtn?.addEventListener('click', () => {
    stopPolling();
    showView('form');
  });

  // Botão Fechar Modal
  closeBtn?.addEventListener('click', () => {
    stopPolling();
    dialog.close();
  });

  // Botão Concluir no Sucesso
  finishBtn?.addEventListener('click', () => {
    dialog.close();
    document.getElementById('produtos')?.scrollIntoView({ behavior: 'smooth' });
  });

  dialog.addEventListener('close', () => {
    stopPolling();
    document.documentElement.classList.remove('has-modal');
  });

  // ----- Abertura do Checkout -----
  /** @param {HTMLButtonElement} [button] */
  function start(button) {
    if (dialog.open) return;
    const snap = deps.getSnapshot();
    if (snap.count === 0 || snap.blocked) return;

    const state = deps.getState();
    const totals = deps.getTotals();

    // 1. Renderiza itens no resumo lateral do checkout
    if (summaryItemsContainer) {
      summaryItemsContainer.innerHTML = '';
      state.cart.forEach((item) => {
        const prod = deps.catalog.get(item.productId);
        if (!prod) return;
        const line = document.createElement('div');
        line.className = 'checkout-item-row';
        line.innerHTML = `
          <span class="checkout-item-name" title="${prod.name}">${item.quantity}x ${prod.name}</span>
          <strong>${formatBRL(prod.promotionalPriceCents ?? prod.priceCents * item.quantity)}</strong>
        `;
        summaryItemsContainer.appendChild(line);
      });
    }

    // 2. Preenche subtotais e totais
    setText(summarySubtotal, formatBRL(totals.subtotalCents));
    const shippingLabel = totals.shippingCents === 0 ? 'Grátis' : (totals.shippingCents ? formatBRL(totals.shippingCents) : 'Grátis');
    setText(summaryShipping, shippingLabel);
    setText(summaryTotal, formatBRL(totals.totalCents));

    // 3. Preenche parcelamento de 1x a 6x sem juros
    if (installmentsSelect) {
      installmentsSelect.innerHTML = '';
      for (let i = 1; i <= 6; i++) {
        const val = totals.totalCents / i;
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = `${i}x de ${formatBRL(val)} sem juros`;
        installmentsSelect.appendChild(opt);
      }
    }

    // 4. Preenche CEP se já tiver sido consultado no carrinho
    if (state.shipping?.result?.cep && !cepInput.value) {
      cepInput.value = maskCep(state.shipping.result.cep);
      handleSearchCep();
    }

    selectTab('pix');
    showView('form');
    document.documentElement.classList.add('has-modal');
    dialog.showModal();
  }

  return Object.freeze({
    start,
    selectTab,
    showView,
  });
}
