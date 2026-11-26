/**
 * server/rateLimiter.js — Rate Limiter em memória para proteção contra abuso e DoS nas rotas Serverless.
 *
 * Utiliza janela deslizante (sliding window) por IP de origem.
 */

class RateLimiter {
  constructor() {
    /** @type {Map<string, Array<number>>} IP -> lista de timestamps */
    this.hits = new Map();
    // Limpeza periódica a cada 5 minutos
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    if (this.cleanupTimer.unref) this.cleanupTimer.unref();
  }

  /**
   * Obtém o identificador do cliente (IP de origem).
   * @param {import('node:http').IncomingMessage} req
   * @returns {string}
   */
  getClientIp(req) {
    const forwarded = req?.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    const realIp = req?.headers?.['x-real-ip'];
    if (typeof realIp === 'string') {
      return realIp.trim();
    }
    return req?.socket?.remoteAddress || '127.0.0.1';
  }

  /**
   * Verifica se a requisição está dentro do limite.
   * @param {string} key Identificador (ex: IP:endpoint)
   * @param {number} maxRequests Número máximo de requisições
   * @param {number} windowMs Janela em milissegundos
   * @returns {{ allowed: boolean, remaining: number, resetMs: number }}
   */
  check(key, maxRequests, windowMs) {
    const now = Date.now();
    const timestamps = this.hits.get(key) || [];
    const validTimestamps = timestamps.filter((t) => now - t < windowMs);

    if (validTimestamps.length >= maxRequests) {
      const oldest = validTimestamps[0];
      const resetMs = windowMs - (now - oldest);
      return { allowed: false, remaining: 0, resetMs };
    }

    validTimestamps.push(now);
    this.hits.set(key, validTimestamps);
    return {
      allowed: true,
      remaining: maxRequests - validTimestamps.length,
      resetMs: windowMs,
    };
  }

  /**
   * Limpa entradas expiradas da memória.
   */
  cleanup() {
    const now = Date.now();
    for (const [key, timestamps] of this.hits.entries()) {
      const valid = timestamps.filter((t) => now - t < 600000); // 10 min
      if (valid.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, valid);
      }
    }
  }

  /**
   * Reseta o estado (útil para testes unitários).
   */
  reset() {
    this.hits.clear();
  }
}

export const rateLimiter = new RateLimiter();
