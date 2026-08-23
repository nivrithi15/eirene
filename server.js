import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 5173);

function loadLocalEnvironment() {
  return readFile(join(root, '.env.local'), 'utf8').then(contents => {
    contents.split(/\r?\n/).forEach(line => {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim();
    });
  }).catch(() => {});
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg'
};

function createApiResponse(response) {
  return {
    statusCode: 200,
    setHeader(name, value) { response.setHeader(name, value); },
    end(body) { response.statusCode = this.statusCode; response.end(body); }
  };
}

async function handleApi(request, response) {
  try {
    const { default: chatHandler } = await import('./api/chat.js');
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    request.body = Buffer.concat(chunks).toString('utf8');
    await chatHandler(request, createApiResponse(response));
  } catch (error) {
    console.error('CHAT_REQUEST_ERROR', { message: error?.message || 'Unhandled API error' });
    if (!response.headersSent) {
      response.writeHead(500, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ success: false, error: 'REQUEST_FAILED', message: 'Chat request failed.' }));
    }
  }
}

async function serveStatic(request, response) {
  const requestedPath = request.url === '/' ? '/welcome.html' : request.url.split('?')[0];
  if (requestedPath === '/.env.local' || requestedPath.startsWith('/.env.')) {
    response.writeHead(404); response.end('Not found'); return;
  }
  const filePath = normalize(join(root, requestedPath));
  if (!filePath.startsWith(root)) {
    response.writeHead(403); response.end('Forbidden'); return;
  }
  try {
    const content = await readFile(filePath);
    response.writeHead(200, { 'Content-Type': mimeTypes[extname(filePath)] || 'application/octet-stream' });
    response.end(content);
  } catch {
    response.writeHead(404); response.end('Not found');
  }
}

await loadLocalEnvironment();
createServer((request, response) => {
  if (request.url?.startsWith('/api/chat')) {
    response.setHeader('Access-Control-Allow-Origin', request.headers.origin || '*');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }
    return handleApi(request, response);
  }
  return serveStatic(request, response);
}).listen(port, () => console.log(`Eirene running at http://localhost:${port}`));
