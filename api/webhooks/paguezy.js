/**
 * api/webhooks/paguezy.js — Endpoint Serverless para recebimento de webhooks da PagueZy.
 *
 * Preserva o rawBody (bodyParser: false) para validação criptográfica de assinatura
 * HMAC-SHA256 (header X-PagueZy-Signature), garantindo integridade e anti-tampering.
 */
import { processPaguezyWebhook } from '../../server/paymentService.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Lê o corpo bruto da requisição HTTP (suporta rawBody pré-existente, body em testes e streams).
 * @param {any} req
 * @returns {Promise<string>}
 */
export async function readRawBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');

  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }

  const chunks = [];
  if (typeof req[Symbol.asyncIterator] === 'function') {
    for await (const chunk of req) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
  }

  return chunks.length > 0 ? Buffer.concat(chunks).toString('utf8') : '';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  try {
    const rawBody = await readRawBody(req);
    let body;
    try {
      body = JSON.parse(rawBody || '{}');
    } catch {
      return res.status(400).json({ ok: false, error: 'Payload JSON inválido.' });
    }

    const headers = req.headers || {};
    const result = await processPaguezyWebhook(headers, body, rawBody);

    return res.status(200).json({
      ok: true,
      result,
    });
  } catch (err) {
    const status = err.status || 400;
    return res.status(status).json({
      ok: false,
      error: err.message || 'Erro ao processar webhook da PagueZy.',
    });
  }
}
