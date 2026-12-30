// CowTalk News — interações do site público
import { getPosts, getPost, getConfig, getCats } from './api.js';
import { card, fichaScience, esc, imgSrc, fmtDataCurta, paginaPost, paginaLista, pagina404, urlPost } from './render.js';
import { BASE, SITE_URL, PAGE_SIZE, SUPABASE_URL } from './config.js';
import { registrarVisita, registrarBusca } from './estatisticas.js';
import { iniciarAssistente } from './assistente.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduz = matchMedia('(prefers-reduced-motion: reduce)');

let ctxCache = null;
async function ctx() {
  if (ctxCache) return ctxCache;
  const dado = $('#ctx');
  if (dado) ctxCache = JSON.parse(dado.textContent);
  else {
    const [config, cats] = await Promise.all([getConfig(), getCats()]);
    ctxCache = { config, cats };
  }
  ctxCache = { base: BASE, siteUrl: SITE_URL, ...ctxCache };
  return ctxCache;
}

// ---------- Avisos ----------
export function toast(msg, ms = 3200) {
  const box = $('.toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  box.append(t);
  setTimeout(() => {
    t.dataset.saindo = '';
    t.addEventListener('transitionend', () => t.remove(), { once: true });
    setTimeout(() => t.remove(), 600);
  }, ms);
}

// ---------- Topo muda de estado ao rolar ----------
function topo() {
  const el = $('[data-topo]');
  if (!el) return;
  let pendente = false;
  const ver = () => { pendente = false; el.toggleAttribute('data-rolou', scrollY > 8); };
  addEventListener('scroll', () => { if (!pendente) { pendente = true; requestAnimationFrame(ver); } }, { passive: true });
  ver();
}

// ---------- Painel "Categorias" do topo: abre ao passar o mouse; clique e teclado também abrem ----------
function painelCategorias() {
  const caixa = $('[data-nav-cats]');
  if (!caixa) return;
  const botao = $('.nav-cats-botao', caixa);
  const marcar = (aberto) => { caixa.toggleAttribute('data-aberto', aberto); botao.setAttribute('aria-expanded', String(aberto)); };
  let espera;
  caixa.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(espera); marcar(true); } });
  caixa.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') espera = setTimeout(() => marcar(false), 160); });
  botao.addEventListener('click', () => marcar(!caixa.hasAttribute('data-aberto')));
  caixa.addEventListener('focusout', (e) => { if (!caixa.contains(e.relatedTarget)) marcar(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && caixa.hasAttribute('data-aberto')) { marcar(false); botao.focus(); } });
  document.addEventListener('click', (e) => { if (!caixa.contains(e.target)) marcar(false); });
}

// ---------- Cor do site: claro (padrão) ou escuro, guardada no aparelho ----------
const lerTema = () => { try { return localStorage.getItem('cn-tema') === 'escuro' ? 'escuro' : 'claro'; } catch { return document.documentElement.classList.contains('claro') ? 'claro' : 'escuro'; } };
function aplicarTema(t) {
  document.documentElement.classList.toggle('claro', t === 'claro');
  $$('[data-tema]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === t)));
}
function tema() {
  aplicarTema(lerTema());
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tema]');
    if (!b) return;
    try { localStorage.setItem('cn-tema', b.dataset.tema); } catch { /* vale só nesta página */ }
    aplicarTema(b.dataset.tema);
  });
  // outra aba trocou, ou a página voltou do histórico
  addEventListener('storage', (e) => { if (e.key === 'cn-tema') aplicarTema(lerTema()); });
  addEventListener('pageshow', (e) => { if (e.persisted) aplicarTema(lerTema()); });
}

// ---------- Ouvir a notícia (voz do próprio aparelho, sem custo e sem enviar nada) ----------
function ouvirNoticia() {
  const btn = $('[data-ouvir]');
  const fala = window.speechSynthesis;
  if (!btn || !fala || !window.SpeechSynthesisUtterance) return;
  const vozPt = () => { const v = fala.getVoices().filter((x) => /^pt/i.test(x.lang)); return v.find((x) => /br/i.test(x.lang)) || v[0]; };
  const mostrar = () => { if (vozPt()) btn.hidden = false; };
  mostrar();
  fala.addEventListener?.('voiceschanged', mostrar);
  const rotulo = $('span', btn);
  let rodada = 0;
  const parar = () => { rodada++; fala.cancel(); btn.removeAttribute('data-tocando'); rotulo.textContent = 'Ouvir a notícia'; };
  btn.addEventListener('click', () => {
    if (btn.hasAttribute('data-tocando')) { parar(); return; }
    const blocos = [$('.artigo-titulo'), $('.artigo-linha-fina'), ...$$('.prosa :is(h2, h3, p, li)')].filter(Boolean).map((e) => e.textContent.trim());
    // frases curtas: alguns navegadores param no meio de um texto longo
    const frases = blocos.flatMap((b) => b.match(/.+?(?:[.!?:;](?=\s)|$)/g) || []).map((f) => f.trim()).filter(Boolean);
    fala.cancel();
    const minha = ++rodada;
    btn.setAttribute('data-tocando', '');
    rotulo.textContent = 'Parar';
    const falar = (i) => {
      if (minha !== rodada) return;
      if (i >= frases.length) { parar(); return; }
      const u = new SpeechSynthesisUtterance(frases[i]);
      u.lang = 'pt-BR'; u.voice = vozPt() || null;
      u.onend = () => falar(i + 1);
      u.onerror = () => { if (minha === rodada) parar(); };
      fala.speak(u);
    };
    falar(0);
  });
  addEventListener('pagehide', parar);
}

// ---------- Filtro das fichas da Science ----------
function aplicarFiltroFichas() {
  const t = $('[data-ficha-filtro][aria-pressed="true"]')?.dataset.fichaFiltro || '';
  $$('.ficha').forEach((f) => { f.hidden = Boolean(t) && f.dataset.temaFicha !== t; });
}
function filtroFichas() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ficha-filtro]');
    if (!b) return;
    $$('[data-ficha-filtro]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    aplicarFiltroFichas();
  });
}

// ---------- Diálogos ----------
function abrir(dlg, peloTeclado = false) {
  if (!dlg || dlg.open) return;
  dlg.classList.toggle('sem-animacao', peloTeclado);
  dlg.showModal();
}
function fechar(dlg) {
  if (!dlg?.open) return;
  dlg.close();
}
function dialogos() {
  const busca = $('[data-busca]');
  const menu = $('[data-menu]');
  $$('[data-abrir-busca]').forEach((b) => b.addEventListener('click', () => { abrir(busca); $('input', busca)?.focus(); }));
  $$('[data-abrir-menu]').forEach((b) => b.addEventListener('click', () => abrir(menu)));
  $$('dialog').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-fechar]')) fechar(d); // clique no fundo fecha
    });
    d.addEventListener('close', () => setTimeout(() => d.classList.remove('sem-animacao'), 260));
  });
  $$('.gaveta-nav a', menu || document).forEach((a) => a.addEventListener('click', () => fechar(menu)));
  // "/" abre a busca na hora (ação de teclado não anima)
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const alvo = e.target;
    if (alvo.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    abrir(busca, true);
    $('input', busca)?.focus();
  });
  if (busca) buscaAoVivo(busca);
}

function buscaAoVivo(dlg) {
  const input = $('input', dlg);
  const caixa = $('[data-busca-resultados]', dlg);
  let timer, tBusca, versao = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { caixa.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      const v = ++versao;
      try {
        const [c, lista] = await Promise.all([ctx(), getPosts({ q, limit: 8 })]);
        if (v !== versao) return;
        clearTimeout(tBusca);
        tBusca = setTimeout(() => registrarBusca(q, lista.length), 1500);
        caixa.innerHTML = lista.length
          ? lista.map((p) => `<a class="busca-item" href="${urlPost(c, p)}">
              <div class="media">${p.imagem_url ? `<img src="${esc(imgSrc(p.imagem_url, c.base))}" alt="" loading="lazy">` : ''}</div>
              <span><strong>${esc(p.titulo)}</strong><small>${fmtDataCurta(p.publicado_em)}${p.tipo === 'episodio' ? ' · Episódio' : ''}</small></span>
            </a>`).join('')
          : `<p class="busca-msg">Nada encontrado para “${esc(q)}”.</p>`;
      } catch {
        if (v === versao) caixa.innerHTML = '<p class="busca-msg">Não deu para buscar agora. Tente de novo.</p>';
      }
    }, 220);
  });
}

// ---------- Revelar ao rolar (uma vez) ----------
const observador = 'IntersectionObserver' in window ? new IntersectionObserver((entradas) => {
  const visiveis = entradas.filter((e) => e.isIntersecting).sort((a, b) =>
    a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
  const passos = [0, 60, 105, 140, 165, 185]; // intervalos que encolhem: onda, não metrônomo
  visiveis.forEach((e, i) => {
    e.target.style.setProperty('--atraso', `${passos[Math.min(i, passos.length - 1)]}ms`);
    e.target.classList.add('visivel');
    observador.unobserve(e.target);
  });
}, { rootMargin: '0px 0px -8% 0px' }) : null;

function revelar(cardsEls, { jaNaTela = false } = {}) {
  if (!observador) return;
  cardsEls.forEach((el) => {
    if (!jaNaTela && el.getBoundingClientRect().top < innerHeight) return; // o que já aparece não espera
    el.classList.add('revelar');
    observador.observe(el);
  });
}

// ---------- Carregar mais ----------
function carregarMais() {
  $$('[data-carregar]').forEach((btn) => {
    const grade = btn.closest('.secao')?.querySelector('[data-grade]');
    if (!grade) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const txt = btn.textContent;
      btn.textContent = 'Carregando…';
      try {
        const filtro = grade.dataset.filtro ? JSON.parse(grade.dataset.filtro) : {};
        const excluir = (grade.dataset.excluir || '').split(',').filter(Boolean);
        const offset = $$('.card, .ficha', grade).length;
        const [c, lista] = await Promise.all([ctx(), getPosts({ ...filtro, excluir, offset, limit: PAGE_SIZE })]);
        const tmp = document.createElement('div');
        tmp.innerHTML = lista.map((p) => (filtro.categoria === 'science' ? fichaScience(c, p) : card(c, p))).join('');
        const novos = [...tmp.children];
        grade.append(...novos);
        revelar(novos, { jaNaTela: true });
        aplicarFiltroFichas();
        if (lista.length < PAGE_SIZE) btn.closest('.mais').remove();
      } catch {
        toast('Não deu para carregar agora. Tente de novo.');
      } finally {
        btn.disabled = false;
        btn.textContent = txt;
      }
    });
  });
}

// ---------- Notícias novas desde a última atualização da página ----------
function novidades() {
  const grade = $('[data-grade][data-newest]');
  const caixa = $('[data-novas]');
  if (!grade || !caixa) return;
  let pendentes = [];
  const checar = async () => {
    const desde = grade.dataset.newest;
    if (!desde || document.hidden) return;
    try {
      const ids = new Set($$('[data-id]').map((e) => e.dataset.id));
      pendentes = (await getPosts({ depoisDe: desde, limit: 6 })).filter((p) => !ids.has(String(p.id)));
    } catch { return; }
    if (!pendentes.length) return;
    caixa.hidden = false;
    caixa.innerHTML = `<button class="novas-btn" type="button">${pendentes.length === 1 ? '1 notícia nova' : `${pendentes.length} notícias novas`} · ver</button>`;
  };
  caixa.addEventListener('click', async () => {
    const c = await ctx();
    const tmp = document.createElement('div');
    tmp.innerHTML = pendentes.map((p) => card(c, p)).join('');
    const novos = [...tmp.children];
    grade.prepend(...novos);
    grade.dataset.newest = pendentes[0].publicado_em;
    caixa.hidden = true;
    caixa.innerHTML = '';
    novos.forEach((el, i) => { el.classList.add('revelar'); el.style.setProperty('--atraso', `${[0, 60, 105, 140, 165, 185][i] ?? 185}ms`); });
    requestAnimationFrame(() => requestAnimationFrame(() => novos.forEach((el) => el.classList.add('visivel'))));
  });
  setTimeout(checar, 1500);
  setInterval(checar, 3 * 60 * 1000);
}

// ---------- Trilho de episódios ----------
function trilho() {
  const lista = $('[data-trilho-lista]');
  if (!lista) return;
  $$('[data-trilho]').forEach((b) => b.addEventListener('click', () => {
    lista.scrollBy({ left: Number(b.dataset.trilho) * lista.clientWidth * 0.85, behavior: reduz.matches ? 'auto' : 'smooth' });
  }));
}

// ---------- Compartilhar ----------
function compartilhar() {
  $$('[data-compartilhar]').forEach((box) => {
    const url = box.dataset.url, titulo = box.dataset.titulo;
    const copiar = $('[data-copiar]', box);
    let t;
    copiar?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(`${url}?utm_source=link`); } catch { toast('Copie o endereço na barra do navegador.'); return; }
      copiar.setAttribute('data-copiado', '');
      clearTimeout(t);
      t = setTimeout(() => copiar.removeAttribute('data-copiado'), 1800);
    });
    const nativo = $('[data-nativo]', box);
    if (nativo && navigator.share) {
      nativo.hidden = false;
      nativo.addEventListener('click', () => navigator.share({ title: titulo, url: `${url}?utm_source=compartilhar` }).catch(() => {}));
    }
  });
}

// ---------- Transição da imagem: card → notícia (e de volta) ----------
const NOME = 'vt-hero';
function limparNomes() { $$('.media').forEach((m) => { if (m.style.viewTransitionName === NOME && !m.closest('.artigo-figura')) m.style.viewTransitionName = ''; }); }
function transicoes() {
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (!new URL(link.href, location.href).pathname.startsWith(`${BASE}noticia/`)) return;
    const item = link.closest('.card, .hero-principal, .hero-item, .busca-item') || link;
    const media = item.matches?.('.media') ? item : item.querySelector('.media');
    if (!media || link.closest('.artigo')) return;
    limparNomes();
    media.style.viewTransitionName = NOME;
  });
  addEventListener('pageshow', limparNomes);
  // voltando da notícia: o card certo recebe o nome antes do quadro aparecer
  addEventListener('pagereveal', (e) => {
    if (!e.viewTransition || !window.navigation?.activation?.from) return;
    const de = new URL(navigation.activation.from.url);
    if (!de.pathname.startsWith(`${BASE}noticia/`) || $('.artigo')) return;
    const link = $$('a[href]').find((a) => new URL(a.href, location.href).pathname === de.pathname);
    const media = link?.closest('.card, .hero-principal, .hero-item')?.querySelector('.media') || link?.querySelector('.media');
    if (!media) { e.viewTransition.skipTransition(); return; }
    const r = media.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return; // fora da tela: só o fade
    media.style.viewTransitionName = NOME;
    e.viewTransition.finished.finally(limparNomes);
  });
}

// ---------- Páginas montadas no navegador (404 do GitHub Pages e busca) ----------
async function montarNoNavegador() {
  const pagina = document.body.dataset.pagina;
  const main = $('#conteudo');
  if (pagina === 'busca') {
    const q = new URLSearchParams(location.search).get('q') || '';
    const c = await ctx();
    const lista = q ? await getPosts({ q, limit: 30 }) : [];
    if (q) registrarBusca(q, lista.length);
    main.innerHTML = paginaLista(c, { titulo: q ? `“${q}”` : 'Buscar', descricao: `${lista.length} resultado${lista.length === 1 ? '' : 's'}`, posts: lista, vazio: q ? 'Nada encontrado. Tente outra palavra.' : 'Digite algo na busca.' });
    document.title = `Busca: ${q} · CowTalk News`;
    return;
  }
  if (pagina !== '404') return;
  const caminho = location.pathname.slice(BASE.length - 1);
  const m = caminho.match(/^\/noticia\/([a-z0-9-]+)\/?$/);
  const mc = caminho.match(/^\/categoria\/([a-z0-9-]+)\/?$/);
  if (!m && !mc) return;
  const c = await ctx();
  try {
    if (m) {
      const post = await getPost(m[1]);
      if (!post) return;
      const rel = await getPosts({ categoria: post.categoria || undefined, excluir: [post.id], limit: 3 });
      main.innerHTML = paginaPost(c, post, rel);
      document.title = `${post.titulo} · ${c.config.nome}`;
      document.body.dataset.pagina = 'noticia';
      if (!$('.progresso')) document.body.insertAdjacentHTML('afterbegin', '<div class="progresso" aria-hidden="true"></div>');
    } else {
      const cat = c.cats.find((x) => x.slug === mc[1]);
      if (!cat) return;
      const posts = await getPosts({ categoria: cat.slug, limit: PAGE_SIZE });
      main.innerHTML = paginaLista(c, { titulo: cat.nome, descricao: 'Categoria', posts, temMais: posts.length === PAGE_SIZE, filtro: { categoria: cat.slug } });
      document.title = `${cat.nome} · ${c.config.nome}`;
    }
  } catch { /* fica a página 404 */ }
}

// ---------- Faixa do patrocinador: mensagens que passam ----------
// o tempo de cada mensagem é a própria barra de progresso (CSS); quando ela termina, passa para a próxima
function patrocinio() {
  // várias marcas: mostra uma por página aberta, em rodízio (a mesma marca em todas as faixas da página)
  const grupos = $$('[data-pat-grupo]');
  if (grupos.length) {
    let n = 0;
    try { n = (Number(localStorage.getItem('cn-pat')) || 0) + 1; localStorage.setItem('cn-pat', String(n)); } catch { n = Math.floor(Math.random() * 10); }
    grupos.forEach((g) => { const filhos = [...g.children]; filhos.forEach((f, i) => { f.hidden = i !== n % filhos.length; }); });
  }
  $$('[data-pat]').forEach((el) => {
    const barras = $$('.pat-barra', el);
    if (barras.length < 2 || el.dataset.patPronto) return;
    el.dataset.patPronto = '1';
    const takes = $$('.pat-take', el);
    const fotos = $$('.pat-fotos img', el);
    const btn = $('[data-pat-pausa]', el);
    let atual = 0;
    let pausado = reduz.matches; // quem pede menos movimento vê a faixa parada e passa as mensagens quando quiser
    const ir = (n) => {
      atual = (n + takes.length) % takes.length;
      takes.forEach((t, k) => { t.classList.toggle('on', k === atual); t.toggleAttribute('aria-hidden', k !== atual); });
      fotos.forEach((f, k) => f.classList.toggle('on', k === atual));
      barras.forEach((b, k) => {
        b.classList.remove('on');
        b.classList.toggle('feita', k < atual);
        b.toggleAttribute('aria-current', k === atual);
      });
      void barras[atual].offsetWidth; // reinicia a barra mesmo se for a mesma
      barras[atual].classList.add('on');
      // faixa com várias marcas: logo, botão, link e cores seguem a marca da mensagem
      const t = takes[atual];
      if (t.dataset.marca) {
        el.dataset.patMarca = t.dataset.marca;
        $$('.pat-logo, .pat-botao', el).forEach((x) => x.classList.toggle('on', x.dataset.m === t.dataset.m));
        const link = $('[data-pat-link]', el);
        if (link) { link.href = t.dataset.link; link.dataset.ev = t.dataset.ev; }
      }
    };
    const marcar = () => {
      el.classList.toggle('pausado', pausado);
      btn.setAttribute('aria-label', pausado ? 'Continuar as mensagens' : 'Pausar as mensagens');
    };
    barras.forEach((b, k) => {
      b.addEventListener('click', () => ir(k));
      b.firstElementChild.addEventListener('animationend', () => { if (k === atual) ir(atual + 1); });
    });
    btn.addEventListener('click', () => { pausado = !pausado; marcar(); });
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => el.classList.toggle('fora', !e.isIntersecting)).observe(el);
    document.addEventListener('visibilitychange', () => el.classList.toggle('oculta', document.hidden));
    marcar();
  });
}

// ---------- Episódios: filtro por quadro e por assunto ----------
function filtrosEpisodios() {
  const caixa = $('[data-episodios]');
  if (!caixa) return;
  const cardsEp = $$('.grade--eps .card', caixa);
  const botoes = $$('[data-filtro]', caixa);
  const total = $('[data-filtro-total]', caixa);
  const vazio = $('[data-filtro-vazio]', caixa);
  const url = new URL(location.href);
  const escolha = { quadro: url.searchParams.get('quadro') || '', assunto: url.searchParams.get('assunto') || '' };
  for (const k of Object.keys(escolha)) if (escolha[k] && !botoes.some((b) => b.dataset.filtro === k && b.dataset.valor === escolha[k])) escolha[k] = '';
  const passa = (c, ignorar) => Object.entries(escolha).every(([k, v]) => k === ignorar || !v || c.dataset[k] === v);
  const aplicar = () => {
    let n = 0;
    cardsEp.forEach((c) => { const ok = passa(c); c.hidden = !ok; if (ok) n++; });
    botoes.forEach((b) => {
      const k = b.dataset.filtro;
      b.setAttribute('aria-pressed', String(escolha[k] === b.dataset.valor));
      // o número de cada opção já leva em conta o outro filtro
      const qtd = cardsEp.filter((c) => passa(c, k) && (!b.dataset.valor || c.dataset[k] === b.dataset.valor)).length;
      $('.chip-n', b).textContent = qtd;
      b.disabled = !qtd && escolha[k] !== b.dataset.valor;
    });
    total.textContent = `${n} episódio${n === 1 ? '' : 's'}`;
    vazio.hidden = n > 0;
    const u = new URL(location.href);
    for (const [k, v] of Object.entries(escolha)) v ? u.searchParams.set(k, v) : u.searchParams.delete(k);
    history.replaceState(history.state, '', u);
  };
  caixa.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filtro]');
    if (b) { escolha[b.dataset.filtro] = b.dataset.valor; aplicar(); return; }
    if (e.target.closest('[data-filtro-limpar]')) { escolha.quadro = ''; escolha.assunto = ''; aplicar(); }
  });
  aplicar();
  // no celular as opções rolam de lado: mostra a escolhida quando a página abre com filtro no link
  $$('[aria-pressed="true"]', caixa).forEach((b) => { if (b.dataset.valor) b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.offsetLeft - 16; });
}

// ---------- Conta do leitor ----------
// a biblioteca de login só carrega quando precisa: clique em Entrar/Salvar, página Minha conta ou leitor já logado
const CHAVE_SESSAO = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
let modConta = null;
const carregarConta = () => (modConta ||= import('./conta.js').then(async (m) => { await m.iniciar(); return m; }));
function contaLeitor() {
  let temSessao = false;
  try { temSessao = !!localStorage.getItem(CHAVE_SESSAO); } catch {}
  const voltouDoEmail = /type=recovery|access_token|error_description|code=/.test(location.hash + location.search);
  if (temSessao || voltouDoEmail || document.body.dataset.pagina === 'conta') carregarConta();
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-conta], [data-salvar]');
    if (!b) return;
    e.preventDefault();
    b.setAttribute('aria-busy', 'true');
    try {
      const m = await carregarConta();
      if (b.hasAttribute('data-salvar')) await m.alternarSalvo(b);
      else if (m.logado()) location.href = `${BASE}conta/`;
      else m.abrirConta('entrar');
    } catch { toast('Não deu para abrir sua conta agora. Tente de novo.'); }
    finally { b.removeAttribute('aria-busy'); }
  });
}

// ---------- Player do Spotify: carrega só no clique e já começa a tocar ----------
let apiSpotify = null;
const carregarSpotify = () => (apiSpotify ||= new Promise((ok, erro) => {
  window.onSpotifyIframeApiReady = ok;
  const s = document.createElement('script');
  s.src = 'https://open.spotify.com/embed/iframe-api/v1';
  s.async = true;
  s.onerror = erro;
  document.head.append(s);
  setTimeout(erro, 6000);
}));
function tocadorSpotify() {
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-spotify]');
    if (!b || b.disabled) return;
    const [tipo, id] = b.dataset.spotify.split(':');
    const caixa = b.closest('[data-tocador]');
    const altura = 152;
    b.disabled = true;
    b.setAttribute('aria-busy', 'true');
    const quadro = document.createElement('div');
    quadro.className = 'tocador-quadro';
    quadro.style.height = `${altura}px`;
    const alvo = document.createElement('div');
    quadro.append(alvo);
    const trocar = () => { // na faixa da página inicial, o player entra no lugar do botão
      if (caixa.dataset.tocador === 'cartao') b.replaceWith(quadro);
      else { b.remove(); caixa.prepend(quadro); }
      caixa.setAttribute('data-aberto', '');
    };
    try {
      const api = await carregarSpotify();
      trocar();
      api.createController(alvo, { uri: `spotify:${tipo}:${id}`, width: '100%', height: altura }, (c) => c.addListener('ready', () => c.play()));
    } catch {
      // sem a API (bloqueador, rede ruim): player simples, o leitor aperta o play nele
      trocar();
      quadro.innerHTML = `<iframe src="https://open.spotify.com/embed/${tipo}/${id}" title="Player do Spotify" width="100%" height="${altura}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
    }
  });
}

// ---------- Início ----------
async function iniciar() {
  tema();
  topo();
  painelCategorias();
  dialogos();
  transicoes();
  await montarNoNavegador();
  aplicarTema(lerTema()); // botões das páginas montadas aqui
  ouvirNoticia();
  filtroFichas();
  registrarVisita();
  trilho();
  patrocinio();
  contaLeitor();
  filtrosEpisodios();
  tocadorSpotify();
  compartilhar();
  carregarMais();
  novidades();
  iniciarAssistente();
  revelar($$('.grade .card'));
}
iniciar();
