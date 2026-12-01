import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import api from './api/index.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicRoot = path.join(root, 'public', 'app');
const port = Number(process.env.PORT || 3000);
const origin = `http://localhost:${port}`;
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

async function handleApi(req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) {
      res.writeHead(413, { 'Content-Type': 'application/json' }).end('{"error":"Request body is too large."}');
      return;
    }
    chunks.push(chunk);
  }
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
  const request = new Request(`http://${req.headers.host || `localhost:${port}`}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body,
    ...(body ? { duplex: 'half' } : {}),
  });
  const response = await api.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) Readable.fromWeb(response.body).pipe(res);
  else res.end();
}

const server = createServer(async (req, res) => {
  setSecurityHeaders(res);
  try {
    const url = new URL(req.url, origin);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res);
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const filename = path.resolve(publicRoot, `.${pathname}`);
    if (filename !== publicRoot && !filename.startsWith(`${publicRoot}${path.sep}`)) {
      res.writeHead(403).end();
      return;
    }
    let info;
    try {
      info = statSync(filename);
      if (info.isDirectory()) {
        res.writeHead(404).end();
        return;
      }
    } catch {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Length': info.size,
      'Content-Type': contentTypes[path.extname(filename)] || 'application/octet-stream',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(filename).pipe(res);
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end('{"error":"The request could not be completed."}');
  }
});

server.listen(port, () => console.log(`ExportGuide listening on ${origin}`));
