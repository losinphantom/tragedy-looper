import { readFile, realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { PROTOCOL_VERSION } from '@tragedy-looper/protocol';
import { publicScripts } from './public-scripts.js';
import type { RoomManager } from './room-manager.js';

const mimeByExtension: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function inside(root: string, candidate: string): boolean {
  const path = relative(root, candidate);
  return !isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`);
}

function decodePath(raw: string): string | undefined {
  try {
    const path = decodeURIComponent(raw);
    if (!path.startsWith('/') || path.startsWith('//') ||
      /[\\:\u0000-\u001f<>|"?*]|%[0-9a-f]{2}/iu.test(path) ||
      path.split('/').some((segment) => /[. ]$/u.test(segment))) return undefined;
    return path;
  } catch {
    return undefined;
  }
}

async function readStatic(root: string, requestPath: string) {
  const candidate = resolve(root, `.${requestPath}`);
  if (!inside(root, candidate)) return 'forbidden' as const;
  try {
    // 二次核验符号链接与 Windows junction 解析后的真实目标。
    const realRoot = await realpath(root);
    const realCandidate = await realpath(candidate);
    if (!inside(realRoot, realCandidate)) return 'forbidden' as const;
    if (!(await stat(realCandidate)).isFile()) return undefined;
    return {
      content: await readFile(realCandidate),
      mime: mimeByExtension[extname(candidate)] ?? 'application/octet-stream',
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EACCES' || code === 'EPERM') return 'forbidden' as const;
    if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR') return undefined;
    throw error;
  }
}

export async function handleHttpRequest(
  req: IncomingMessage, res: ServerResponse, manager: RoomManager, connectionCount: number, webDistDir: string,
): Promise<void> {
  const path = decodePath((req.url ?? '/').split('?')[0] ?? '/');
  if (path === undefined) {
    json(res, 403, { ok: false, message: '请求路径被拒绝。' });
    return;
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    json(res, 405, { ok: false, message: '此端点仅支持 GET。' });
    return;
  }
  switch (path) {
    case '/health':
      manager.sweep();
      json(res, 200, { ok: true, protocolVersion: PROTOCOL_VERSION, roomCount: manager.roomCount, connectionCount });
      return;
    case '/api/scripts':
      json(res, 200, publicScripts);
      return;
    case '/api/rooms':
      manager.sweep();
      json(res, 200, manager.listRooms());
      return;
    case '/ws':
      json(res, 426, { ok: false, message: '请通过 WebSocket 连接。' });
      return;
  }
  if (path.startsWith('/api/')) {
    json(res, 404, { ok: false, message: 'API 路径不存在。' });
    return;
  }

  const resource = path === '/' ? '/index.html' : path;
  let file = await readStatic(webDistDir, resource);
  if (!file && !extname(resource) && !resource.startsWith('/assets/')) {
    file = await readStatic(webDistDir, '/index.html');
  }
  if (file === 'forbidden') {
    json(res, 403, { ok: false, message: '请求路径被拒绝。' });
    return;
  }
  if (!file) {
    json(res, 404, { ok: false, message: '静态资源未构建或路径不存在。' });
    return;
  }
  res.writeHead(200, { 'Content-Type': file.mime, 'X-Content-Type-Options': 'nosniff' });
  res.end(file.content);
}
