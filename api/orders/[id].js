/**
 * api/orders/[id].js — Endpoint Serverless para consulta de pedido por ID dinâmico com proteção contra IDOR.
 */
import { ordersRepository } from '../../server/ordersRepository.js';
import { sanitizeOrderOutput } from '../../server/orderService.js';
import { rateLimiter } from '../../server/rateLimiter.js';

export default async function handler(req, res) {
  const clientIp = rateLimiter.getClientIp(req);

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  }

  // Rate limit: 60 consultas por minuto
  const limit = rateLimiter.check(`get_order_id:${clientIp}`, 60, 60000);
  if (!limit.allowed) {
    return res.status(429).json({ ok: false, error: 'Limite de consultas excedido.' });
  }

  try {
    let id = req.query?.id;
    if (!id && req.url) {
      const match = req.url.match(/\/api\/orders\/([A-Za-z0-9_-]+)/);
      if (match) id = match[1];
    }

    const urlObj = new URL(req.url, 'http://localhost');
    const token =
      req.query?.token ||
      urlObj.searchParams.get('token') ||
      req.headers['x-order-token'] ||
      '';

    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID do pedido não informado.' });
    }

    if (!token) {
      return res.status(403).json({
        ok: false,
        error: 'Acesso não autorizado: o token de segurança do pedido é obrigatório.',
      });
    }

    const order = await ordersRepository.findById(id);
    if (!order) {
      return res.status(404).json({ ok: false, error: 'Pedido não localizado.' });
    }

    if (order.orderToken !== token) {
      return res.status(403).json({
        ok: false,
        error: 'Acesso negado: token de validação inválido para este pedido.',
      });
    }

    return res.status(200).json({
      ok: true,
      order: sanitizeOrderOutput(order),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Erro interno ao consultar pedido.' });
  }
}
