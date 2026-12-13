// Publica config, categorias e notícias de um JSON pelo robô (RPC protegida por token).
// Uso: node tools/publicar.mjs tools/conteudo.json
// O token fica só no Mac, em ~/.config/matrix-code/news-token (nunca vai para o GitHub).
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SUPABASE_URL, SUPABASE_KEY } from '../site/assets/js/config.js';
const token = (await readFile(join(homedir(), '.config/matrix-code/news-token'), 'utf8')).trim();
const d = JSON.parse(await readFile(process.argv[2] || 'tools/conteudo.json', 'utf8'));
async function rpc(nome, corpo) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nome}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${await r.text()}`);
  return r.json().catch(() => null);
}
if (d.config) { await rpc('news_robo_config', { token, dados_: d.config, categorias_: d.categorias || [] }); console.log('config e categorias ok'); }
for (const p of d.posts || []) console.log('publicado', await rpc('news_robo_publicar', { token, post: { status: 'publicado', ...p } }), p.slug);
