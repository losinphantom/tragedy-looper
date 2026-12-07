import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { parseClientMessage, serializeServerMessage } from '@tragedy-looper/protocol';
import { handleHttpRequest } from './http.js';
import { RoomManager, type RoomManagerOptions } from './room-manager.js';
import type { RoomConnection } from './room-session.js';

const defaultWebDist = fileURLToPath(new URL('../../web/dist', import.meta.url));

export interface TragedyServerOptions extends Pick<
  RoomManagerOptions, 'reconnectGraceMs' | 'emptyRoomTtlMs' | 'allowIncompleteStart'
> {
  readonly port?: number;
  readonly webDistDir?: string;
  readonly heartbeatIntervalMs?: number;
}

export function createTragedyServer(portOrOptions: number | TragedyServerOptions = {}) {
  const options = typeof portOrOptions === 'number' ? { port: portOrOptions } : portOrOptions;
  const { port = Number(process.env.PORT ?? 3000), heartbeatIntervalMs = 30_000 } = options;
  if (!Number.isSafeInteger(heartbeatIntervalMs) || heartbeatIntervalMs < 1 || heartbeatIntervalMs > 2_147_483_647) {
    throw new RangeError('心跳间隔必须为有效的毫秒数。');
  }
  const webDistDir = resolve(options.webDistDir ?? defaultWebDist);
  const manager = new RoomManager({
    ...options,
    now: Date.now,
    roomCode: () => randomBytes(3).toString('hex').toUpperCase(),
    credential: () => randomBytes(32).toString('base64url'),
  });
  const httpServer = createServer((req, res) => {
    void handleHttpRequest(req, res, manager, wss.clients.size, webDistDir).catch((error: unknown) => {
      console.error('HTTP 请求处理失败。', error);
      if (res.headersSent) {
        res.destroy();
      } else {
        res.writeHead(500);
        res.end();
      }
    });
  });
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 64 * 1024 });
  const awaitingPong = new Set<WebSocket>();
  wss.on('connection', (socket) => {
    const connection: RoomConnection = {
      send: (message) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(serializeServerMessage(message));
      },
      replace: () => socket.close(4001, 'Session replaced'),
    };
    socket.on('pong', () => awaitingPong.delete(socket));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      awaitingPong.delete(socket);
      manager.disconnect(connection);
    });
    socket.on('message', (raw, isBinary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const message = isBinary ? null : parseClientMessage(raw.toString());
      if (!message) {
        connection.send({ type: 'error', code: 'INVALID_MESSAGE', message: '无法解析客户端指令格式。' });
        return;
      }
      try {
        manager.handle(connection, message);
      } catch (error) {
        console.error('房间指令处理失败。', error);
        socket.close(1011, 'Internal error');
      }
    });
  });

  let heartbeat: NodeJS.Timeout | undefined;
  let starting: Promise<void> | undefined;
  let closing: Promise<void> | undefined;

  function start(): Promise<void> {
    if (closing) return Promise.reject(new Error('服务已关闭。'));
    starting ??= new Promise<void>((resolveStart, rejectStart) => {
      httpServer.once('error', rejectStart);
      httpServer.listen(port, () => {
        httpServer.off('error', rejectStart);
        heartbeat = setInterval(() => {
          manager.sweep();
          for (const socket of wss.clients) {
            if (socket.readyState !== WebSocket.OPEN || awaitingPong.has(socket)) {
              socket.terminate();
              continue;
            }
            awaitingPong.add(socket);
            socket.ping();
          }
        }, heartbeatIntervalMs);
        resolveStart();
      });
    });
    return starting;
  }

  function close(): Promise<void> {
    closing ??= (async () => {
      await starting?.catch(() => undefined);
      clearInterval(heartbeat);
      for (const socket of wss.clients) socket.terminate();
      const webSocketClosed = new Promise<void>((resolveClose) => wss.close(() => resolveClose()));
      const httpClosed = new Promise<void>((resolveClose) => {
        httpServer.close(() => resolveClose());
        httpServer.closeAllConnections();
      });
      await Promise.all([webSocketClosed, httpClosed]);
    })();
    return closing;
  }

  return {
    httpServer, wss, start, close,
    get port(): number {
      const address = httpServer.address();
      return typeof address === 'object' && address !== null ? address.port : port;
    },
  };
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const server = createTragedyServer();
  void server.start().then(() => {
    console.log(`[tragedy-looper/server] 单端口监听中 http://127.0.0.1:${server.port}，WebSocket /ws`);
  }).catch((error: unknown) => {
    console.error('服务启动失败。', error);
    process.exitCode = 1;
  });
}
