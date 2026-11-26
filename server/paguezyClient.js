/**
 * server/paguezyClient.js — Cliente HTTP isolado para a API v1 da PagueZy.
 *
 * Especificação Oficial PagueZy:
 * - Base URL: https://paguezy.com/api/v1 (configurável via PAGUEZY_API_URL)
 * - Endpoint PIX: POST /payments
 * - Headers obrigatórios:
 *   - Content-Type: application/json
 *   - X-Api-Key: credencial pública (pk_test_... em sandbox ou pk_live_... em produção)
 *   - X-Api-Secret: credencial secreta (sk_test_... ou sk_live_...)
 * - Body JSON (POST /payments):
 *   { "amount": 1500, "payment_method": "pix", ... }
 */

const DEFAULT_BASE_URL = 'https://paguezy.com/api/v1';

export class PaguezyApiError extends Error {
  constructor(message, status = 500, details = null) {
    super(message);
    this.name = 'PaguezyApiError';
    this.status = status;
    this.details = details;
  }
}

export class PaguezyClient {
  constructor(options = {}) {
    this.baseUrl = (options.baseUrl ?? process.env.PAGUEZY_API_URL ?? DEFAULT_BASE_URL).replace(/\/$/, '');
    this.apiKey = (options.apiKey ?? process.env.PAGUEZY_API_KEY ?? '').trim();
    this.apiSecret = (options.apiSecret ?? process.env.PAGUEZY_API_SECRET ?? '').trim();
    this.postbackUrl = (options.postbackUrl ?? process.env.PAGUEZY_POSTBACK_URL ?? '').trim();
    this.timeoutMs = options.timeoutMs ?? 15000;
  }

  hasCredentials() {
    return (
      typeof this.apiKey === 'string' &&
      this.apiKey.startsWith('pk_') &&
      typeof this.apiSecret === 'string' &&
      this.apiSecret.startsWith('sk_')
    );
  }

  isSandbox() {
    return this.apiKey.startsWith('pk_test_');
  }

  getHeaders() {
    return {
      'Content-Type': 'application/json',
      'X-Api-Key': this.apiKey,
      'X-Api-Secret': this.apiSecret,
    };
  }

  async _request(endpoint, init = {}) {
    if (!this.hasCredentials()) {
      throw new PaguezyApiError(
        'Credenciais da PagueZy ausentes ou inválidas (PAGUEZY_API_KEY e PAGUEZY_API_SECRET / X-Api-Key: pk_... e X-Api-Secret: sk_...).',
        401
      );
    }

    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${path}`;

    const headers = {
      'Content-Type': 'application/json',
      'X-Api-Key': this.apiKey,
      'X-Api-Secret': this.apiSecret,
      ...(init.headers || {}),
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new PaguezyApiError(`Tempo limite esgotado (${this.timeoutMs}ms) ao conectar na PagueZy.`, 504);
      }
      const msg = err instanceof Error ? err.message : 'Falha de conexão';
      throw new PaguezyApiError(`Erro de rede ao conectar na PagueZy: ${msg}`, 503);
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }

    if (!response.ok) {
      const errorMsg =
        data?.message ||
        data?.error ||
        `Erro retornado pela PagueZy (${response.status}): ${response.statusText}`;
      throw new PaguezyApiError(errorMsg, response.status, data);
    }

    return data;
  }

  /**
   * Cria cobrança PIX na PagueZy (POST /payments).
   * O valor "amount" é enviado em centavos conforme a especificação oficial.
   *
   * @param {{
   *   amount?: number,
   *   amountCents?: number,
   *   payment_method?: string,
   *   external_reference?: string,
   *   externalReference?: string,
   *   external_id?: string,
   *   postbackUrl?: string,
   *   postback_url?: string,
   *   description?: string,
   *   customer?: { name?: string, document?: string, cpf?: string, cpfCnpj?: string, email?: string, phone?: string }
   * }} paymentData
   */
  async createPixPayment(paymentData) {
    const rawAmount = paymentData?.amount ?? paymentData?.amountCents;
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new PaguezyApiError('Valor da cobrança PIX (amount) é obrigatório e deve ser positivo.', 400);
    }

    const extRef =
      paymentData.external_reference ??
      paymentData.externalReference ??
      paymentData.external_id;

    const payload = {
      amount: Math.round(rawAmount),
      payment_method: paymentData.payment_method || 'pix',
      ...(extRef ? { external_reference: String(extRef) } : {}),
      ...(paymentData.description ? { description: String(paymentData.description) } : {}),
    };

    const postback = (
      paymentData.postbackUrl ??
      paymentData.postback_url ??
      this.postbackUrl ??
      ''
    ).trim();

    if (postback) {
      payload.postbackUrl = postback;
    }

    if (paymentData.customer) {
      const c = paymentData.customer;
      const cleanDoc = String(c.document ?? c.cpf ?? c.cpfCnpj ?? '').replace(/\D/g, '');
      const cleanPhone = String(c.phone ?? '').replace(/\D/g, '');

      payload.customer = {
        ...(c.name ? { name: c.name.trim() } : {}),
        ...(cleanDoc ? { document: cleanDoc } : {}),
        ...(c.email ? { email: c.email.trim().toLowerCase() } : {}),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
      };
    }

    const response = await this._request('/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    return response;
  }

  /**
   * Consulta os dados de uma cobrança existente na PagueZy.
   * @param {string} transactionId
   */
  async getPayment(transactionId) {
    if (!transactionId) {
      throw new PaguezyApiError('ID da transação é obrigatório.', 400);
    }
    return this._request(`/payments/${transactionId}`, {
      method: 'GET',
    });
  }

  /**
   * Simula a aprovação do pagamento em ambiente Sandbox (POST /payments/{id}/simulate-paid).
   * @param {string} transactionId
   */
  async simulatePaid(transactionId) {
    if (!this.isSandbox()) {
      throw new PaguezyApiError('Simulação de pagamento permitida apenas em ambiente Sandbox (pk_test_...).', 403);
    }
    return this._request(`/payments/${transactionId}/simulate-paid`, {
      method: 'POST',
    });
  }

  /**
   * Extrai com resiliência os dados normalizados de PIX a partir de payloads da PagueZy.
   * @param {any} apiResponse
   */
  static normalizePixResponse(apiResponse) {
    const root = apiResponse?.data || apiResponse || {};
    const pixObj = root.pix || root.pix_data || root.payment_method_data || {};

    const rawId = root.id ?? root.transaction_id ?? root.payment_id;
    const paymentId = rawId !== undefined && rawId !== null ? String(rawId).trim() : '';

    if (!paymentId) {
      throw new PaguezyApiError('Identificador de cobrança ausente na resposta da PagueZy.', 502);
    }

    const status = String(root.status || 'pending').toUpperCase();
    const amountCents = Number(root.amount || root.amount_cents || 0);

    const paymentUrl = String(
      root.payment_url ||
      pixObj.payment_url ||
      root.paymentUrl ||
      pixObj.paymentUrl ||
      ''
    ).trim();

    // Separação estrita: imagem QR Code Base64
    let rawQrCandidate =
      pixObj.qr_code_base64 ||
      pixObj.qrcode_base64 ||
      pixObj.encodedImage ||
      root.qr_code_base64 ||
      root.qrcode_base64 ||
      '';

    // Se ainda não encontrou em campos explícitos de base64, verificar se qr_code/qrcode contém base64 ou data: URI
    if (!rawQrCandidate) {
      const genericCandidate = String(pixObj.qr_code || root.qr_code || pixObj.qrcode || root.qrcode || '').trim();
      if (genericCandidate.startsWith('data:image/') || genericCandidate.startsWith('data:')) {
        rawQrCandidate = genericCandidate;
      }
    }

    let pixQrCodeBase64 = String(rawQrCandidate || '').trim();

    if (pixQrCodeBase64.startsWith('data:')) {
      const commaIdx = pixQrCodeBase64.indexOf(',');
      if (commaIdx !== -1) {
        pixQrCodeBase64 = pixQrCodeBase64.slice(commaIdx + 1).trim();
      }
    }

    // Separação estrita: código Copia e Cola EMV
    const pixCopyPaste = String(
      pixObj.pix_copy_paste ||
      pixObj.copy_paste ||
      pixObj.emv ||
      pixObj.qrcode ||
      pixObj.qrcode_text ||
      pixObj.payload ||
      pixObj.code ||
      root.pix_copy_paste ||
      root.copy_paste ||
      root.emv ||
      root.pix_code ||
      ''
    ).trim();

    const pixExpiration =
      pixObj.expiration_date ||
      pixObj.expires_at ||
      root.expiration_date ||
      root.expires_at ||
      new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    return {
      paymentId,
      status,
      amountCents,
      paymentUrl,
      qrCodeBase64: pixQrCodeBase64,
      pixQrCodeBase64,
      copyPaste: pixCopyPaste,
      pixCopyPaste,
      expirationDate: pixExpiration,
      pixExpiration,
    };
  }
}

/**
 * Normaliza a resposta da API PagueZy (função auxiliar nomeada).
 * @param {any} apiResponse
 */
export function normalizePixResponse(apiResponse) {
  return PaguezyClient.normalizePixResponse(apiResponse);
}
