/**
 * api/orders.js — Endpoint Serverless para criação e consulta protegida de pedidos.
 *
 * Controles de Segurança:
 * - Rate Limiting por IP contra DoS e abusos.
 * - Proteção contra IDOR: requer `token` para consulta de pedidos.
 * - Higienização de PII em conformidade com LGPD (sanitizeOrderOutput).
 */
import { createOrder, sanitizeOrderOutput } from '../server/orderService.js';
import { ordersRepository } from '../server/ordersRepository.js';
import { rateLimiter } from '../server/rateLimiter.js';

export default async function handler(req, res) {
  const clientIp = rateLimiter.getClientIp(req);

  if (req.method === 'POST') {
    // Rate limit: 15 criações de pedidos por minuto por IP
    const limit = rateLimiter.check(`post_order:${clientIp}`, 15, 60000);
    if (!limit.allowed) {
      return res.status(429).json({
        ok: false,
        error: 'Muitas tentativas de criação de pedido. Por favor, aguarde um minuto.',
      });
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const order = await createOrder(body);

      return res.status(201).json({
        ok: true,
        order: sanitizeOrderOutput(order),
        orderToken: order.orderToken,
      });
    } catch (err) {
      const status = err.status || 400;
      return res.status(status).json({
        ok: false,
        error: err.message || 'Erro ao processar pedido.',
      });
    }
  }

  if (req.method === 'GET') {
    // Rate limit: 60 consultas por minuto por IP (permite polling a cada 4s)
    const limit = rateLimiter.check(`get_order:${clientIp}`, 60, 60000);
    if (!limit.allowed) {
      return res.status(429).json({
        ok: false,
        error: 'Limite de consultas excedido. Por favor, aguarde.',
      });
    }

    try {
      const urlObj = new URL(req.url, 'http://localhost');
      const id = req.query?.id || urlObj.searchParams.get('id');
      const token =
        req.query?.token ||
        urlObj.searchParams.get('token') ||
        req.headers['x-order-token'] ||
        '';

      if (!id) {
        return res.status(400).json({ ok: false, error: 'Parâmetro "id" é obrigatório.' });
      }

      // Mitigação de IDOR: token de segurança obrigatório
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

  return res.status(405).json({ ok: false, error: 'Método não permitido.' });
}
