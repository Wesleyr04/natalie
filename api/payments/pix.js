/**
 * api/payments/pix.js — Endpoint Serverless para geração de cobrança Pix via PagueZy (ou fallback Asaas).
 */
import { processPixPayment } from '../../server/paymentService.js';
import { ordersRepository } from '../../server/ordersRepository.js';
import { sanitizeOrderOutput } from '../../server/orderService.js';
import { rateLimiter } from '../../server/rateLimiter.js';

export default async function handler(req, res) {
  const clientIp = rateLimiter.getClientIp(req);

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  // Rate limit: 15 gerações de Pix por minuto por IP
  const limit = rateLimiter.check(`post_pix:${clientIp}`, 15, 60000);
  if (!limit.allowed) {
    return res.status(429).json({ ok: false, error: 'Muitas solicitações de Pix. Aguarde um momento.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { orderId, orderToken } = body;

    if (!orderId) {
      return res.status(400).json({ ok: false, error: 'orderId é obrigatório.' });
    }

    // Se orderToken foi enviado, valida para garantir autorização de quem gerou o pedido
    if (orderToken) {
      const order = await ordersRepository.findById(orderId);
      if (order && order.orderToken !== orderToken) {
        return res.status(403).json({ ok: false, error: 'Acesso negado: token do pedido inválido.' });
      }
    }

    const result = await processPixPayment(orderId);
    return res.status(200).json({
      ok: true,
      order: sanitizeOrderOutput(result.order),
      pix: result.pix,
    });
  } catch (err) {
    const status = err.status || 400;
    return res.status(status).json({
      ok: false,
      error: err.message || 'Erro ao gerar cobrança Pix.',
    });
  }
}
