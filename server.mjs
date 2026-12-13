import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist', import.meta.url));
const port = Number(process.env.PORT || 3000);
const assets = {
  css: 'text/css; charset=utf-8',
  ico: 'image/x-icon',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  woff2: 'font/woff2',
};

async function send(response, path, type, status, head) {
  const file = await stat(path);
  response.writeHead(status, { 'Content-Type': type, 'Content-Length': file.size });
  if (head) return response.end();
  const stream = createReadStream(path);
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}

createServer(async (request, response) => {
  const head = request.method === 'HEAD';
  if (!head && request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const { pathname } = new URL(request.url, 'http://localhost');
  const asset = /^\/(?:assets\/)?[\w.-]+\.(\w+)$/.exec(pathname);
  const page = /^\/(?:catalog|about|contacts|favorites|product\/[a-z0-9-]+)?\/?$/.test(pathname);

  try {
    if (asset && Object.hasOwn(assets, asset[1])) {
      await send(response, join(root, pathname), assets[asset[1]], 200, head);
      return;
    }
    if (page) {
      await send(response, join(root, pathname, 'index.html'), 'text/html; charset=utf-8', 200, head);
      return;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      response.writeHead(500).end();
      return;
    }
  }
  await send(response, join(root, '404.html'), 'text/html; charset=utf-8', 404, head);
}).listen(port, '0.0.0.0', () => console.log(`Krutie Shtuki · порт ${port}`));
