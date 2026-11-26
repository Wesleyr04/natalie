/**
 * api/webhooks/asaas.js — Endpoint Serverless para recebimento de webhooks do Asaas.
 *
 * Valida o cabeçalho "asaas-access-token" contra ASAAS_WEBHOOK_TOKEN e garante idempotência.
 */
import { processAsaasWebhook } from '../../server/paymentService.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  try {
    const receivedToken =
      req.headers['asaas-access-token'] ||
      req.headers['asaas_access_token'] ||
      req.headers['authorization'] ||
      '';

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    const result = await processAsaasWebhook(receivedToken, body);

    return res.status(200).json({
      ok: true,
      result,
    });
  } catch (err) {
    const status = err.status || 400;
    return res.status(status).json({
      ok: false,
      error: err.message || 'Erro ao processar webhook do Asaas.',
    });
  }
}
