/**
 * Servidor estático local, SEM dependências externas, para desenvolvimento.
 * (ES Modules não funcionam via file://, por isso o servidor é necessário.)
 *
 * - Serve apenas arquivos dentro da pasta do projeto (proteção contra path traversal).
 * - Bloqueia arquivos ocultos e pastas internas (tests, node_modules, .git).
 * - Envia cabeçalhos de segurança equivalentes aos recomendados em produção.
 *
 * Uso: node server.mjs [porta]   (padrão: 5173, escuta apenas em 127.0.0.1)
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 5173);
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const BLOCKED_SEGMENTS = new Set(['node_modules', 'tests', '.git']);

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https://images.unsplash.com data:; " +
    "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    return send(res, 400, 'Requisição inválida');
  }
  if (pathname.includes('\0')) return send(res, 400, 'Requisição inválida');
  if (pathname.endsWith('/')) pathname += 'index.html';

  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((s) => s.startsWith('.') || BLOCKED_SEGMENTS.has(s))) return send(res, 404, 'Não encontrado');

  // Princípio de menor privilégio: permite apenas index.html e pastas públicas permitidas
  const ALLOWED_PUBLIC_DIRS = new Set(['assets', 'css', 'js']);
  const isIndex = segments.length === 1 && segments[0] === 'index.html';
  const isAllowedDir = segments.length >= 2 && ALLOWED_PUBLIC_DIRS.has(segments[0]);
  if (!isIndex && !isAllowedDir) return send(res, 404, 'Não encontrado');

  const filePath = normalize(join(ROOT, ...segments));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) return send(res, 403, 'Acesso negado');

  const type = MIME[extname(filePath).toLowerCase()];
  if (!type) return send(res, 404, 'Não encontrado');

  try {
    const info = await stat(filePath);
    if (!info.isFile()) return send(res, 404, 'Não encontrado');
    const body = await readFile(filePath);
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    send(res, 404, 'Não encontrado');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Nataliê rodando em http://${HOST}:${PORT}`);
});

