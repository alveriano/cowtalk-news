// Capas com foto jornalística, só de imagens com licença livre (Wikimedia Commons, que inclui fotos da Agência Brasil).
//   node tools/fotos.mjs buscar "<termos>" [quantas]   → lista fotos boas para capa e salva miniaturas para olhar
//   node tools/fotos.mjs baixar <id> <slug>             → corta em 16:9, salva site/img/posts/foto-<slug>.webp e mostra o crédito
// Toda foto usada fica anotada em site/img/posts/fotos.json, para a mesma foto não repetir em outra notícia.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const PROJETO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = join(PROJETO, 'site/img/posts');
const REGISTRO = join(PASTA, 'fotos.json');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = { 'User-Agent': 'news-cover-fetcher/1.0 (node)' };
const LIVRE = /^(cc0|public domain|pd|cc by(-sa)? \d|cc-by(-sa)?-\d|cc by(-sa)? \d\.\d br|attribution)/i;
const PROIBIDA = /nc|nd|non-?commercial|no-?deriv/i;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// o Wikimedia limita pedidos seguidos: espera e tenta de novo
async function pegar(url) {
  for (let t = 0; t < 5; t++) {
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 && r.status < 500) return r;
    await espera(Number(r.headers.get('retry-after')) * 1000 || 4000 * (t + 1));
  }
  throw new Error('Wikimedia ocupado; tente de novo em alguns minutos');
}
const limpa = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const registro = () => (existsSync(REGISTRO) ? JSON.parse(readFileSync(REGISTRO, 'utf8')) : {});

async function consultar(params) {
  const url = `${API}?${new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', ...params })}`;
  const r = await pegar(url);
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  return Object.values((await r.json()).query?.pages || {});
}

function ficha(p) {
  const ii = p.imageinfo?.[0];
  if (!ii) return null;
  const m = ii.extmetadata || {};
  const licenca = limpa(m.LicenseShortName?.value);
  let autor = (limpa(m.Artist?.value) || limpa(m.Credit?.value) || 'autor desconhecido').replace(/^foto:\s*/i, '').replace(/\/ABr$/i, '/Agência Brasil');
  if (autor.length > 70) autor = autor.slice(0, 70).replace(/\s\S*$/, '') + '…';
  return {
    id: p.pageid, titulo: p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, ''), largura: ii.width, altura: ii.height, mime: ii.mime,
    licenca, autor, descricao: limpa(m.ImageDescription?.value).slice(0, 200), pagina: ii.descriptionurl, original: ii.url,
  };
}

const serve = (f) => f && /jpeg|png/.test(f.mime) && f.largura >= 1400 && f.largura / f.altura >= 1.25 && f.largura / f.altura <= 2.4
  && LIVRE.test(f.licenca) && !PROIBIDA.test(f.licenca);

export async function buscar(termos, quantas = 8) {
  const pags = await consultar({ generator: 'search', gsrnamespace: '6', gsrlimit: '40', gsrsearch: `filetype:bitmap ${termos}`, iiurlwidth: '500' });
  const usadas = registro();
  const dir = join(tmpdir(), 'cowtalk-fotos');
  mkdirSync(dir, { recursive: true });
  const lista = [];
  for (const p of pags.sort((a, b) => (a.index || 0) - (b.index || 0))) {
    const f = ficha(p);
    if (!serve(f)) continue;
    f.ja_usada_em = usadas[f.id] || null;
    try {
      await espera(400);
      const r = await pegar(p.imageinfo[0].thumburl);
      f.miniatura = join(dir, `${f.id}.jpg`);
      writeFileSync(f.miniatura, Buffer.from(await r.arrayBuffer()));
    } catch { f.miniatura = null; }
    delete f.mime; delete f.original;
    lista.push(f);
    if (lista.length >= quantas) break;
  }
  return lista;
}

export async function baixar(id, slug) {
  const [p] = await consultar({ pageids: String(id), iiurlwidth: '1920' });
  const f = ficha(p);
  if (!f) throw new Error(`foto ${id} não encontrada`);
  if (!serve(f)) throw new Error(`foto ${id} não serve para capa (licença ${f.licenca}, ${f.largura}x${f.altura})`);
  const ii = p.imageinfo[0];
  const tmp = join(tmpdir(), `cowtalk-foto-${id}.jpg`);
  const r = await pegar(ii.thumburl || ii.url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  // corta o centro em 16:9 (um pouco acima do meio, onde costuma estar o assunto) e reduz para 1600x900
  // medidas reais do arquivo baixado (se a original for menor que 1920, o Wikimedia manda a original)
  const dim = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', tmp], { encoding: 'utf8' });
  const w = Number(dim.match(/pixelWidth: (\d+)/)[1]), h = Number(dim.match(/pixelHeight: (\d+)/)[1]);
  let cw = w, ch = Math.round((w * 9) / 16);
  if (ch > h) { ch = h; cw = Math.round((h * 16) / 9); }
  const x = Math.round((w - cw) / 2), y = Math.round((h - ch) * 0.4);
  const nome = `foto-${slug}.webp`;
  execFileSync('cwebp', ['-quiet', '-q', '80', '-crop', String(x), String(y), String(cw), String(ch), '-resize', '1600', '900', tmp, '-o', join(PASTA, nome)]);
  const reg = registro();
  reg[id] = [...new Set([...(reg[id] || []), slug])];
  writeFileSync(REGISTRO, JSON.stringify(reg, null, 1) + '\n');
  const licenca = /public domain|^pd/i.test(f.licenca) ? 'domínio público' : f.licenca.replace(/^cc/i, 'CC');
  const credito = /agência brasil|agencia brasil/i.test(f.autor)
    ? `Foto: ${f.autor} (${licenca})`
    : `Foto: ${f.autor} / Wikimedia Commons (${licenca})`;
  return { imagem_url: `img/posts/${nome}`, imagem_credito: credito.slice(0, 200), descricao_original: f.descricao, pagina: f.pagina };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === 'buscar' && a) console.log(JSON.stringify(await buscar(a, Number(b) || 8), null, 1));
    else if (cmd === 'baixar' && a && b) console.log(JSON.stringify(await baixar(a, b), null, 1));
    else { console.error('uso: buscar "<termos>" [quantas] | baixar <id> <slug>'); process.exit(1); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
