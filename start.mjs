// Serve only the compiled frontend and the two read-only data routes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import lookup from './api/github.js';
import repos from './api/repos.js';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const port = Number(process.env.PORT || 4173);
const host = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const config = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url), 'utf8'));
const server = createServer(async (req, res) => {
  try {
    for (const { key, value } of config.headers[0].headers) res.setHeader(key, value);
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/\/$/, '');
    if (path === '/api/github' || path === '/api/repos') {
      req.query = Object.fromEntries(url.searchParams);
      res.status = (n) => {
        res.statusCode = n;
        return res;
      };
      res.json = (obj) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(obj));
      };
      await (path === '/api/github' ? lookup : repos)(req, res);
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405).end();
      return;
    }
    const file = ['', '/city', '/vr'].includes(path) ? path + '/index.html' : path;
    if (!/^\/[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..') || file.includes('//')) throw Error();
    const bytes = await readFile(new URL('./dist' + file, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.listen(port, host, () =>
  console.log(
    'Gitropolis running at http://127.0.0.1:' + port + (host === '0.0.0.0' ? ' (LAN enabled)' : ''),
  ),
);
