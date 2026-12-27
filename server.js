import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const root = import.meta.dirname;
const port = process.env.PORT || 5173;
const lan = process.argv.includes('--rede'); // só com --rede outros aparelhos da casa alcançam o jogo
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(root + sep) || !types[extname(file)]) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] + '; charset=utf-8', 'cache-control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('404');
  }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Skergard em http://localhost:${port}`);
  if (lan) for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`No celular, na mesma rede Wi-Fi: http://${a.address}:${port}`);
});
