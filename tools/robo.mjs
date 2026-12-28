// Robô de pauta do CowTalk News.
//   node tools/robo.mjs recentes                 → JSON das últimas notícias (para não repetir pauta)
//   node tools/robo.mjs fotos "<termos>" [quantas]   → busca fotos de licença livre para a capa (com miniaturas para olhar)
//   node tools/robo.mjs foto <id> <slug>              → baixa a foto escolhida como capa e devolve imagem_url e imagem_credito
//   node tools/robo.mjs capa <slug> <rótulo> <número> <frase>   → capa tipográfica (reserva, quando não houver foto boa)
//   node tools/robo.mjs publicar <arquivo.json>  → confere e publica [{...post}] pelo robô do Supabase
// A senha do robô fica em ~/.config/matrix-code/news-token e nunca é impressa nem enviada ao GitHub.
import { readFile, access } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPABASE_URL, SUPABASE_KEY } from '../site/assets/js/config.js';
import { slugify } from '../site/assets/js/render.js';

const PROJETO = join(dirname(fileURLToPath(import.meta.url)), '..');
const H = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
const [cmd, ...args] = process.argv.slice(2);
const sair = (msg) => { console.error(msg); process.exit(1); };

async function get(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: H });
  if (!r.ok) sair(`Supabase ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

if (cmd === 'recentes') {
  const posts = await get('news_posts?select=slug,titulo,fonte_nome,fonte_url,categoria,tipo,publicado_em&order=publicado_em.desc&limit=80');
  const cats = await get('news_categorias?select=slug,nome&order=ordem');
  // quantas notícias cada categoria tem nos últimos 7 dias e quando saiu a última: ajuda a cobrir todas
  const semana = Date.now() - 7 * 86400e3;
  const por_categoria = cats.map((c) => {
    const d = posts.filter((p) => p.categoria === c.slug);
    return { categoria: c.slug, ultimos_7_dias: d.filter((p) => new Date(p.publicado_em) > semana).length, ultima: d[0]?.publicado_em || null };
  });
  // estudos valem por 30 dias, mais do que cabe nas últimas 80: lista à parte para não repetir artigo
  const desde = new Date(Date.now() - 60 * 86400e3).toISOString();
  const science_60_dias = await get(`news_posts?select=titulo,fonte_url,publicado_em&categoria=eq.science&publicado_em=gte.${desde}&order=publicado_em.desc`);
  console.log(JSON.stringify({ agora: new Date().toISOString(), categorias: cats, por_categoria, science_60_dias, posts }, null, 1));
} else if (cmd === 'fotos') {
  const { buscar } = await import('./fotos.mjs');
  if (!args[0]) sair('uso: fotos "<termos>" [quantas]');
  console.log(JSON.stringify(await buscar(args[0], Number(args[1]) || 8), null, 1));
} else if (cmd === 'foto') {
  const { baixar } = await import('./fotos.mjs');
  if (!args[0] || !args[1]) sair('uso: foto <id> <slug>');
  try { console.log(JSON.stringify(await baixar(args[0], slugify(args[1])), null, 1)); } catch (e) { sair(e.message); }
} else if (cmd === 'capa') {
  const [slug, rot, num, txt] = args;
  if (!slug || !rot || !num || !txt) sair('uso: capa <slug> <rótulo> <número> <frase>');
  if (num.length > 10) sair('O número da capa deve ter no máximo 10 caracteres (ex.: R$ 2,62, +12%, PL 913).');
  const { gerarCapa } = await import('./capas.mjs');
  console.log(gerarCapa(`capa-${slugify(slug)}`, { rot, num, txt }));
} else if (cmd === 'publicar') {
  const lista = JSON.parse(await readFile(args[0], 'utf8'));
  const cats = new Set((await get('news_categorias?select=slug')).map((c) => c.slug));
  const existentes = await get('news_posts?select=slug,fonte_url&order=publicado_em.desc&limit=300');
  const token = (await readFile(join(homedir(), '.config/matrix-code/news-token'), 'utf8')).trim();
  for (const p of Array.isArray(lista) ? lista : [lista]) {
    const erros = [];
    p.slug = slugify(p.slug || p.titulo);
    if (!p.titulo || p.titulo.length > 200) erros.push('título vazio ou com mais de 200 caracteres');
    if (!p.resumo || p.resumo.length > 600) erros.push('resumo vazio ou com mais de 600 caracteres');
    if (!p.conteudo || p.conteudo.length < 600) erros.push('texto curto demais (mínimo 600 caracteres)');
    if (!/^https?:\/\//.test(p.fonte_url || '')) erros.push('falta o link da fonte (fonte_url)');
    if (!p.fonte_nome) erros.push('falta o nome da fonte (fonte_nome)');
    if (!cats.has(p.categoria)) erros.push(`categoria inválida: ${p.categoria} (use: ${[...cats].join(', ')})`);
    if (existentes.some((e) => e.slug === p.slug)) erros.push(`já existe notícia com o endereço ${p.slug}`);
    if (existentes.some((e) => e.fonte_url && e.fonte_url === p.fonte_url)) erros.push('essa fonte já virou notícia antes');
    if (p.imagem_url && !/^https?:\/\//.test(p.imagem_url)) {
      try { await access(join(PROJETO, 'site', p.imagem_url)); } catch { erros.push(`imagem não encontrada: site/${p.imagem_url}`); }
    }
    if (erros.length) { console.error(`NÃO publicado (${p.slug}):\n - ${erros.join('\n - ')}`); process.exitCode = 1; continue; }
    const post = { tipo: 'noticia', autor: 'Redação CowTalk News', imagem_credito: 'Arte: CowTalk News', destaque: false, ...p, status: 'publicado', publicado_em: p.publicado_em || new Date().toISOString() };
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/news_robo_publicar`, { method: 'POST', headers: H, body: JSON.stringify({ token, post }) });
    if (!r.ok) { console.error(`erro ao publicar ${p.slug}: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exitCode = 1; continue; }
    console.log(`publicado: ${p.slug} (id ${await r.json()}) → https://alveriano.github.io/cowtalk-news/noticia/${p.slug}/`);
  }
} else {
  sair('comandos: recentes | fotos | foto | capa | publicar');
}
