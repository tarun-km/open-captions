// Tiny static server for local use:  npm start  ->  http://localhost:8080
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = /^\/(app|src|vendor|examples)\//;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.gz': 'application/octet-stream', '.wav': 'audio/wav',
};

export function startServer(port = 8080) {
  const server = createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (path === '/') return res.writeHead(302, { location: '/app/' }).end();
    if (path === '/app/') path = '/app/index.html';
    path = normalize(path).replaceAll('\\', '/');
    if (!PUBLIC.test(path)) return res.writeHead(404).end('Not found');
    const file = join(ROOT, path);
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return res.writeHead(404).end('Not found');
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  });
  // Only this computer can reach the server.
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

if (process.argv[1]?.endsWith('serve.mjs')) {
  const port = Number(process.env.PORT) || 8080;
  startServer(port).then(
    () => process.stdout.write(`Bolo-Caption: http://localhost:${port}\nPress Ctrl+C to stop.\n`),
    (err) => {
      process.stderr.write(`Could not start on port ${port}: ${err.message}. Try PORT=8081.\n`);
      process.exitCode = 1;
    },
  );
}
