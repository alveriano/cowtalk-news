// Servidor local para testar dist/ em http://localhost:4321/cowtalk-news/
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const DIST = join(new URL('..', import.meta.url).pathname, 'dist');
const PREFIXO = '/cowtalk-news/';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const porta = Number(process.env.PORT || 4321);
createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!url.startsWith(PREFIXO)) { res.writeHead(302, { Location: PREFIXO }); return res.end(); }
  let arq = normalize(join(DIST, url.slice(PREFIXO.length)));
  if (!arq.startsWith(DIST)) { res.writeHead(403); return res.end(); }
  try { if ((await stat(arq)).isDirectory()) arq = join(arq, 'index.html'); } catch {}
  try {
    const corpo = await readFile(arq);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] || 'application/octet-stream' });
    res.end(corpo);
  } catch {
    res.writeHead(404, { 'Content-Type': TIPOS['.html'] });
    res.end(await readFile(join(DIST, '404.html')).catch(() => 'Não encontrado'));
  }
}).listen(porta, () => console.log(`CowTalk News em http://localhost:${porta}${PREFIXO}`));
