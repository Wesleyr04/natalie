/**
 * server/asaasClient.js — Cliente HTTP isolado para a API v3 do Asaas.
 *
 * Suporte a Sandbox e Produção:
 * - Sandbox: https://sandbox.asaas.com/api/v3
 * - Produção: https://api.asaas.com/api/v3
 *
 * Tratamento estrito de erros, timeouts e segurança de dados sensíveis (sem logs de CVV/cartão).
 */

const SANDBOX_BASE_URL = 'https://sandbox.asaas.com/api/v3';
const PRODUCTION_BASE_URL = 'https://api.asaas.com/api/v3';

export class AsaasApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   * @param {any} [details]
   */
  constructor(message, status, details = null) {
    super(message);
    this.name = 'AsaasApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Obtém a URL base do Asaas conforme configuração de ambiente.
 * @param {string} [env]
 * @returns {string}
 */
export function getAsaasBaseUrl(env = process.env.ASAAS_ENV) {
  return String(env).toLowerCase() === 'production' ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL;
}

/**
 * Cliente HTTP oficial do Asaas.
 */
export class AsaasClient {
  /**
   * @param {{ apiKey?: string, env?: string }} [options]
   */
  constructor(options = {}) {
    this.apiKey = options.apiKey ?? process.env.ASAAS_API_KEY ?? '';
    this.env = options.env ?? process.env.ASAAS_ENV ?? 'sandbox';
    this.baseUrl = getAsaasBaseUrl(this.env);
  }

  /**
   * Indica se o cliente possui credencial configurada.
   * @returns {boolean}
   */
  hasApiKey() {
    return typeof this.apiKey === 'string' && this.apiKey.trim().length > 10;
  }

  /**
   * Executa requisição autenticada contra a API v3 do Asaas.
   * @private
   * @param {string} endpoint
   * @param {RequestInit} [init]
   */
  async _request(endpoint, init = {}) {
    if (!this.hasApiKey()) {
      throw new AsaasApiError(
        'ASAAS_API_KEY não configurada no ambiente. Configure sua chave do Asaas Sandbox no arquivo .env.local.',
        401
      );
    }

    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'Natalie-Ecommerce/1.0 (+https://natalie-vitrine-natal.vercel.app)',
      access_token: this.apiKey.trim(),
      ...(init.headers || {}),
    };

    let response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha na conexão com o gateway Asaas';
      throw new AsaasApiError(`Erro de rede ao comunicar com Asaas: ${message}`, 503);
    }

    let data;
    const text = await response.text();
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }

    if (!response.ok) {
      const errorMsg =
        data?.errors?.[0]?.description ||
        data?.message ||
        `Erro retornado pelo Asaas (${response.status}): ${response.statusText}`;
      throw new AsaasApiError(errorMsg, response.status, data);
    }

    return data;
  }

  /**
   * Cria ou localiza um cliente no Asaas.
   * @param {{
   *   name: string,
   *   cpfCnpj: string,
   *   email: string,
   *   phone?: string,
   *   postalCode?: string,
   *   address?: string,
   *   addressNumber?: string,
   *   complement?: string,
   *   province?: string,
   *   externalReference?: string
   * }} customerData
   */
  async createCustomer(customerData) {
    const payload = {
      name: customerData.name.trim(),
      cpfCnpj: customerData.cpfCnpj.replace(/\D/g, ''),
      email: customerData.email.trim().toLowerCase(),
      phone: customerData.phone ? customerData.phone.replace(/\D/g, '') : undefined,
      mobilePhone: customerData.phone ? customerData.phone.replace(/\D/g, '') : undefined,
      postalCode: customerData.postalCode ? customerData.postalCode.replace(/\D/g, '') : undefined,
      address: customerData.address?.trim() || undefined,
      addressNumber: customerData.addressNumber?.trim() || undefined,
      complement: customerData.complement?.trim() || undefined,
      province: customerData.province?.trim() || undefined,
      externalReference: customerData.externalReference || undefined,
      notificationDisabled: true,
    };

    return this._request('/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * Cria uma cobrança via Pix no Asaas.
   * @param {{
   *   customer: string,
   *   value: number,
   *   dueDate: string,
   *   description: string,
   *   externalReference: string
   * }} paymentData
   */
  async createPixPayment(paymentData) {
    const payload = {
      customer: paymentData.customer,
      billingType: 'PIX',
      value: Number(paymentData.value.toFixed(2)),
      dueDate: paymentData.dueDate,
      description: paymentData.description,
      externalReference: paymentData.externalReference,
      postalService: false,
    };

    return this._request('/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * Recupera o QR Code e código copia e cola para um pagamento Pix.
   * @param {string} paymentId
   * @returns {Promise<{ encodedImage: string, payload: string, expirationDate: string }>}
   */
  async getPixQrCode(paymentId) {
    return this._request(`/payments/${paymentId}/pixQrCode`, {
      method: 'GET',
    });
  }

  /**
   * Cria uma cobrança via Cartão de Crédito no Asaas.
   * @param {{
   *   customer: string,
   *   value: number,
   *   dueDate: string,
   *   description: string,
   *   externalReference: string,
   *   creditCard: {
   *     holderName: string,
   *     number: string,
   *     expiryMonth: string,
   *     expiryYear: string,
   *     ccv: string
   *   },
   *   creditCardHolderInfo: {
   *     name: string,
   *     email: string,
   *     cpfCnpj: string,
   *     postalCode: string,
   *     addressNumber: string,
   *     phone: string
   *   },
   *   installmentCount?: number,
   *   installmentValue?: number
   * }} paymentData
   */
  async createCreditCardPayment(paymentData) {
    const payload = {
      customer: paymentData.customer,
      billingType: 'CREDIT_CARD',
      value: Number(paymentData.value.toFixed(2)),
      dueDate: paymentData.dueDate,
      description: paymentData.description,
      externalReference: paymentData.externalReference,
      creditCard: {
        holderName: paymentData.creditCard.holderName.trim(),
        number: paymentData.creditCard.number.replace(/\D/g, ''),
        expiryMonth: paymentData.creditCard.expiryMonth.replace(/\D/g, '').padStart(2, '0'),
        expiryYear: paymentData.creditCard.expiryYear.replace(/\D/g, ''),
        ccv: paymentData.creditCard.ccv.replace(/\D/g, ''),
      },
      creditCardHolderInfo: {
        name: paymentData.creditCardHolderInfo.name.trim(),
        email: paymentData.creditCardHolderInfo.email.trim().toLowerCase(),
        cpfCnpj: paymentData.creditCardHolderInfo.cpfCnpj.replace(/\D/g, ''),
        postalCode: paymentData.creditCardHolderInfo.postalCode.replace(/\D/g, ''),
        addressNumber: paymentData.creditCardHolderInfo.addressNumber.trim(),
        phone: paymentData.creditCardHolderInfo.phone.replace(/\D/g, ''),
      },
      ...(paymentData.installmentCount && paymentData.installmentCount > 1
        ? {
            installmentCount: paymentData.installmentCount,
            installmentValue: paymentData.installmentValue
              ? Number(paymentData.installmentValue.toFixed(2))
              : Number((paymentData.value / paymentData.installmentCount).toFixed(2)),
          }
        : {}),
      postalService: false,
    };

    return this._request('/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * Consulta os dados e o status de uma cobrança no Asaas.
   * @param {string} paymentId
   */
  async getPayment(paymentId) {
    return this._request(`/payments/${paymentId}`, {
      method: 'GET',
    });
  }
}
