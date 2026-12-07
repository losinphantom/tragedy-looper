import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  serializeServerMessage,
} from '@tragedy-looper/protocol';

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const currentDir = fileURLToPath(new URL('.', import.meta.url));
const webDistDir = resolve(currentDir, '../../web/dist');

async function handleHttpRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, protocolVersion: PROTOCOL_VERSION }));
    return;
  }

  // 单端口静态托管：生产构建后直接托管 apps/web/dist
  const safePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = resolve(webDistDir, safePath);
  if (!fullPath.startsWith(webDistDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const content = await readFile(fullPath);
    const mime = MIME_BY_EXT[extname(fullPath)] ?? 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: false,
        message: '静态资源未构建或路径不存在（可先运行 npm run build）。',
        webDistDir: join(webDistDir),
      }),
    );
  }
}

export function createTragedyServer(port = Number(process.env.PORT ?? 3000)) {
  const httpServer = createServer((req, res) => {
    void handleHttpRequest(req, res);
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wss.on('connection', (socket) => {
    socket.on('message', (raw) => {
      const msg = parseClientMessage(raw.toString('utf-8'));
      if (!msg) {
        socket.send(
          serializeServerMessage({
            type: 'error',
            code: 'INVALID_MESSAGE',
            message: '无法解析客户端指令格式。',
          }),
        );
        return;
      }
      if (msg.type === 'ping') {
        socket.send(
          serializeServerMessage({
            type: 'pong',
            protocolVersion: PROTOCOL_VERSION,
            serverTimeMs: Date.now(),
          }),
        );
      }
    });
  });

  return {
    httpServer,
    wss,
    start(): Promise<void> {
      return new Promise((resolveStart) => {
        httpServer.listen(port, () => {
          console.log(`[tragedy-looper/server] 单端口监听中: http://127.0.0.1:${port} (WS: /ws)`);
          resolveStart();
        });
      });
    },
  };
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  void createTragedyServer().start();
}
