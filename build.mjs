// Gera o site estático em dist/ a partir do Supabase. Uso: node build.mjs
import { cp, mkdir, rm, writeFile, readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfig, getCats, getPosts } from './site/assets/js/api.js';
import { BASE, SITE_URL, PAGE_SIZE } from './site/assets/js/config.js';
import { layout, paginaInicio, paginaLista, paginaEpisodios, paginaConta, paginaPrivacidade, paginaPost, paginaSobre, pagina404, esc, absUrl, md } from './site/assets/js/render.js';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const DIST = join(RAIZ, 'dist');

async function salvar(caminho, html) {
  const arq = join(DIST, caminho);
  await mkdir(dirname(arq), { recursive: true });
  await writeFile(arq, html);
}

async function todasPublicadas() {
  const todas = [];
  for (let offset = 0; ; offset += 500) {
    const lote = await getPosts({ limit: 500, offset, completo: true });
    todas.push(...lote);
    if (lote.length < 500) return todas;
  }
}

// CONTEUDO=tools/conteudo.json node build.mjs → gera a partir do arquivo local (para testar sem o banco)
async function doArquivo(arq) {
  const { readFile } = await import('node:fs/promises');
  const d = JSON.parse(await readFile(arq, 'utf8'));
  const { DEFAULT_CONFIG } = await import('./site/assets/js/api.js');
  const posts = d.posts.map((p, i) => ({ id: i + 1, autor: 'Redação CowTalk News', status: 'publicado', ...p }))
    .filter((p) => new Date(p.publicado_em) <= new Date())
    .sort((a, b) => new Date(b.publicado_em) - new Date(a.publicado_em));
  return [{ ...DEFAULT_CONFIG, ...d.config }, d.categorias, posts];
}
async function doBanco() {
  try {
    return await Promise.all([getConfig(), getCats(), todasPublicadas()]);
  } catch (e) {
    // Tabelas ainda não criadas no Supabase (supabase.sql não rodou): usa o conteúdo inicial do repositório.
    // Qualquer outro erro derruba o build, e o GitHub Pages mantém a última versão no ar.
    if (!String(e.message).includes('PGRST205')) throw e;
    console.warn('Banco ainda não configurado: usando tools/conteudo.json');
    return doArquivo('tools/conteudo.json');
  }
}
const [config, cats, posts] = process.env.CONTEUDO ? await doArquivo(process.env.CONTEUDO) : await doBanco();
const ctx = { base: BASE, siteUrl: SITE_URL, config, cats, versao: Date.now().toString(36) };
// manchete mais recente de cada categoria, para o painel "Categorias" do topo
ctx.porCat = Object.fromEntries(cats.map((c) => [c.slug, posts.filter((p) => p.tipo !== 'episodio' && p.categoria === c.slug).slice(0, 1)]));
console.log(`${posts.length} publicações, ${cats.length} categorias`);

await rm(DIST, { recursive: true, force: true });
await cp(join(RAIZ, 'site'), DIST, { recursive: true });

// cada publicação ganha um número de versão nos scripts e estilos, para o navegador nunca ficar com uma cópia velha
{
  const v = ctx.versao;
  const pastaJs = join(DIST, 'assets/js');
  for (const nome of (await readdir(pastaJs)).filter((n) => n.endsWith('.js'))) {
    const arq = join(pastaJs, nome);
    const txt = await readFile(arq, 'utf8');
    await writeFile(arq, txt.replace(/((?:from\s*|import\s*\(\s*)['"]\.\/[\w-]+\.js)(['"])/g, `$1?v=${v}$2`));
  }
  const adm = join(DIST, 'admin/index.html');
  const html = await readFile(adm, 'utf8');
  await writeFile(adm, html.replace(/(\.\.\/assets\/(?:css|js)\/[\w-]+\.(?:css|js))"/g, `$1?v=${v}"`));
}

// ÚLTIMO EPISÓDIO (cartão vertical da página inicial): vem do player público do Spotify a cada build.
// A foto é copiada para o site, para o navegador do leitor só falar com o Spotify depois do play.
// Se o Spotify não responder ou mudar de formato, usa o episódio mais novo publicado no site.
// título todo em maiúsculas vira frase normal; nomes próprios voltam com inicial maiúscula se for assim que aparecem nas matérias
function semGritar(t) {
  if (t !== t.toUpperCase()) return t;
  const usos = new Map();
  for (const p of posts) for (const [, w] of String(p.conteudo || '').matchAll(/(?<=[\p{Ll},] )(\p{L}{3,})/gu)) {
    const k = w.toLowerCase(); const u = usos.get(k) || {}; u[w] = (u[w] || 0) + 1; usos.set(k, u);
  }
  const certa = (w) => { const u = usos.get(w); return u ? Object.entries(u).sort((a, b) => b[1] - a[1])[0][0] : w; };
  const frase = t.toLowerCase().replace(/\p{L}{3,}/gu, certa);
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}
async function ultimoEpisodio() {
  const show = String(config.spotify || '').match(/\/show\/([A-Za-z0-9]{22})/)?.[1];
  const noSite = posts.find((p) => p.tipo === 'episodio' && p.episodio_url);
  const doSite = (p) => ({ titulo: p.titulo, data: p.publicado_em, imagem: p.imagem_url, url: p.episodio_url, slug: p.slug });
  try {
    if (!show) throw new Error('sem link do programa nas configurações');
    const limite = () => ({ signal: AbortSignal.timeout(8000) });
    const r = await fetch(`https://open.spotify.com/embed/show/${show}`, limite());
    if (!r.ok) throw new Error(`Spotify ${r.status}`);
    const dados = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    const e = JSON.parse(dados).props.pageProps.state.data.entity;
    if (e.type !== 'episode' || !/^[A-Za-z0-9]{22}$/.test(e.id) || !e.title) throw new Error('formato inesperado');
    const url = `https://open.spotify.com/episode/${e.id}`;
    const min = Math.round((e.duration || 0) / 60000);
    const materia = posts.find((p) => p.episodio_url?.includes(e.id));
    if (materia) return { ...doSite(materia), min };
    const maior = (l) => [...(l || [])].sort((a, b) => b.maxWidth - a.maxWidth)[0]?.url;
    const foto = maior(e.videoThumbnailImage) || maior(e.relatedEntityCoverArt);
    let imagem = '';
    if (foto) {
      const f = await fetch(foto, limite());
      if (f.ok && /^image\/jpeg/.test(f.headers.get('content-type') || '')) {
        imagem = `img/episodio-${e.id}.jpg`;
        await writeFile(join(DIST, imagem), Buffer.from(await f.arrayBuffer()));
      }
    }
    return { titulo: semGritar(e.title.trim()), data: e.releaseDate?.isoString, imagem, url, min, capa: true };
  } catch (erro) {
    console.warn(`Último episódio: usando o do site (${erro.message})`);
    return noSite ? doSite(noSite) : null;
  }
}
const ultimoEp = await ultimoEpisodio();

// INÍCIO
const marcados = posts.filter((p) => p.destaque);
const destaques = (marcados.length ? marcados : posts).slice(0, 4);
const idsDest = new Set(destaques.map((p) => p.id));
const noticias = posts.filter((p) => p.tipo !== 'episodio' && !idsDest.has(p.id));
const episodios = posts.filter((p) => p.tipo === 'episodio' && !idsDest.has(p.id)).slice(0, 10);
await salvar('index.html', layout(ctx, {
  pagina: 'inicio', entrada: true,
  corpo: paginaInicio(ctx, {
    ultimoEp, destaques, ultimas: noticias.slice(0, 6), episodios, temMais: noticias.length > 6,
    porCategoria: cats.map((cat) => ({ cat, posts: posts.filter((p) => p.categoria === cat.slug).slice(0, 5) })).filter((c) => c.posts.length),
  }),
  jsonld: { '@context': 'https://schema.org', '@type': 'WebSite', name: config.nome, url: SITE_URL },
}));

// NOTÍCIAS
for (const p of posts) {
  const mesmas = posts.filter((x) => x.id !== p.id && x.categoria && x.categoria === p.categoria);
  const outras = posts.filter((x) => x.id !== p.id && !mesmas.includes(x));
  const rel = [...mesmas, ...outras].slice(0, 3);
  await salvar(`noticia/${p.slug}/index.html`, layout(ctx, {
    pagina: 'noticia', progresso: true, titulo: p.titulo, descricao: p.resumo, imagem: p.imagem_url,
    caminho: `noticia/${p.slug}/`, tipoOg: 'article', publicado: p.publicado_em,
    corpo: paginaPost(ctx, p, rel),
    jsonld: {
      '@context': 'https://schema.org', '@type': 'NewsArticle', headline: p.titulo, description: p.resumo,
      image: p.imagem_url ? [absUrl(p.imagem_url, ctx)] : undefined, datePublished: p.publicado_em, dateModified: p.atualizado_em,
      author: { '@type': 'Organization', name: p.autor }, publisher: { '@type': 'Organization', name: config.nome },
      mainEntityOfPage: `${SITE_URL}noticia/${p.slug}/`,
    },
  }));
}

// CATEGORIAS
for (const c of cats) {
  const lista = posts.filter((p) => p.categoria === c.slug);
  await salvar(`categoria/${c.slug}/index.html`, layout(ctx, {
    pagina: c.slug, titulo: c.nome, caminho: `categoria/${c.slug}/`, descricao: `${c.nome}: notícias do ${config.nome}.`,
    corpo: paginaLista(ctx, { titulo: c.nome, descricao: 'Categoria', posts: lista.slice(0, PAGE_SIZE), temMais: lista.length > PAGE_SIZE, filtro: { categoria: c.slug } }),
  }));
}

// TODAS AS NOTÍCIAS
const soNoticias = posts.filter((p) => p.tipo !== 'episodio');
await salvar('noticias/index.html', layout(ctx, {
  pagina: 'noticias', titulo: 'Todas as notícias', caminho: 'noticias/', descricao: `Todas as notícias do ${config.nome}, da mais nova para a mais antiga.`,
  corpo: paginaLista(ctx, { titulo: 'Todas as notícias', descricao: 'Da mais nova para a mais antiga', posts: soNoticias.slice(0, PAGE_SIZE), temMais: soNoticias.length > PAGE_SIZE, filtro: { tipo: 'noticia' } }),
}));

// EPISÓDIOS, SOBRE, BUSCA, 404
const eps = posts.filter((p) => p.tipo === 'episodio');
await salvar('episodios/index.html', layout(ctx, {
  pagina: 'episodios', titulo: 'Episódios do CowTalk', caminho: 'episodios/', descricao: 'O que rolou nas conversas do CowTalk Podcast.',
  corpo: paginaEpisodios(ctx, { titulo: 'Episódios do CowTalk', descricao: 'Do estúdio para o portal', posts: eps }),
}));
await salvar('conta/index.html', layout(ctx, { pagina: 'conta', titulo: 'Minha conta', caminho: 'conta/', corpo: paginaConta(ctx) }));
await salvar('privacidade/index.html', layout(ctx, { pagina: 'privacidade', titulo: 'Política de privacidade', caminho: 'privacidade/', corpo: paginaPrivacidade(ctx) }));
await salvar('sobre/index.html', layout(ctx, { pagina: 'sobre', titulo: 'Sobre', caminho: 'sobre/', corpo: paginaSobre(ctx) }));
await salvar('busca/index.html', layout(ctx, { pagina: 'busca', titulo: 'Busca', caminho: 'busca/', corpo: '<p class="vazio">Buscando…</p>' }));
await salvar('404.html', layout(ctx, { pagina: '404', titulo: 'Página não encontrada', corpo: pagina404(ctx) }));

// ÍNDICE DO "PERGUNTE ÀS NOTÍCIAS" (busca feita no navegador do leitor, sem custo)
const textoPuro = (s) => String(s || '')
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^#+\s*(.+?)\s*$/gm, (_, h) => (/[.!?:]$/.test(h) ? h : `${h}.`)).replace(/^[-*]\s+/gm, '').replace(/^>\s?/gm, '')
  .replace(/[*_`]+/g, '').replace(/\s*\n+\s*/g, ' ').trim();
const nomeCat = Object.fromEntries(cats.map((c) => [c.slug, c.nome]));
await salvar('busca.json', JSON.stringify(posts.map((p) => ({
  s: p.slug, t: p.titulo, r: p.resumo || '', d: p.publicado_em, cn: nomeCat[p.categoria] || (p.tipo === 'episodio' ? 'Episódio' : ''),
  f: p.fonte_nome || '', x: textoPuro(p.conteudo),
}))));

// FEED, SITEMAP, ROBOTS
const xml = (s) => esc(s);
await salvar('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${xml(config.nome)}</title><link>${SITE_URL}</link><description>${xml(config.descricao)}</description><language>pt-BR</language>
<atom:link href="${SITE_URL}feed.xml" rel="self" type="application/rss+xml"/>
${posts.slice(0, 40).map((p) => `<item><title>${xml(p.titulo)}</title><link>${SITE_URL}noticia/${p.slug}/</link><guid>${SITE_URL}noticia/${p.slug}/</guid><pubDate>${new Date(p.publicado_em).toUTCString()}</pubDate><description>${xml(p.resumo)}</description><content:encoded xmlns:content="http://purl.org/rss/1.0/modules/content/"><![CDATA[${md(p.conteudo)}]]></content:encoded></item>`).join('\n')}
</channel></rss>`);
const urls = ['', 'noticias/', 'episodios/', 'sobre/', 'privacidade/', ...cats.map((c) => `categoria/${c.slug}/`), ...posts.map((p) => `noticia/${p.slug}/`)];
await salvar('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${SITE_URL}${u}</loc></url>`).join('\n')}
</urlset>`);
await salvar('robots.txt', `User-agent: *\nDisallow: ${BASE}admin/\nSitemap: ${SITE_URL}sitemap.xml\n`);
await salvar('.nojekyll', '');
console.log('pronto: dist/');
