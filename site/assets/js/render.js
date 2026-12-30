// Monta o HTML do CowTalk News. Funções puras: rodam no navegador e no build (Node).
import { ESTUDOS } from './science.js';
import { FICHAS } from './fichas.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const seguro = (url) => /^(https?:|mailto:|\/|#)/i.test(String(url || '').trim()) ? String(url).trim() : '';

export function imgSrc(url, base) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return base + String(url).replace(/^\/+/, '');
}

export function absUrl(url, ctx) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return ctx.siteUrl + String(url).replace(/^\/+/, '');
}

export const slugify = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

const TZ = { timeZone: 'America/Sao_Paulo' };
export const fmtData = (iso) => new Intl.DateTimeFormat('pt-BR', { ...TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
export const fmtDataCurta = (iso) => new Intl.DateTimeFormat('pt-BR', { ...TZ, day: '2-digit', month: 'short' }).format(new Date(iso)).replace('.', '');
export const fmtHora = (iso) => new Intl.DateTimeFormat('pt-BR', { ...TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export const hojeExtenso = (d = new Date()) => new Intl.DateTimeFormat('pt-BR', { ...TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);

export function minutosLeitura(texto) {
  const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palavras / 200));
}

// ---------- Markdown simples e seguro ----------
function inline(s) {
  let t = esc(s);
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
    const u = seguro(url.replace(/&amp;/g, '&'));
    return u ? `<img src="${esc(u)}" alt="${alt}" loading="lazy" decoding="async">` : alt;
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => {
    const u = seguro(url.replace(/&amp;/g, '&'));
    if (!u) return txt;
    const fora = /^https?:/i.test(u);
    return `<a href="${esc(u)}"${fora ? ' target="_blank" rel="noopener"' : ''}>${txt}</a>`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return t;
}

export function md(texto) {
  const linhas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let par = [], lista = null, cit = [];
  const fechaPar = () => { if (par.length) { out.push(`<p>${inline(par.join(' '))}</p>`); par = []; } };
  const fechaLista = () => { if (lista) { out.push(`<${lista.tag}>${lista.itens.map((i) => `<li>${inline(i)}</li>`).join('')}</${lista.tag}>`); lista = null; } };
  const fechaCit = () => { if (cit.length) { out.push(`<blockquote><p>${inline(cit.join(' '))}</p></blockquote>`); cit = []; } };
  const fechaTudo = () => { fechaPar(); fechaLista(); fechaCit(); };
  for (const bruta of linhas) {
    const l = bruta.trim();
    let m;
    if (!l) { fechaTudo(); continue; }
    if ((m = l.match(/^(#{2,3})\s+(.+)$/))) { fechaTudo(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = l.match(/^>\s?(.*)$/))) { fechaPar(); fechaLista(); cit.push(m[1]); continue; }
    if ((m = l.match(/^[-*]\s+(.+)$/))) { fechaPar(); fechaCit(); if (!lista || lista.tag !== 'ul') { fechaLista(); lista = { tag: 'ul', itens: [] }; } lista.itens.push(m[1]); continue; }
    if ((m = l.match(/^\d+[.)]\s+(.+)$/))) { fechaPar(); fechaCit(); if (!lista || lista.tag !== 'ol') { fechaLista(); lista = { tag: 'ol', itens: [] }; } lista.itens.push(m[1]); continue; }
    fechaLista(); fechaCit(); par.push(l);
  }
  fechaTudo();
  return out.join('\n');
}

// ---------- Ícones ----------
const I = (d, extra = '') => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICO = {
  busca: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>'),
  menu: I('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  fechar: I('<path d="M6 6l12 12M18 6 6 18"/>'),
  play: I('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
  pessoa: I('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6"/>'),
  salvar: I('<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1z"/>'),
  pausa: I('<path d="M8 5.5v13M16 5.5v13" stroke-width="3"/>'),
  seta: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  voltar: I('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  baixo: I('<path d="m6 9 6 6 6-6"/>'),
  link: I('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  check: I('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  whatsapp: I('<path d="M4 20l1.3-3.8A8 8 0 1 1 8 18.9z"/><path d="M9.2 8.6c.2 2.6 2.6 5 5.2 5.3l1.1-1.2-1.8-.9-.8.8a4.6 4.6 0 0 1-2.4-2.4l.8-.8-.9-1.8z" fill="currentColor" stroke="none"/>'),
  instagram: I('<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".9" fill="currentColor" stroke="none"/>'),
  youtube: I('<rect x="3" y="6" width="18" height="12" rx="3.5"/><path d="M10.5 9.5v5l4.2-2.5z" fill="currentColor" stroke="none"/>'),
  spotify: I('<circle cx="12" cy="12" r="9"/><path d="M7.5 10c3-1 6.5-.7 9 .8M8 13c2.4-.7 5-.5 7 .6M8.6 15.8c1.8-.5 3.7-.3 5.2.5"/>'),
  email: I('<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/>'),
  compartilhar: I('<path d="M12 15V4M8 8l4-4 4 4"/><path d="M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/>'),
  sol: I('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  lua: I('<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>'),
  sobe: I('<path d="M7 14l5-5 5 5"/>'),
  desce: I('<path d="M7 10l5 5 5-5"/>'),
  estavel: I('<path d="M6 12h12"/>'),
};

// ---------- Peças ----------
const catNome = (ctx, slug) => ctx.cats.find((c) => c.slug === slug)?.nome || '';
export const quadroNome = (ctx, slug) => (ctx.config.quadros || []).find((q) => q.slug === slug)?.nome || '';
export const urlPost = (ctx, p) => `${ctx.base}noticia/${p.slug}/`;
export const urlCat = (ctx, slug) => `${ctx.base}categoria/${slug}/`;

function pill(ctx, p, comLink = false) {
  const nome = p.tipo === 'episodio' ? (quadroNome(ctx, p.quadro) || 'Episódio') : catNome(ctx, p.categoria);
  if (!nome) return '';
  const cls = `pill${p.tipo === 'episodio' ? ' pill--ep' : ''}`;
  const cat = p.tipo !== 'episodio' && p.categoria ? ` data-cat="${esc(p.categoria)}"` : '';
  if (comLink && p.categoria && p.tipo !== 'episodio') return `<a class="${cls}"${cat} href="${urlCat(ctx, p.categoria)}">${esc(nome)}</a>`;
  return `<span class="${cls}"${cat}>${esc(nome)}</span>`;
}

function media(ctx, p, { sizes = '(min-width: 1100px) 33vw, 100vw', eager = false } = {}) {
  const src = imgSrc(p.imagem_url, ctx.base);
  if (!src) return `<div class="media media--vazio"><img src="${ctx.base}img/logo-cowtalk.png" alt="" class="media-logo"></div>`;
  return `<div class="media"><img src="${esc(src)}" alt="${esc(p.imagem_alt || p.titulo)}" sizes="${sizes}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></div>`;
}

export function card(ctx, p, { classe = '', revista = false } = {}) {
  return `<article class="card ${classe}" data-id="${p.id}" data-publicado="${esc(p.publicado_em)}"${p.tipo === 'episodio' ? ` data-quadro="${esc(p.quadro || '')}" data-assunto="${esc(p.categoria || '')}"` : ''}>
  <a class="card-link" href="${urlPost(ctx, p)}" aria-label="${esc(p.titulo)}"></a>
  ${media(ctx, p)}
  ${p.tipo === 'episodio' ? `<span class="card-play" aria-hidden="true">${ICO.play}</span>` : ''}
  <div class="card-corpo">
    <div class="card-meta">${pill(ctx, p)}<time datetime="${esc(p.publicado_em)}">${fmtDataCurta(p.publicado_em)}</time></div>
    <h3 class="card-titulo">${esc(p.titulo)}</h3>
    ${p.resumo ? `<p class="card-resumo">${esc(p.resumo)}</p>` : ''}
    ${revista && p.fonte_nome ? `<p class="card-revista">Publicado em <cite>${esc(p.fonte_nome)}</cite></p>` : ''}
  </div>
</article>`;
}

export const cards = (ctx, lista, opts) => lista.map((p) => card(ctx, p, opts)).join('\n');

// ---------- Spotify ----------
// o player só carrega quando o leitor aperta o play (página leve e nenhum cookie do Spotify antes disso); quem liga é o app.js
const refSpotify = (url) => String(url || '').match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(episode|show)\/([A-Za-z0-9]{22})(?:[/?#]|$)/);
function tocadorSpotify(url, { titulo, texto, abrir }) {
  const m = refSpotify(url);
  if (!m) return '';
  return `<section class="tocador" data-tocador aria-label="${esc(titulo)}">
  <div class="tocador-capa">
    <button class="tocador-play" type="button" data-spotify="${m[1]}:${m[2]}" data-ev="episodio">
      <span class="tocador-bola">${ICO.play}</span>
      <span class="tocador-texto"><strong>${esc(titulo)}</strong><span>${esc(texto)}</span></span>
    </button>
    <a class="tocador-link" href="https://open.spotify.com/${m[1]}/${m[2]}" target="_blank" rel="noopener" data-ev="episodio">${ICO.spotify}<span>${esc(abrir)}</span></a>
  </div>
</section>`;
}

// escolha de cor do site: quem troca e guarda é o app.js; o botão aceso segue a classe do <html>, sem piscar ao abrir a página
const botaoTema = () => `<div class="tema" role="group" aria-label="Cor do site"><button type="button" data-tema="claro">${ICO.sol}Claro</button><button type="button" data-tema="escuro">${ICO.lua}Escuro</button></div>`;

function conseleites(ctx) {
  const c = ctx.config.conseleites;
  if (!c?.itens?.length || new Date() > new Date(`${c.ate}T23:59:59-03:00`)) return '';
  return `<div class="conseleites" role="group" aria-label="Valor de referência dos Conseleites"><p><strong>Conseleite</strong> <span class="cons-longo">${esc(c.periodo)}</span><span class="cons-curto" aria-hidden="true">${esc(c.curto)}</span></p>${c.itens.map((i) => `<a href="${ctx.base}noticia/${esc(i.slug)}/"><span>${esc(i.uf)}</span> <b>${esc(i.valor)}</b></a>`).join('')}</div>`;
}

export function indicadores(ctx) {
  const lista = (ctx.config.indicadores || []).filter((i) => i && i.rotulo && i.valor);
  if (!lista.length) return '';
  const icone = { alta: ICO.sobe, baixa: ICO.desce, estavel: ICO.estavel };
  return `<div class="indicadores" aria-label="Indicadores do leite">
  <div class="indicadores-faixa">
    ${lista.map((i) => `<div class="indicador">
      <span class="indicador-rotulo">${esc(i.rotulo)}</span>
      <strong class="indicador-valor">${esc(i.valor)}</strong>
      ${i.variacao ? `<span class="indicador-var indicador-var--${esc(i.tendencia || 'estavel')}">${icone[i.tendencia] || ''}${esc(i.variacao)}</span>` : ''}
      ${i.fonte ? `<span class="indicador-fonte">${esc(i.fonte)}</span>` : ''}
    </div>`).join('')}
  </div>
</div>`;
}

// "Categorias" no topo: ao passar o mouse (ou clicar), abre um painel com todas, cada uma com a manchete mais recente
// (a Science tem aba própria no menu, por isso fica fora do painel)
const ehScience = (c) => c.slug === 'science';
function navLinks(ctx, atual) {
  const cats = ctx.cats.filter((c) => !ehScience(c));
  const naCat = cats.some((c) => c.slug === atual);
  const itens = cats.map((c) => {
    const ult = ctx.porCat?.[c.slug]?.[0];
    return `<a class="nav-cat" href="${urlCat(ctx, c.slug)}" data-nav="${esc(c.slug)}" data-cat="${esc(c.slug)}"${c.slug === atual ? ' aria-current="page"' : ''}>
        <span class="nav-cat-nome">${esc(c.nome)}</span>
        ${ult ? `<span class="nav-cat-ult">${esc(ult.titulo)}</span>` : ''}
      </a>`;
  }).join('');
  return `<div class="nav-cats" data-nav-cats>
      <button class="nav-cats-botao" type="button" aria-expanded="false" aria-controls="painel-cats"${naCat ? ' data-atual' : ''}>Categorias ${ICO.baixo}</button>
      <div class="nav-painel" id="painel-cats">
        <div class="nav-painel-grade">${itens}</div>
        <a class="nav-painel-todas" href="${ctx.base}noticias/">Todas as notícias ${ICO.seta}</a>
      </div>
    </div>`;
}

function social(ctx) {
  const c = ctx.config;
  const itens = [
    ['instagram', c.instagram, 'Instagram'], ['youtube', c.youtube, 'YouTube'], ['spotify', c.spotify, 'Spotify'],
    ['whatsapp', c.whatsapp, 'WhatsApp'], ['email', c.email ? `mailto:${c.email}` : '', 'E-mail'],
  ].filter(([, u]) => seguro(u));
  return itens.map(([k, u, n]) => `<a class="social" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${n}">${ICO[k]}</a>`).join('');
}

function header(ctx, atual) {
  return `<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo" data-topo>
  <div class="topo-linha">
    <a class="marca" href="${ctx.base}" aria-label="${esc(ctx.config.nome)} — início">
      <img src="${esc(imgSrc(ctx.config.logo_url, ctx.base))}" alt="" width="300" height="138" class="marca-logo">
      <span class="marca-news">News</span>
    </a>
    <nav class="topo-nav" aria-label="Categorias">
      <a href="${ctx.base}"${atual === 'inicio' ? ' aria-current="page"' : ''}>Início</a>
      <a href="${ctx.base}episodios/"${atual === 'episodios' ? ' aria-current="page"' : ''}>Episódios</a>
      ${navLinks(ctx, atual)}
      ${ctx.cats.filter(ehScience).map((c) => `<a href="${urlCat(ctx, c.slug)}" data-cat="${esc(c.slug)}"${c.slug === atual ? ' aria-current="page"' : ''}>${esc(c.nome)}</a>`).join('')}
      <a href="${ctx.base}noticias/"${atual === 'noticias' ? ' aria-current="page"' : ''}>Notícias</a>
    </nav>
    <div class="topo-acoes">
      <button class="btn-icone" type="button" data-abrir-busca aria-label="Buscar notícias">${ICO.busca}</button>
      <button class="topo-conta" type="button" data-conta aria-label="Entrar ou criar conta">${ICO.pessoa}<span data-conta-rotulo>Entrar</span></button>
      <button class="btn-icone topo-menu" type="button" data-abrir-menu aria-label="Abrir menu">${ICO.menu}</button>
    </div>
  </div>
</header>`;
}

function footer(ctx) {
  return `<footer class="rodape">
  <div class="rodape-grade">
    <div class="rodape-marca">
      <img src="${esc(imgSrc(ctx.config.logo_url, ctx.base))}" alt="${esc(ctx.config.nome)}" width="150" height="69" loading="lazy">
      <p>${esc(ctx.config.rodape)}</p>
      <div class="rodape-social">${social(ctx)}</div>
      ${botaoTema()}
    </div>
    <nav class="rodape-nav" aria-label="Seções">
      <h2>Seções</h2>
      <a href="${ctx.base}">Início</a>
      <a href="${ctx.base}noticias/">Todas as notícias</a>
      <a href="${ctx.base}episodios/">Episódios do CowTalk</a>
      ${ctx.cats.map((c) => `<a href="${urlCat(ctx, c.slug)}">${esc(c.nome)}</a>`).join('')}
    </nav>
    <nav class="rodape-nav" aria-label="Institucional">
      <h2>CowTalk News</h2>
      <a href="${ctx.base}sobre/">Sobre</a>
      <a href="${ctx.base}privacidade/">Privacidade</a>
      <a href="${ctx.base}feed.xml">RSS</a>
      <a href="${ctx.base}admin/" rel="nofollow" data-so-admin hidden>Painel admin</a>
    </nav>
  </div>
  <p class="rodape-fim">© ${new Date().getFullYear()} ${esc(ctx.config.nome)}</p>
</footer>`;
}

function dialogos(ctx) {
  return `<dialog class="busca" data-busca aria-label="Buscar notícias">
  <form class="busca-form" method="get" action="${ctx.base}busca/" role="search">
    ${ICO.busca}
    <input type="search" name="q" placeholder="Buscar notícias e episódios" autocomplete="off" enterkeyhint="search" aria-label="Buscar">
    <button class="btn-icone" type="button" data-fechar aria-label="Fechar busca">${ICO.fechar}</button>
  </form>
  <div class="busca-resultados" data-busca-resultados aria-live="polite"></div>
</dialog>
<dialog class="gaveta" data-menu aria-label="Menu">
  <div class="gaveta-topo">
    <span class="marca-news">Menu</span>
    <button class="btn-icone" type="button" data-fechar aria-label="Fechar menu">${ICO.fechar}</button>
  </div>
  <nav class="gaveta-nav">
    <a href="${ctx.base}">Início</a>
    <a href="${ctx.base}episodios/">Episódios</a>
    ${ctx.cats.map((c) => `<a href="${urlCat(ctx, c.slug)}">${esc(c.nome)}</a>`).join('')}
    <a href="${ctx.base}sobre/">Sobre</a>
    <a href="${ctx.base}conta/" data-conta-menu>Entrar ou criar conta</a>
    <a href="${ctx.base}admin/" rel="nofollow" data-so-admin hidden>Painel admin</a>
  </nav>
  <div class="gaveta-tema"><span>Cor do site</span>${botaoTema()}</div>
  <div class="gaveta-social">${social(ctx)}</div>
</dialog>
<dialog class="busca conta-dlg" data-conta-dlg aria-labelledby="conta-titulo">
  <div class="conta-dlg-topo">
    <h2 id="conta-titulo">Sua conta no ${esc(ctx.config.nome)}</h2>
    <button class="btn-icone" type="button" data-fechar aria-label="Fechar">${ICO.fechar}</button>
  </div>
  <p class="conta-aviso" data-conta-aviso hidden></p>
  <div class="conta-abas" role="tablist" aria-label="Entrar ou criar conta">
    <button type="button" role="tab" aria-selected="true" data-aba="entrar">Entrar</button>
    <button type="button" role="tab" aria-selected="false" data-aba="cadastro">Criar conta</button>
  </div>
  <div class="conta-paineis">
    <form class="conta-form" data-painel="entrar" data-form-entrar>
      <label class="conta-campo"><span>E-mail</span><input class="conta-entrada" name="email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" required></label>
      <label class="conta-campo"><span>Senha</span><input class="conta-entrada" name="senha" type="password" autocomplete="current-password" required></label>
      <button class="btn btn--ouro" type="submit">Entrar</button>
      <p class="conta-msg" data-msg aria-live="polite"></p>
      <button class="conta-link" type="button" data-ir-aba="esqueci">Esqueci minha senha</button>
    </form>
    <form class="conta-form" data-painel="cadastro" data-form-cadastro hidden>
      <p class="conta-dica">Grátis. Salve notícias e episódios para ler e ouvir depois.</p>
      <label class="conta-campo"><span>Nome</span><input class="conta-entrada" name="nome" maxlength="80" autocomplete="name" required></label>
      <label class="conta-campo"><span>E-mail</span><input class="conta-entrada" name="email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" required></label>
      <label class="conta-campo"><span>Senha <small>pelo menos 8 caracteres</small></span><input class="conta-entrada" name="senha" type="password" minlength="8" autocomplete="new-password" required></label>
      <label class="conta-campo"><span>WhatsApp <small>opcional</small></span><input class="conta-entrada" name="whatsapp" type="tel" inputmode="tel" maxlength="30" autocomplete="tel"></label>
      <div class="conta-duas">
        <label class="conta-campo"><span>Estado</span><select class="conta-entrada" name="estado"><option value="">UF</option><option>AC</option><option>AL</option><option>AP</option><option>AM</option><option>BA</option><option>CE</option><option>DF</option><option>ES</option><option>GO</option><option>MA</option><option>MT</option><option>MS</option><option>MG</option><option>PA</option><option>PB</option><option>PR</option><option>PE</option><option>PI</option><option>RJ</option><option>RN</option><option>RS</option><option>RO</option><option>RR</option><option>SC</option><option>SP</option><option>SE</option><option>TO</option></select></label>
        <label class="conta-campo"><span>Cidade</span><input class="conta-entrada" name="cidade" maxlength="80" autocomplete="address-level2"></label>
      </div>
      <label class="conta-campo"><span>O que você faz</span><select class="conta-entrada" name="atividade"><option value="">Escolha</option><option>Produtor de leite</option><option>Funcionário de fazenda</option><option>Técnico ou consultor</option><option>Veterinário</option><option>Zootecnista ou agrônomo</option><option>Indústria ou laticínio</option><option>Cooperativa</option><option>Estudante</option><option>Pesquisador</option><option>Outro</option></select></label>
      <label class="conta-check"><input type="checkbox" name="novidades"><span>Quero receber novidades do CowTalk e ofertas de parceiros, enviadas pelo CowTalk</span></label>
      <label class="conta-check"><input type="checkbox" name="aceite" required><span>Li e aceito a <a href="${ctx.base}privacidade/" target="_blank">política de privacidade</a></span></label>
      <button class="btn btn--ouro" type="submit">Criar conta</button>
      <p class="conta-msg" data-msg aria-live="polite"></p>
    </form>
    <form class="conta-form" data-painel="esqueci" data-form-esqueci hidden>
      <p class="conta-dica">Digite o e-mail da sua conta. Enviamos um link para você criar uma senha nova.</p>
      <label class="conta-campo"><span>E-mail</span><input class="conta-entrada" name="email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" required></label>
      <button class="btn btn--ouro" type="submit">Enviar link</button>
      <p class="conta-msg" data-msg aria-live="polite"></p>
      <button class="conta-link" type="button" data-ir-aba="entrar">Voltar para Entrar</button>
    </form>
  </div>
</dialog>`;
}

export function layout(ctx, pg) {
  const titulo = pg.titulo ? `${pg.titulo} · ${ctx.config.nome}` : `${ctx.config.nome} — ${ctx.config.slogan}`;
  const desc = pg.descricao || ctx.config.descricao;
  const url = ctx.siteUrl + (pg.caminho || '');
  const img = absUrl(pg.imagem || 'img/og-cowtalk-news.png', ctx);
  const cor = /^#[0-9a-f]{6}$/i.test(ctx.config.cor || '') ? ctx.config.cor : '#D9A85C';
  return `<!DOCTYPE html>
<html lang="pt-BR" class="claro" data-base="${ctx.base}">
<head>
<meta charset="utf-8">
<script>try{if(localStorage.getItem("cn-tema")==="escuro")document.documentElement.classList.remove("claro")}catch(e){}</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#0b0a09">
<meta name="color-scheme" content="light dark">
<meta property="og:site_name" content="${esc(ctx.config.nome)}">
<meta property="og:type" content="${pg.tipoOg || 'website'}">
<meta property="og:title" content="${esc(pg.titulo || ctx.config.nome)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:locale" content="pt_BR">
<meta name="twitter:card" content="summary_large_image">
${pg.publicado ? `<meta property="article:published_time" content="${esc(pg.publicado)}">` : ''}
<link rel="icon" href="${ctx.base}img/favicon.png" type="image/png">
<link rel="alternate" type="application/rss+xml" title="${esc(ctx.config.nome)}" href="${ctx.base}feed.xml">
<link rel="preload" href="${ctx.base}assets/fonts/fraunces-latin-full-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${ctx.base}assets/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${ctx.base}assets/css/site.css?v=${ctx.versao}">
<style>:root{--ouro:${cor}}</style>
${pg.entrada ? '<script>try{if(!sessionStorage.getItem("cn-entrada")&&!matchMedia("(max-width:0)").matches){document.documentElement.setAttribute("data-entrada","");sessionStorage.setItem("cn-entrada","1")}}catch(e){}</script>' : ''}
${pg.jsonld ? `<script type="application/ld+json">${JSON.stringify(pg.jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${pg.classe || ''}" data-pagina="${pg.pagina || ''}">
${pg.progresso ? '<div class="progresso" aria-hidden="true"></div>' : ''}
${header(ctx, pg.pagina)}
<main id="conteudo" tabindex="-1">
${pg.corpo}
</main>
${footer(ctx)}
${dialogos(ctx)}
<div class="toasts" aria-live="polite"></div>
<script type="application/json" id="ctx">${JSON.stringify({ config: ctx.config, cats: ctx.cats }).replace(/</g, '\\u003c')}</script>
<script type="module" src="${ctx.base}assets/js/app.js?v=${ctx.versao}"></script>
</body>
</html>`;
}

// faixa do patrocinador (editável no painel, em Configurações do site)
// no topo e nas listas, as mensagens ("takes") passam uma de cada vez, com a foto ao lado
export function faixaPatrocinio(ctx, onde = '') {
  // cada marca aparece só nos lugares dela ("lugares"); a principal (Cowmed) fica com topo, listas e fim da notícia
  const LUGARES_PRINCIPAL = ['topo', 'lista', 'artigo'];
  const marcas = [ctx.config.patrocinio, ...(Array.isArray(ctx.config.patrocinios_extra) ? ctx.config.patrocinios_extra : [])]
    .filter((f, i) => f?.ativo && f.link && seguro(f.link) && (Array.isArray(f.lugares) ? f.lugares : i ? [] : LUGARES_PRINCIPAL).includes(onde || 'topo'));
  const attr = (f) => ` data-pat-marca="${esc(slugMarca(f))}"`;
  if (marcas.length < 2) return marcas.length ? umaFaixa(ctx, marcas[0], onde, attr(marcas[0])) : '';
  // topo e listas: uma faixa só, que alterna uma mensagem de cada marca
  if (onde !== 'artigo') {
    const seq = faixaSequencia(ctx, marcas, onde);
    if (seq) return seq;
  }
  // fim da notícia (uma mensagem só): o app.js mostra uma marca por página aberta, em rodízio
  return `<div class="pat-grupo" data-pat-grupo>${marcas.map((f, i) => umaFaixa(ctx, f, onde, `${attr(f)}${i ? ' hidden' : ''}`)).join('')}</div>`;
}

const slugMarca = (f) => String(f.marca || 'patrocinador').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const takesDe = (f) => (Array.isArray(f.takes) ? f.takes : []).filter((t) => t && (t.titulo || t.texto));

// várias marcas na mesma faixa: uma mensagem de cada marca, alternando;
// logo, botão, link e cores acompanham a marca da mensagem que está na tela
function faixaSequencia(ctx, marcas, onde) {
  const lista = marcas.map((f, m) => ({ f, m, takes: takesDe(f) })).filter((x) => x.takes.length);
  if (lista.length < 2) return '';
  // intercalado: 1 mensagem de cada marca por vez (Cowmed, DeLaval, Cowmed, DeLaval…)
  const todos = [];
  const maior = Math.max(...lista.map((x) => x.takes.length));
  for (let k = 0; k < maior; k++) for (const { f, m, takes } of lista) if (takes[k]) todos.push({ t: takes[k], m, f });
  const ev = (f) => `patrocinio:${f.marca || 'patrocinador'}`;
  const texto = (t) => `${t.titulo ? `<strong>${esc(t.titulo)}</strong>` : ''}${t.texto ? `<span>${esc(t.texto)}</span>` : ''}`;
  const logos = lista.map(({ f, m }, i) => {
    const logo = imgSrc(f.logo_url, ctx.base);
    const cls = `pat-logo${i ? '' : ' on'}`;
    return logo ? `<img class="patrocinio-logo ${cls}" data-m="${m}" src="${esc(logo)}" alt="${esc(f.marca || '')}" decoding="async">` : `<strong class="patrocinio-marca ${cls}" data-m="${m}">${esc(f.marca || '')}</strong>`;
  }).join('');
  const botoes = lista.map(({ f, m }, i) => `<span class="patrocinio-botao pat-botao${i ? '' : ' on'}" data-m="${m}">${esc(f.botao || 'Saiba mais')} ${ICO.seta}</span>`).join('');
  const primeiro = lista[0].f;
  const fotos = todos.some((x) => x.t.imagem) ? todos.map((x, i) => `<img class="${i ? '' : 'on'}" src="${esc(imgSrc(x.t.imagem || todos.find((y) => y.t.imagem).t.imagem, ctx.base))}" alt="" sizes="(min-width: 760px) 44vw, 100vw" ${i ? 'loading="lazy"' : ''} decoding="async">`).join('') : '';
  return `<aside class="patrocinio patrocinio--${onde || 'topo'} patrocinio--rotativo${fotos ? '' : ' patrocinio--sem-foto'}" aria-label="Patrocínio" data-pat data-pat-marca="${esc(slugMarca(primeiro))}">
  <a class="patrocinio-link" href="${esc(primeiro.link)}" target="_blank" rel="sponsored noopener" data-ev="${esc(ev(primeiro))}" data-pat-link>
    <span class="pat-corpo">
      <span class="pat-cabeca"><span class="pat-logos">${logos}</span><span class="patrocinio-selo">Patrocínio</span></span>
      <span class="pat-takes">${todos.map((x, i) => `<span class="pat-take patrocinio-texto${i ? '' : ' on'}" data-m="${x.m}" data-marca="${esc(slugMarca(x.f))}" data-link="${esc(x.f.link)}" data-ev="${esc(ev(x.f))}"${i ? ' aria-hidden="true"' : ''}>${texto(x.t)}</span>`).join('')}</span>
      <span class="pat-botoes">${botoes}</span>
    </span>
    ${fotos ? `<span class="pat-fotos" aria-hidden="true">${fotos}</span>` : ''}
  </a>
  <div class="pat-ctrl">
    <div class="pat-barras">${todos.map((x, i) => `<button class="pat-barra${i ? '' : ' on'}" type="button" data-pat-ir="${i}" aria-label="${esc(x.f.marca || 'Patrocínio')}: mensagem ${i + 1} de ${todos.length}"${i ? '' : ' aria-current="true"'}><i></i></button>`).join('')}</div>
    <button class="pat-pausa" type="button" data-pat-pausa aria-label="Pausar as mensagens">${ICO.pausa}${ICO.play}</button>
  </div>
</aside>`;
}

function umaFaixa(ctx, f, onde, extra = '') {
  const logo = imgSrc(f.logo_url, ctx.base);
  const logoHtml = logo ? `<img class="patrocinio-logo" src="${esc(logo)}" alt="${esc(f.marca || '')}" loading="${onde === 'artigo' ? 'lazy' : 'eager'}" decoding="async">` : `<strong class="patrocinio-marca">${esc(f.marca || '')}</strong>`;
  const botao = f.botao ? `<span class="patrocinio-botao">${esc(f.botao)} ${ICO.seta}</span>` : '';
  const abre = `<a class="patrocinio-link" href="${esc(f.link)}" target="_blank" rel="sponsored noopener" data-ev="patrocinio:${esc(f.marca || 'patrocinador')}">`;
  const takes = (Array.isArray(f.takes) ? f.takes : []).filter((t) => t && (t.titulo || t.texto));
  const texto = (t) => `${t.titulo ? `<strong>${esc(t.titulo)}</strong>` : ''}${t.texto ? `<span>${esc(t.texto)}</span>` : ''}`;

  if (onde === 'artigo' || !takes.length) {
    const t = takes[0] || f;
    return `<aside class="patrocinio${onde ? ` patrocinio--${onde}` : ''}" aria-label="Patrocínio"${extra}>
  ${abre}
    <span class="patrocinio-selo">Patrocínio</span>
    ${logoHtml}
    <span class="patrocinio-texto">${texto(t)}</span>
    ${botao}
  </a>
</aside>`;
  }

  const primeiraFoto = takes.find((t) => t.imagem)?.imagem;
  const fotos = primeiraFoto ? takes.map((t, i) => `<img class="${i ? '' : 'on'}" src="${esc(imgSrc(t.imagem || primeiraFoto, ctx.base))}" alt="" sizes="(min-width: 760px) 44vw, 100vw" ${i ? 'loading="lazy"' : ''} decoding="async">`).join('') : '';
  const varios = takes.length > 1;
  return `<aside class="patrocinio patrocinio--${onde || 'topo'} patrocinio--rotativo${fotos ? '' : ' patrocinio--sem-foto'}" aria-label="Patrocínio" data-pat${extra}>
  ${abre}
    <span class="pat-corpo">
      <span class="pat-cabeca">${logoHtml}<span class="patrocinio-selo">Patrocínio</span></span>
      <span class="pat-takes">${takes.map((t, i) => `<span class="pat-take patrocinio-texto${i ? '' : ' on'}"${i ? ' aria-hidden="true"' : ''}>${texto(t)}</span>`).join('')}</span>
      ${botao}
    </span>
    ${fotos ? `<span class="pat-fotos" aria-hidden="true">${fotos}</span>` : ''}
  </a>
  ${varios ? `<div class="pat-ctrl">
    <div class="pat-barras">${takes.map((t, i) => `<button class="pat-barra${i ? '' : ' on'}" type="button" data-pat-ir="${i}" aria-label="Mensagem ${i + 1} de ${takes.length}"${i ? '' : ' aria-current="true"'}><i></i></button>`).join('')}</div>
    <button class="pat-pausa" type="button" data-pat-pausa aria-label="Pausar as mensagens">${ICO.pausa}${ICO.play}</button>
  </div>` : ''}
</aside>`;
}

// ---------- Páginas ----------
// um bloco por categoria: a notícia mais recente em destaque e as seguintes em lista
function blocoCategoria(ctx, c, lista) {
  const [lider, ...resto] = lista;
  return `<section class="secao secao--cat" data-cat="${esc(c.slug)}" id="cat-${esc(c.slug)}" aria-labelledby="t-cat-${esc(c.slug)}">
  <div class="secao-topo">
    <h2 class="secao-titulo" id="t-cat-${esc(c.slug)}"><a href="${urlCat(ctx, c.slug)}">${esc(c.nome)}</a></h2>
    <a class="link-mais" href="${urlCat(ctx, c.slug)}">Ver tudo em ${esc(c.nome)} ${ICO.seta}</a>
  </div>
  <div class="cat-bloco${resto.length ? '' : ' cat-bloco--so'}">
    ${card(ctx, lider, { classe: 'card--lider' })}
    ${resto.length ? `<div class="cat-lista">${resto.map((p) => `<article class="item" data-id="${p.id}">
      <a class="card-link" href="${urlPost(ctx, p)}" aria-label="${esc(p.titulo)}"></a>
      ${media(ctx, p, { sizes: '140px' })}
      <div class="item-corpo"><time datetime="${esc(p.publicado_em)}">${fmtDataCurta(p.publicado_em)}</time><h3>${esc(p.titulo)}</h3></div>
    </article>`).join('')}</div>` : ''}
  </div>
</section>`;
}

// último episódio: no computador, ocupa o espaço embaixo dos destaques; no celular, é uma faixa baixa
function faixaUltimoEp(ctx, e) {
  const m = refSpotify(e?.url);
  if (!m) return '';
  const src = imgSrc(e.imagem, ctx.base);
  const titulo = e.slug ? `<a href="${ctx.base}noticia/${esc(e.slug)}/">${esc(e.titulo)}</a>` : esc(e.titulo);
  return `<section class="ultimo" data-tocador="cartao" aria-labelledby="t-ultimo">
    ${src ? `<img class="ultimo-foto${e.capa ? ' ultimo-foto--capa' : ''}" src="${esc(src)}" alt="" decoding="async">` : ''}
    <div class="ultimo-corpo">
      <p class="ultimo-selo">Último episódio${e.min ? `<span>${Number(e.min)} min</span>` : ''}</p>
      <h2 class="ultimo-titulo" id="t-ultimo">${titulo}</h2>
    </div>
    <button class="ultimo-play" type="button" data-spotify="${m[1]}:${m[2]}" data-ev="episodio"><span class="tocador-bola">${ICO.play}</span><strong>Ouvir episódio</strong></button>
  </section>`;
}

const idEstudo = (e) => `estudo-${slugify(e.tema)}`;

export function paginaInicio(ctx, { ultimoEp, destaques, ultimas, episodios, temMais, porCategoria = [] }) {
  const [principal, ...lado] = destaques;
  const hoje = hojeExtenso();
  const ultimo = faixaUltimoEp(ctx, ultimoEp);
  const hero = principal ? `<section class="hero" data-entrada>
  <a class="hero-principal" href="${urlPost(ctx, principal)}">
    ${media(ctx, principal, { sizes: '(min-width: 1100px) 60vw, 100vw', eager: true })}
    <div class="hero-texto">
      <div class="card-meta">${pill(ctx, principal)}<time datetime="${esc(principal.publicado_em)}">${fmtData(principal.publicado_em)}</time></div>
      <h1 class="hero-titulo">${esc(principal.titulo)}</h1>
      ${principal.resumo ? `<p class="hero-resumo">${esc(principal.resumo)}</p>` : ''}
    </div>
  </a>
  ${lado.length ? `<div class="hero-lado">
    <h2 class="rotulo">Em destaque</h2>
    ${lado.map((p) => `<a class="hero-item" href="${urlPost(ctx, p)}">
      ${media(ctx, p, { sizes: '160px' })}
      <div><div class="card-meta">${pill(ctx, p)}</div><h3>${esc(p.titulo)}</h3></div>
    </a>`).join('')}
    ${ultimo}
  </div>` : ''}
</section>` : `<section class="vazio"><h1>${esc(ctx.config.nome)}</h1><p>As primeiras notícias chegam em breve.</p></section>`;

  const eps = episodios.length ? `<section class="secao secao--eps" aria-labelledby="t-eps">
  <div class="secao-topo">
    <h2 class="secao-titulo" id="t-eps">Do estúdio do CowTalk</h2>
    <div class="trilho-ctrl">
      <button class="btn-icone" type="button" data-trilho="-1" aria-label="Episódios anteriores">${ICO.voltar}</button>
      <button class="btn-icone" type="button" data-trilho="1" aria-label="Próximos episódios">${ICO.seta}</button>
      <a class="link-mais" href="${ctx.base}episodios/">Todos ${ICO.seta}</a>
    </div>
  </div>
  <div class="trilho" data-trilho-lista>${cards(ctx, episodios, { classe: 'card--ep' })}</div>
</section>` : '';

  const newest = ultimas[0]?.publicado_em || principal?.publicado_em || '';
  return `<div class="faixa-data"><span>${esc(hoje).replace(/^[^,]+, | de \d{4}$/g, '<span class="data-extra">$&</span>')}</span>${botaoTema()}</div>
${indicadores(ctx)}
${conseleites(ctx)}
${faixaPatrocinio(ctx, 'topo')}
${hero}
${lado.length ? '' : ultimo}
${eps}
<section class="secao" aria-labelledby="t-ultimas">
  <div class="secao-topo"><h2 class="secao-titulo" id="t-ultimas">Últimas notícias</h2>${temMais ? `<a class="link-mais" href="${ctx.base}noticias/">Todas as notícias ${ICO.seta}</a>` : ''}</div>
  <div class="novas" data-novas hidden></div>
  <div class="grade" data-grade data-newest="${esc(newest)}" data-filtro='{"tipo":"noticia"}' data-excluir="${destaques.map((p) => p.id).join(',')}">${cards(ctx, ultimas)}</div>
</section>
${faixaPatrocinio(ctx, 'meio')}
${porCategoria.length ? `<nav class="editorias" aria-label="Notícias por categoria">
  <span class="rotulo">Por categoria</span>
  <div class="editorias-lista">${porCategoria.map(({ cat }) => `<a class="chip-cat" data-cat="${esc(cat.slug)}" href="#cat-${esc(cat.slug)}">${esc(cat.nome)}</a>`).join('')}</div>
</nav>
${porCategoria.map(({ cat, posts }) => blocoCategoria(ctx, cat, posts)).join('\n')}` : ''}`;
}

// página de episódios: todos os episódios na página, com filtro por quadro e por assunto
export function paginaEpisodios(ctx, { titulo, descricao, posts }) {
  const conta = (campo, slug) => posts.filter((p) => (p[campo] || '') === slug).length;
  const quadros = (ctx.config.quadros || []).map((q) => ({ ...q, n: conta('quadro', q.slug) })).filter((q) => q.n);
  const assuntos = ctx.cats.map((c) => ({ slug: c.slug, nome: c.nome, n: conta('categoria', c.slug) })).filter((c) => c.n);
  const grupo = (nome, chave, itens) => `<div class="filtro-grupo" role="group" aria-labelledby="f-${chave}">
    <span class="filtro-rotulo" id="f-${chave}">${nome}</span>
    <div class="filtro-chips">
      <button class="chip-cat" type="button" data-filtro="${chave}" data-valor="" aria-pressed="true">Todos <span class="chip-n">${posts.length}</span></button>
      ${itens.map((i) => `<button class="chip-cat" type="button" data-filtro="${chave}" data-valor="${esc(i.slug)}"${chave === 'assunto' ? ` data-cat="${esc(i.slug)}"` : ''} aria-pressed="false">${esc(i.nome)} <span class="chip-n">${i.n}</span></button>`).join('')}
    </div>
  </div>`;
  return `<header class="lista-topo">
  <p class="rotulo">${esc(descricao || '')}</p>
  <h1 class="lista-titulo">${esc(titulo)}</h1>
</header>
${tocadorSpotify(ctx.config.spotify, { titulo: 'Ouça o episódio mais recente', texto: 'Completo para quem está logado no Spotify; sem login, toca uma prévia', abrir: 'Seguir no Spotify' })}
${faixaPatrocinio(ctx, 'lista')}
<section class="secao" data-episodios>
  <div class="filtros">
    ${quadros.length > 1 ? grupo('Quadro', 'quadro', quadros) : ''}
    ${assuntos.length > 1 ? grupo('Assunto', 'assunto', assuntos) : ''}
    <p class="filtro-total" aria-live="polite" data-filtro-total>${posts.length} episódios</p>
  </div>
  <div class="grade grade--eps">${cards(ctx, posts)}</div>
  <div class="filtro-vazio" data-filtro-vazio hidden>
    <p>Nenhum episódio com esses filtros ainda.</p>
    <button class="btn" type="button" data-filtro-limpar>Ver todos os episódios</button>
  </div>
</section>`;
}

// texto de abertura e aviso de lista vazia de categorias que pedem explicação
const TEXTO_CAT = {
  science: {
    texto: 'Estudos de revistas científicas sobre a vaca leiteira, explicados para quem está na fazenda, com link para o artigo original.',
    vazio: 'As notícias sobre estudos novos estão a caminho.',
    semAnuncio: true,
  },
};

// abertura da Science: a curva de lactação pelo modelo de Wood (Nature, 1967), y(t) = a·t^b·e^(−ct), em papel milimetrado
function curvaWood() {
  const a = 17, b = 0.2, c = 0.004; // valores de exemplo: pico no dia b/c = 50, perto de 30 L
  const L = 40, R = 412, T = 20, B = 236, DIAS = 305, MAX = 40;
  const x = (d) => +(L + (d / DIAS) * (R - L)).toFixed(1);
  const y = (l) => +(B - (l / MAX) * (B - T)).toFixed(1);
  const wood = (d) => a * d ** b * Math.exp(-c * d);
  const pts = [];
  for (let d = 1; d <= DIAS; d += d < 20 ? 1 : 6) pts.push(`${x(d)},${y(wood(d))}`);
  pts.push(`${x(DIAS)},${y(wood(DIAS))}`);
  const pico = b / c;
  return `<figure class="wood">
    <svg viewBox="0 0 430 280" role="img" aria-label="Curva de lactação: a produção sobe até o pico, perto do dia 50, e depois cai aos poucos até o dia 305">
      <g class="wood-eixo">${[10, 20, 30, 40].map((l) => `<path d="M${L} ${y(l)}H${R}"/><text x="${L - 8}" y="${y(l) + 4}" text-anchor="end">${l}</text>`).join('')}
      ${[0, 100, 200, 305].map((d) => `<path d="M${x(d)} ${B}v5"/><text x="${x(d)}" y="${B + 20}" text-anchor="${d === 305 ? 'end' : 'middle'}">${d}</text>`).join('')}
      <path class="wood-base" d="M${L} ${T}V${B}H${R}"/>
      <text x="${L}" y="${T - 8}">litros por dia</text><text x="${(L + R) / 2}" y="${B + 39}" text-anchor="middle">dias em lactação</text></g>
      <path class="wood-pico" d="M${x(pico)} ${y(wood(pico))}V${B}"/>
      <polygon class="wood-area" points="${L},${B} ${pts.join(' ')} ${R},${B}"/>
      <polyline class="wood-curva" pathLength="1" points="${pts.join(' ')}"/>
      <circle class="wood-ponto" cx="${x(pico)}" cy="${y(wood(pico))}" r="5"/>
      <text class="wood-rotulo" x="${x(pico) + 12}" y="${y(wood(pico)) - 12}">pico, dia ${pico}</text>
    </svg>
    <figcaption><span class="wood-eq"><i>y</i>(<i>t</i>) = <i>a</i> <i>t</i><sup><i>b</i></sup> <i>e</i><sup>−<i>ct</i></sup></span> A curva de lactação pelo modelo de Wood (1967). Exemplo ilustrativo, com <i>a</i> = 17, <i>b</i> = 0,2 e <i>c</i> = 0,004.</figcaption>
  </figure>`;
}
const topoScience = (titulo) => `<header class="sci-topo papel" data-cat="science">
  <div class="sci-abre">
    <h1 class="sci-titulo">CowTalk <em>${esc(titulo)}</em></h1>
    <p class="sci-texto">${esc(TEXTO_CAT.science.texto)}</p>
    <p class="sci-atalhos"><a href="#t-novos">Estudos novos</a><a href="#t-estudos">Estudos do podcast</a></p>
  </div>
  ${curvaWood()}
</header>`;

// estudos que já passaram pelo CowTalk Science: número, ficha, gráfico, trecho da fala e link para o minuto certo do episódio
function estudosScience(ctx) {
  const ficha = (e) => {
    const l = [['Tipo', e.tipo], ['Amostra', e.amostra], ['Local', e.local]].filter(([, v]) => v);
    return l.length ? `<dl class="estudo-ficha">${l.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '';
  };
  const grafico = (g) => (g ? `<figure class="estudo-graf">
        <figcaption>${esc(g.titulo)}</figcaption>
        ${g.itens.map(([nome, v, txt]) => `<div class="barra"><span class="barra-nome">${esc(nome)}</span><span class="barra-trilho"><i style="width:${((v / g.max) * 100).toFixed(1)}%"></i></span><span class="barra-valor">${esc(txt)}</span></div>`).join('')}
      </figure>` : '');
  const item = (e) => `<article class="estudo" id="${idEstudo(e)}">
      <div class="estudo-lado">
        <p class="estudo-tema">${esc(e.tema)}</p>
        <h3 class="estudo-titulo"><span class="estudo-num">${esc(e.numero)}</span> ${esc(e.rotulo)}</h3>
        ${ficha(e)}
      </div>
      <div class="estudo-corpo">
        ${grafico(e.grafico)}
        <p class="estudo-texto">${esc(e.texto)}</p>
        ${e.fala ? `<blockquote class="estudo-fala">“${esc(e.fala)}”</blockquote>` : ''}
        <p class="estudo-fonte">${esc(e.fonte)}${e.doi ? `<br><a href="https://doi.org/${esc(e.doi)}" target="_blank" rel="noopener" data-ev="fonte">doi.org/${esc(e.doi)}</a>` : ''}</p>
        <p class="estudo-links">
          <a href="https://www.youtube.com/watch?v=${esc(e.yt)}&amp;t=${Number(e.t)}s" target="_blank" rel="noopener" data-ev="episodio">${ICO.play}<span>Ver o trecho no ${esc(e.ep)}</span></a>
          ${e.post ? `<a href="${ctx.base}noticia/${esc(e.post)}/">Ouvir o episódio</a>` : ''}
        </p>
      </div>
    </article>`;
  return `<section class="secao secao--cat" data-cat="science" aria-labelledby="t-estudos">
  <div class="secao-topo"><h2 class="secao-titulo" id="t-estudos">O que já rolou no CowTalk Science</h2></div>
  <div class="estudos papel">${ESTUDOS.map(item).join('')}</div>
</section>`;
}

// ficha de um estudo: pergunta, resposta em uma frase, o que fazer e o cuidado; estudo sem ficha escrita usa título e resumo da matéria
export function fichaScience(ctx, p) {
  const f = FICHAS[p.slug] || {};
  const linhas = [['Em uma frase', f.frase || p.resumo], ['Na fazenda', f.fazenda], ['Cuidado', f.cuidado], ['Publicado em', p.fonte_nome]].filter(([, v]) => v);
  return `<article class="ficha papel" data-id="${p.id}" data-tema-ficha="${esc(f.tema || '')}">
    <p class="ficha-tema">${esc(f.tema || 'Estudo novo')}<time datetime="${esc(p.publicado_em)}">${fmtDataCurta(p.publicado_em)}</time></p>
    <h3>${esc(f.pergunta || p.titulo)}</h3>
    <dl>${linhas.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${f.aviso ? `<p class="ficha-aviso">${esc(f.aviso)}</p>` : ''}
    <p class="ficha-links"><a href="${urlPost(ctx, p)}">Ler a explicação</a>${p.fonte_url && seguro(p.fonte_url) ? `<a href="${esc(p.fonte_url)}" target="_blank" rel="noopener" data-ev="fonte">Ver o artigo original</a>` : ''}</p>
  </article>`;
}
function fichasScience(ctx, posts, filtro) {
  const temas = ['Reprodução', 'Nutrição', 'Sanidade', 'Gestão', 'Tecnologia'].filter((t) => posts.some((p) => FICHAS[p.slug]?.tema === t));
  return `${temas.length > 1 ? `<div class="ficha-filtro" role="group" aria-label="Filtrar estudos por tema">${['', ...temas].map((t) => `<button type="button" data-ficha-filtro="${esc(t)}" aria-pressed="${!t}">${t || 'Todos'}</button>`).join('')}</div>` : ''}
  <div class="fichas" data-grade data-filtro='${esc(JSON.stringify(filtro || {}))}'>${posts.map((p) => fichaScience(ctx, p)).join('')}</div>`;
}

export function paginaLista(ctx, { titulo, descricao, posts, temMais, filtro, vazio }) {
  const sci = filtro?.categoria === 'science';
  return `${sci ? topoScience(titulo) : `<header class="lista-topo"${filtro?.categoria ? ` data-cat="${esc(filtro.categoria)}"` : ''}>
  <p class="rotulo">${esc(descricao || '')}</p>
  <h1 class="lista-titulo">${esc(titulo)}</h1>
  ${TEXTO_CAT[filtro?.categoria] ? `<p class="lista-texto">${esc(TEXTO_CAT[filtro.categoria].texto)}</p>` : ''}
</header>`}
${TEXTO_CAT[filtro?.categoria]?.semAnuncio ? '' : faixaPatrocinio(ctx, 'lista')}
<section class="secao${sci ? ' secao--cat" data-cat="science" aria-labelledby="t-novos' : ''}">
  ${sci ? '<div class="secao-topo"><h2 class="secao-titulo" id="t-novos">Estudos novos</h2></div>' : ''}
  ${sci && posts.length ? fichasScience(ctx, posts, filtro) : posts.length ? `<div class="grade" data-grade data-filtro='${esc(JSON.stringify(filtro || {}))}'>${cards(ctx, posts)}</div>` : `<p class="vazio">${esc(vazio || TEXTO_CAT[filtro?.categoria]?.vazio || 'Nada publicado aqui ainda.')}</p>`}
  ${temMais ? `<div class="mais"><button class="btn" type="button" data-carregar>Carregar mais</button></div>` : ''}
</section>
${sci ? estudosScience(ctx) : ''}`;
}

export function paginaPost(ctx, p, relacionadas = []) {
  const src = imgSrc(p.imagem_url, ctx.base);
  const fonte = p.fonte_url && seguro(p.fonte_url)
    ? `<a href="${esc(p.fonte_url)}" target="_blank" rel="noopener" data-ev="fonte">${esc(p.fonte_nome || p.fonte_url)}</a>` : esc(p.fonte_nome);
  const tocador = tocadorSpotify(p.episodio_url, { titulo: 'Ouça o episódio aqui', texto: 'Completo para quem está logado no Spotify; sem login, toca uma prévia', abrir: 'Abrir no Spotify' });
  const ep = !tocador && p.episodio_url && seguro(p.episodio_url)
    ? `<a class="btn btn--ouro" href="${esc(p.episodio_url)}" target="_blank" rel="noopener" data-ev="episodio">${ICO.play}<span>Ouvir o episódio completo</span></a>` : '';
  const url = ctx.siteUrl + `noticia/${p.slug}/`;
  return `<article class="artigo" data-post="${p.id}">
  <header class="artigo-topo">
    <a class="voltar" href="${ctx.base}">${ICO.voltar}<span>Início</span></a>
    <div class="card-meta">${pill(ctx, p, true)}</div>
    <h1 class="artigo-titulo">${esc(p.titulo)}</h1>
    ${p.resumo ? `<p class="artigo-linha-fina">${esc(p.resumo)}</p>` : ''}
    <p class="artigo-meta">
      <span>${esc(p.autor)}</span>
      <span aria-hidden="true">·</span>
      <time datetime="${esc(p.publicado_em)}">${fmtData(p.publicado_em)}, ${fmtHora(p.publicado_em)}</time>
      <span aria-hidden="true">·</span>
      <span>${minutosLeitura(p.conteudo)} min de leitura</span>
    </p>
    <div class="artigo-barra">
      ${p.tipo === 'episodio' ? '' : `<button class="btn btn--sutil" type="button" data-ouvir hidden>${ICO.play}${ICO.pausa}<span>Ouvir a notícia</span></button>`}
      ${botaoTema()}
    </div>
  </header>
  ${src ? `<figure class="artigo-figura">
    <div class="media" style="view-transition-name: vt-hero"><img src="${esc(src)}" alt="${esc(p.imagem_alt || p.titulo)}" fetchpriority="high" decoding="async"></div>
    ${p.imagem_credito ? `<figcaption>${esc(p.imagem_credito)}</figcaption>` : ''}
  </figure>` : ''}
  <div class="artigo-corpo">
    ${tocador}
    <div class="prosa">${md(p.conteudo)}</div>
    ${fonte ? `<p class="artigo-fonte"><span>Fonte</span> ${fonte}</p>` : ''}
    <div class="artigo-acoes">
      ${ep}
      <div class="compartilhar" data-compartilhar data-url="${esc(url)}" data-titulo="${esc(p.titulo)}">
        <button class="btn btn--sutil btn-salvar" type="button" data-salvar="${p.id}" aria-pressed="false">${ICO.salvar}<span>Salvar</span></button>
        <a class="btn btn--sutil" href="https://wa.me/?text=${encodeURIComponent(`${p.titulo} ${url}?utm_source=whatsapp`)}" target="_blank" rel="noopener" data-ev="compartilhar:WhatsApp">${ICO.whatsapp}<span>WhatsApp</span></a>
        <button class="btn btn--sutil" type="button" data-copiar data-ev="compartilhar:Copiar link"><span class="troca"><span class="troca-a">${ICO.link}<span>Copiar link</span></span><span class="troca-b" aria-hidden="true">${ICO.check}<span>Link copiado</span></span></span></button>
        <button class="btn btn--sutil" type="button" data-nativo data-ev="compartilhar:Compartilhar do celular" hidden>${ICO.compartilhar}<span>Compartilhar</span></button>
      </div>
    </div>
  </div>
</article>
${faixaPatrocinio(ctx, 'artigo')}
${relacionadas.length ? `<section class="secao secao--rel" aria-labelledby="t-rel">
  <div class="secao-topo"><h2 class="secao-titulo" id="t-rel">Continue lendo</h2></div>
  <div class="grade">${cards(ctx, relacionadas)}</div>
</section>` : ''}`;
}

export function paginaSobre(ctx) {
  return `<header class="lista-topo"><p class="rotulo">${esc(ctx.config.slogan)}</p><h1 class="lista-titulo">Sobre o ${esc(ctx.config.nome)}</h1></header>
<section class="secao"><div class="prosa prosa--sobre">${md(ctx.config.sobre || ctx.config.descricao)}</div>
<div class="sobre-social">${social(ctx)}</div></section>`;
}

export function paginaConta(ctx) {
  return `<header class="lista-topo"><p class="rotulo">${esc(ctx.config.nome)}</p><h1 class="lista-titulo">Minha conta</h1></header>
<section class="secao conta-pagina" data-conta-pagina>
  <div class="conta-cartao"><p>Carregando sua conta…</p></div>
  <noscript><p>Ative o JavaScript para entrar na sua conta.</p></noscript>
</section>`;
}

export function paginaPrivacidade(ctx) {
  const contato = ctx.config.email ? `pelo e-mail [${ctx.config.email}](mailto:${ctx.config.email})` : 'pelas redes sociais no rodapé do site';
  const texto = `## Quem somos
O ${ctx.config.nome} é o portal de notícias do CowTalk Podcast. Esta página explica quais dados pedimos quando você cria uma conta e o que fazemos com eles.

## O que guardamos
- **Para criar a conta:** nome, e-mail e senha. A senha fica guardada de forma criptografada pelo nosso provedor de login; nem a nossa equipe consegue vê-la.
- **Se você quiser informar:** WhatsApp, estado, cidade e o que você faz (produtor, técnico, estudante…).
- **O que você salva:** as notícias e episódios que você marca como salvos.
- **Visitas ao site:** contamos visitas, leituras e cliques de forma anônima, sem identificar você e sem cookies de anúncio.
- **Cor do site:** se você escolher claro ou escuro, a escolha fica guardada só no seu aparelho.
- **Player do Spotify:** só carrega quando você aperta o play de um episódio. A partir daí, o Spotify recebe dados do seu acesso e pode usar cookies, conforme a [política de privacidade do Spotify](https://www.spotify.com/br-pt/legal/privacy-policy/).

## Para que usamos
- Manter sua conta e seus salvos.
- Entender quem lê o portal (por exemplo, quantos produtores de cada estado) para fazer conteúdo melhor. Para patrocinadores, mostramos só números gerais, sem nome nem contato de ninguém.
- Mandar novidades do CowTalk e ofertas de parceiros **só se você marcar essa opção**. Quem envia é sempre o CowTalk.

## Com quem compartilhamos
Não vendemos seus dados. Patrocinadores e parceiros **não** recebem seus dados pessoais. Os dados ficam guardados no Supabase, o serviço de banco de dados que usamos.

## Seus direitos
Pela LGPD você pode ver, corrigir e apagar seus dados quando quiser:
- **Ver e corrigir:** em Minha conta, na aba Meus dados.
- **Parar de receber novidades:** desmarque a opção em Meus dados.
- **Apagar tudo:** em Minha conta, use "Apagar minha conta". Seu cadastro e seus salvos são apagados na hora.

Dúvidas: fale com a gente ${contato}.

*Atualizada em 30 de dezembro de 2026.*`;
  return `<header class="lista-topo"><p class="rotulo">${esc(ctx.config.nome)}</p><h1 class="lista-titulo">Política de privacidade</h1></header>
<section class="secao"><div class="prosa prosa--sobre">${md(texto)}</div></section>`;
}

export function pagina404(ctx) {
  return `<section class="vazio vazio--404"><p class="rotulo">Erro 404</p><h1>Essa página não existe</h1><p>Pode ter mudado de endereço. Volte para o início ou use a busca.</p><a class="btn btn--ouro" href="${ctx.base}">Ir para o início</a></section>`;
}
