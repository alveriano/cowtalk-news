// CowTalk News — painel do administrador (Supabase Auth + banco + Storage)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, BASE, SITE_URL } from './config.js';
import { esc, md, card, slugify, imgSrc, ICO, fmtData, fmtHora } from './render.js';
import { DEFAULT_CONFIG } from './api.js';
import { telaEstatisticas as montarEstatisticas } from './admin-estatisticas.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
const app = document.getElementById('app');
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LOGO = `${BASE}img/logo-cowtalk.png`;
const ADMIN_URL = `${location.origin}${location.pathname}`;

const st = { user: null, config: { ...DEFAULT_CONFIG }, cats: [], posts: [], sujo: false, filtro: 'todas', termo: '' };
const ctx = () => ({ base: BASE, siteUrl: SITE_URL, config: st.config, cats: st.cats });

// ---------- utilidades ----------
function toast(msg, ms = 3200) {
  const box = $('.toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  box.append(t);
  setTimeout(() => { t.dataset.saindo = ''; setTimeout(() => t.remove(), 450); }, ms);
}

function confirmar(titulo, texto, rotuloSim = 'Confirmar') {
  const d = $('[data-confirma]');
  $('[data-confirma-titulo]', d).textContent = titulo;
  $('[data-confirma-texto]', d).textContent = texto;
  $('[data-confirma-sim]', d).textContent = rotuloSim;
  d.showModal();
  return new Promise((ok) => {
    const fim = (v) => { d.close(); ok(v); limpar(); };
    const sim = () => fim(true), nao = () => fim(false), fundo = (e) => { if (e.target === d) fim(false); };
    const cancel = (e) => { e.preventDefault(); fim(false); };
    const limpar = () => { $('[data-confirma-sim]', d).removeEventListener('click', sim); $('[data-confirma-nao]', d).removeEventListener('click', nao); d.removeEventListener('click', fundo); d.removeEventListener('cancel', cancel); };
    $('[data-confirma-sim]', d).addEventListener('click', sim);
    $('[data-confirma-nao]', d).addEventListener('click', nao);
    d.addEventListener('click', fundo);
    d.addEventListener('cancel', cancel);
  });
}

// troca de rótulo com desfoque (máscara do crossfade)
function rotulo(btn, texto) {
  const span = $('.btn-rotulo', btn) || btn;
  span.classList.add('trocando');
  setTimeout(() => { span.textContent = texto; span.classList.remove('trocando'); }, 110);
}

// segurar para excluir: 1,6 s linear ao segurar, 200 ms ao soltar
function segurar(btn, acao) {
  let t = null;
  const parar = () => { clearTimeout(t); t = null; btn.removeAttribute('data-segurando'); };
  const iniciar = (e) => {
    if (e.type === 'keydown' && (e.repeat || (e.key !== 'Enter' && e.key !== ' '))) return;
    if (e.type === 'keydown') e.preventDefault();
    if (t) return;
    btn.setAttribute('data-segurando', '');
    t = setTimeout(() => { parar(); acao(); }, 1600);
  };
  btn.addEventListener('pointerdown', iniciar);
  btn.addEventListener('keydown', iniciar);
  ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach((ev) => btn.addEventListener(ev, parar));
  btn.addEventListener('click', (e) => { e.preventDefault(); if (!t) toast('Segure o botão para confirmar.'); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
const btnSegurar = (txt, extra = '') => `<button class="btn btn--sutil segurar" type="button" ${extra}><span class="segurar-fill"></span>${txt}</button>`;

function statusDe(p) {
  if (p.status !== 'publicado') return ['rascunho', 'Rascunho'];
  if (new Date(p.publicado_em) > new Date()) return ['agendado', 'Agendada'];
  return ['publicado', 'Publicada'];
}

const paraLocal = (iso) => { const d = new Date(iso || Date.now()); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const deLocal = (v) => (v ? new Date(v).toISOString() : new Date().toISOString());

function erroAmigavel(e) {
  const m = String(e?.message || e || '');
  if (e?.code === '23505' || /duplicate key/.test(m)) return 'Já existe uma notícia com esse endereço. Mude o endereço (slug).';
  if (/row-level security|permission denied|42501/.test(m)) return 'Sua conta não tem permissão para isso.';
  if (/PGRST20[25]|schema cache/.test(m) || ['PGRST202', 'PGRST205'].includes(e?.code)) return 'O banco do CowTalk News ainda não foi configurado no Supabase. Assim que as tabelas forem criadas, o painel abre normalmente.';
  if (/Failed to fetch|NetworkError/.test(m)) return 'Sem conexão. Confira a internet e tente de novo.';
  if (/Invalid login credentials/.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  return m || 'Algo deu errado.';
}

// ---------- imagens: reduz no navegador e envia para o Storage ----------
async function prepararImagem(file, maxW = 1600) {
  if (!/^image\//.test(file.type)) throw new Error('Esse arquivo não é uma imagem.');
  if (file.type === 'image/gif') return { blob: file, ext: 'gif' };
  const bmp = await createImageBitmap(file);
  const fator = Math.min(1, maxW / bmp.width);
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * fator);
  cv.height = Math.round(bmp.height * fator);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  let blob = await new Promise((r) => cv.toBlob(r, 'image/webp', 0.82));
  if (blob && blob.type === 'image/webp') return { blob, ext: 'webp' };
  blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.86));
  return { blob, ext: 'jpg' };
}
async function enviarImagem(file, pasta, nome, maxW) {
  const { blob, ext } = await prepararImagem(file, maxW);
  if (blob.size > 8 * 1024 * 1024) throw new Error('A imagem passou de 8 MB mesmo depois de reduzida.');
  const agora = new Date();
  const caminho = `${pasta}/${agora.getFullYear()}/${String(agora.getMonth() + 1).padStart(2, '0')}/${(slugify(nome) || 'imagem').slice(0, 50)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from('news').upload(caminho, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return sb.storage.from('news').getPublicUrl(caminho).data.publicUrl;
}

// ---------- dados ----------
async function carregarTudo() {
  const [cfg, cats, posts] = await Promise.all([
    sb.from('news_config').select('dados').eq('id', 1).maybeSingle(),
    sb.from('news_categorias').select('*').order('ordem').order('nome'),
    sb.from('news_posts').select('id,slug,titulo,resumo,status,publicado_em,categoria,tipo,imagem_url,imagem_alt,destaque,atualizado_em').order('publicado_em', { ascending: false }).limit(1000),
  ]);
  for (const r of [cfg, cats, posts]) if (r.error) throw r.error;
  st.config = { ...DEFAULT_CONFIG, ...(cfg.data?.dados || {}) };
  st.cats = cats.data;
  st.posts = posts.data;
}

// ---------- telas de acesso ----------
function telaLogin(modo = 'entrar', msg = '') {
  const t = {
    entrar: ['Entrar no painel', 'Use o e-mail e a senha da sua conta.', 'Entrar'],
    criar: ['Criar conta', 'Depois de criar, peça a um administrador para liberar o seu e-mail.', 'Criar conta'],
    esqueci: ['Recuperar senha', 'Enviamos um link para você criar uma senha nova.', 'Enviar link'],
  }[modo];
  app.innerHTML = `<main class="login"><form class="login-caixa form" novalidate>
    <img src="${LOGO}" alt="CowTalk" width="140" height="64">
    <div><h1>${t[0]}</h1><p>${t[1]}</p></div>
    ${msg ? `<p class="aviso">${esc(msg)}</p>` : ''}
    <div class="campo"><label for="email">E-mail</label><input class="entrada" id="email" type="email" autocomplete="email" autocapitalize="none" autocorrect="off" required></div>
    ${modo !== 'esqueci' ? `<div class="campo"><label for="senha">Senha</label><input class="entrada" id="senha" type="password" autocomplete="${modo === 'criar' ? 'new-password' : 'current-password'}" minlength="8" required></div>` : ''}
    <button class="btn btn--ouro" type="submit"><span class="btn-rotulo">${t[2]}</span></button>
    <div class="login-alt">
      ${modo !== 'entrar' ? '<button type="button" data-modo="entrar">Já tenho conta</button>' : '<button type="button" data-modo="esqueci">Esqueci a senha</button>'}
      ${modo !== 'criar' ? '<button type="button" data-modo="criar">Criar conta</button>' : ''}
    </div>
  </form></main>`;
  $$('[data-modo]').forEach((b) => b.addEventListener('click', () => telaLogin(b.dataset.modo)));
  const form = $('form');
  $('#email').focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type="submit"]', form);
    const email = $('#email').value.trim().toLowerCase();
    const senha = $('#senha')?.value || '';
    if (!email) return toast('Digite o e-mail.');
    if (modo !== 'esqueci' && senha.length < 8) return toast('A senha precisa ter pelo menos 8 caracteres.');
    btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      } else if (modo === 'criar') {
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: ADMIN_URL } });
        if (error) throw error;
        if (!data.session) telaLogin('entrar', 'Conta criada. Abra o e-mail que enviamos para confirmar e depois entre aqui.');
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: ADMIN_URL });
        if (error) throw error;
        telaLogin('entrar', 'Se o e-mail tiver conta, o link para criar uma senha nova já chegou.');
      }
    } catch (err) {
      toast(erroAmigavel(err), 4500);
    } finally {
      btn.disabled = false;
    }
  });
}

function telaNovaSenha() {
  app.innerHTML = `<main class="login"><form class="login-caixa form">
    <img src="${LOGO}" alt="CowTalk" width="140" height="64">
    <div><h1>Nova senha</h1><p>Escolha uma senha com pelo menos 8 caracteres.</p></div>
    <div class="campo"><label for="senha">Senha nova</label><input class="entrada" id="senha" type="password" autocomplete="new-password" minlength="8" required></div>
    <button class="btn btn--ouro" type="submit">Salvar senha</button>
  </form></main>`;
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: $('#senha').value });
    if (error) return toast(erroAmigavel(error), 4500);
    toast('Senha atualizada.');
    iniciar();
  });
}

function telaSemAcesso() {
  app.innerHTML = `<main class="login"><div class="login-caixa">
    <img src="${LOGO}" alt="CowTalk" width="140" height="64">
    <h1>Sem acesso ao painel</h1>
    <p>A conta <strong>${esc(st.user.email)}</strong> ainda não é administradora do CowTalk News. Peça a um administrador para adicionar esse e-mail em “Administradores”.</p>
    <button class="btn btn--sutil" type="button" data-sair>Sair</button>
  </div></main>`;
  $('[data-sair]').addEventListener('click', () => sb.auth.signOut());
}

// ---------- estrutura do painel ----------
const MENU = [
  ['estatisticas', 'Estatísticas', '<path d="M4 19h16"/><path d="M5 15l4-4 4 3 6-7"/>'],
  ['noticias', 'Notícias', '<path d="M5 5h11v14H6a1 1 0 0 1-1-1z"/><path d="M16 9h3v9a1 1 0 0 1-1 1h-2M8 9h5M8 12h5M8 15h3"/>'],
  ['nova', 'Nova notícia', '<path d="M12 5v14M5 12h14"/>'],
  ['categorias', 'Categorias', '<path d="M4 6h7v5H4zM13 6h7v5h-7zM4 13h7v5H4zM13 13h7v5h-7z"/>'],
  ['indicadores', 'Indicadores', '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>'],
  ['site', 'Configurações do site', '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'],
  ['leitores', 'Leitores', '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6"/>'],
  ['admins', 'Administradores', '<circle cx="9" cy="9" r="3.5"/><path d="M3 19c.6-3 3-4.5 6-4.5s5.4 1.5 6 4.5M16 6.5a3 3 0 0 1 0 5.5M18 14.8c1.6.6 2.6 1.9 3 4.2"/>'],
];

function estrutura() {
  app.innerHTML = `<div class="adm-app">
    <aside class="adm-lado">
      <div class="adm-lado-topo">
        <a href="#/estatisticas"><img src="${LOGO}" alt="CowTalk News — painel" width="87" height="40"></a>
        <span class="marca-news">Painel</span>
        <div class="adm-usuario"><span>${esc(st.user.email)}</span><button class="btn-icone adm-sair-mobile" type="button" data-sair aria-label="Sair">${'<svg class="ico" viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg>'}</button></div>
      </div>
      <nav class="adm-nav" aria-label="Painel">
        ${MENU.map(([r, n, d]) => `<a href="#/${r}" data-rota="${r}"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${n}</a>`).join('')}
        <a href="${BASE}" target="_blank" rel="noopener">${ICO.seta}Ver o site</a>
      </nav>
    </aside>
    <main class="adm-main" id="tela" tabindex="-1"></main>
  </div>`;
  $$('[data-sair]').forEach((b) => b.addEventListener('click', async () => {
    if (st.sujo && !(await confirmar('Sair sem salvar?', 'As alterações desta notícia ainda não foram salvas.', 'Sair'))) return;
    st.sujo = false;
    await sb.auth.signOut();
  }));
}

// ---------- rotas ----------
let hashAnterior = location.hash;
let ignorarHash = false;
addEventListener('hashchange', async () => {
  if (ignorarHash) { ignorarHash = false; return; }
  if (st.sujo && !(await confirmar('Descartar alterações?', 'Você mudou esta notícia e ainda não salvou.', 'Descartar'))) {
    ignorarHash = true;
    location.hash = hashAnterior;
    return;
  }
  st.sujo = false;
  rota();
});
addEventListener('beforeunload', (e) => { if (st.sujo) { e.preventDefault(); e.returnValue = ''; } });

function rota() {
  if (!$('#tela')) return;
  hashAnterior = location.hash;
  const [, nome = 'estatisticas', arg] = (location.hash || '#/estatisticas').split('/');
  $$('[data-rota]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.rota === nome || (nome === 'editar' && a.dataset.rota === 'noticias')));
  $$('[data-rota]').forEach((a) => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page'); });
  const tela = $('#tela');
  const fn = { estatisticas: telaEstatisticas, noticias: telaNoticias, nova: () => telaEditor(null), editar: () => telaEditor(Number(arg)), categorias: telaCategorias, indicadores: telaIndicadores, site: telaSite, leitores: telaLeitores, admins: telaAdmins }[nome] || telaEstatisticas;
  fn(tela);
  tela.focus({ preventScroll: true });
  scrollTo(0, 0);
}

// ---------- estatísticas ----------
function telaEstatisticas(tela) { montarEstatisticas(tela, { sb, toast, base: BASE, erroAmigavel }); }

// ---------- notícias ----------
function telaNoticias(tela) {
  const filtros = [['todas', 'Todas'], ['publicado', 'Publicadas'], ['agendado', 'Agendadas'], ['rascunho', 'Rascunhos'], ['episodio', 'Episódios']];
  tela.innerHTML = `<div class="adm-cabeca">
      <div><h1>Notícias</h1><p>${st.posts.length} no total · o site se atualiza sozinho a cada 10 minutos.</p></div>
      <a class="btn btn--ouro" href="#/nova">${ICO.seta}Nova notícia</a>
    </div>
    <div class="filtros">
      ${filtros.map(([k, n]) => `<button class="chip" type="button" data-f="${k}" aria-pressed="${st.filtro === k}">${n}</button>`).join('')}
      <input class="campo-busca" type="search" placeholder="Buscar pelo título" value="${esc(st.termo)}" aria-label="Buscar pelo título">
    </div>
    <div class="lista-posts" data-lista></div>`;
  const desenhar = () => {
    const termo = st.termo.toLowerCase();
    const lista = st.posts.filter((p) => {
      const [s] = statusDe(p);
      if (st.filtro === 'episodio' && p.tipo !== 'episodio') return false;
      if (!['todas', 'episodio'].includes(st.filtro) && s !== st.filtro) return false;
      return !termo || p.titulo.toLowerCase().includes(termo);
    });
    const caixa = $('[data-lista]', tela);
    if (!lista.length) { caixa.innerHTML = `<p class="adm-vazio">${st.posts.length ? 'Nada com esse filtro.' : 'Nenhuma notícia ainda. Que tal escrever a primeira?'}</p>`; return; }
    caixa.innerHTML = lista.map((p) => {
      const [s, n] = statusDe(p);
      const cat = p.tipo === 'episodio' ? 'Episódio' : st.cats.find((c) => c.slug === p.categoria)?.nome || 'Sem categoria';
      return `<div class="linha-post" data-id="${p.id}">
        <div class="media">${p.imagem_url ? `<img src="${esc(imgSrc(p.imagem_url, BASE))}" alt="" loading="lazy">` : ''}</div>
        <div><h3><a href="#/editar/${p.id}">${esc(p.titulo)}</a></h3>
          <div class="linha-info"><span class="status status--${s}">${n}</span><span>${esc(cat)}</span><span>${fmtData(p.publicado_em)}, ${fmtHora(p.publicado_em)}</span>${p.destaque ? '<span class="pill">Destaque</span>' : ''}</div></div>
        <div class="linha-acoes">
          ${s === 'publicado' ? `<a class="btn-icone" href="${BASE}noticia/${p.slug}/" target="_blank" rel="noopener" aria-label="Ver no site">${ICO.seta}</a>` : ''}
          <a class="btn btn--sutil" href="#/editar/${p.id}">Editar</a>
          ${btnSegurar('Excluir', `data-excluir="${p.id}" aria-label="Segure para excluir"`)}
        </div>
      </div>`;
    }).join('');
    $$('[data-excluir]', caixa).forEach((b) => segurar(b, () => excluirPost(Number(b.dataset.excluir), desenhar)));
  };
  $$('[data-f]', tela).forEach((b) => b.addEventListener('click', () => {
    st.filtro = b.dataset.f;
    $$('[data-f]', tela).forEach((x) => x.setAttribute('aria-pressed', x === b));
    desenhar();
  }));
  $('.campo-busca', tela).addEventListener('input', (e) => { st.termo = e.target.value; desenhar(); });
  desenhar();
}

async function excluirPost(id, depois) {
  const { error } = await sb.from('news_posts').delete().eq('id', id);
  if (error) return toast(erroAmigavel(error), 4500);
  st.posts = st.posts.filter((p) => p.id !== id);
  localStorage.removeItem(`cn-rascunho-${id}`);
  toast('Notícia excluída.');
  depois?.();
}

// ---------- editor ----------
async function telaEditor(tela_, id) {
  const tela = $('#tela');
  if (typeof tela_ === 'number' || tela_ === null) id = tela_;
  let post = null;
  if (id) {
    tela.innerHTML = '<p class="adm-vazio">Carregando…</p>';
    const { data, error } = await sb.from('news_posts').select('*').eq('id', id).maybeSingle();
    if (error || !data) { tela.innerHTML = '<p class="adm-vazio">Essa notícia não existe mais. <a class="link-mais" href="#/noticias">Voltar</a></p>'; return; }
    post = data;
  }
  const p = post || { titulo: '', slug: '', resumo: '', conteudo: '', categoria: st.cats[0]?.slug || null, tipo: 'noticia', imagem_url: '', imagem_alt: '', imagem_credito: '', autor: 'Redação CowTalk News', fonte_nome: '', fonte_url: '', episodio_url: '', quadro: '', destaque: false, status: 'rascunho', publicado_em: new Date().toISOString() };
  let slugManual = !!post;
  const chave = `cn-rascunho-${id || 'nova'}`;

  tela.innerHTML = `<div class="adm-cabeca">
      <div><h1>${post ? 'Editar notícia' : 'Nova notícia'}</h1><p>${post ? `Última alteração: ${fmtData(post.atualizado_em)}, ${fmtHora(post.atualizado_em)}` : 'Imagem, título e descrição já bastam para publicar.'}</p></div>
      ${post && post.status === 'publicado' ? `<a class="btn btn--sutil" href="${BASE}noticia/${post.slug}/" target="_blank" rel="noopener">${ICO.seta}Ver no site</a>` : ''}
    </div>
    <div data-recuperar></div>
    <div class="editor">
      <form class="form" data-form novalidate>
        <div class="campo">
          <span class="campo-rotulo">Imagem de capa <small>JPG, PNG ou WebP. O painel reduz o tamanho sozinho.</small></span>
          <div class="foto" data-foto>
            <input type="file" accept="image/*" aria-label="Escolher imagem de capa">
            <div class="foto-vazia">${'<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 15-5-5-9 9"/></svg>'}<strong>Arraste uma imagem ou toque para escolher</strong><span>Você também pode colar (Ctrl/⌘ + V)</span></div>
          </div>
        </div>
        <div class="duas">
          <div class="campo"><label for="f-alt">Descrição da imagem <small>para acessibilidade</small></label><input class="entrada" id="f-alt" name="imagem_alt" maxlength="200"></div>
          <div class="campo"><label for="f-credito">Crédito da imagem</label><input class="entrada" id="f-credito" name="imagem_credito" maxlength="200" placeholder="Foto: CowTalk Podcast"></div>
        </div>
        <div class="campo"><label for="f-titulo">Título <small class="contador" data-cont="titulo"></small></label><input class="entrada entrada--titulo" id="f-titulo" name="titulo" maxlength="200" required></div>
        <div class="campo"><label for="f-resumo">Descrição <small class="contador" data-cont="resumo"></small></label><textarea id="f-resumo" name="resumo" maxlength="600" rows="3" placeholder="Uma ou duas frases que resumem a notícia. Aparece no card, no Google e no WhatsApp."></textarea></div>
        <div class="campo">
          <span class="campo-rotulo">Texto completo <small>opcional</small></span>
          <div class="barra-md" role="toolbar" aria-label="Formatação">
            <button type="button" data-md="b" aria-label="Negrito"><strong>N</strong></button>
            <button type="button" data-md="i" aria-label="Itálico"><em>I</em></button>
            <button type="button" data-md="h2">Subtítulo</button>
            <button type="button" data-md="ul">Lista</button>
            <button type="button" data-md="q">Citação</button>
            <button type="button" data-md="a">Link</button>
            <span class="sep"></span>
            <button type="button" data-aba="escrever" aria-pressed="true">Escrever</button>
            <button type="button" data-aba="ver" aria-pressed="false">Pré-visualizar</button>
          </div>
          <textarea class="texto-longo" id="f-conteudo" name="conteudo" maxlength="60000" placeholder="Escreva a notícia. Deixe uma linha em branco entre os parágrafos."></textarea>
          <div class="previa-texto prosa" data-previa hidden></div>
        </div>
        <div class="duas">
          <div class="campo"><label for="f-tipo">Tipo</label><select id="f-tipo" name="tipo"><option value="noticia">Notícia</option><option value="episodio">Episódio do CowTalk</option></select></div>
          <div class="campo"><label for="f-cat">Categoria</label><select id="f-cat" name="categoria"><option value="">Sem categoria</option>${st.cats.map((c) => `<option value="${esc(c.slug)}">${esc(c.nome)}</option>`).join('')}</select></div>
        </div>
        <div class="campo" data-so-ep><label for="f-ep">Link do episódio <small>YouTube ou Spotify</small></label><input class="entrada" id="f-ep" name="episodio_url" type="url" inputmode="url" placeholder="https://"></div>
        <div class="campo" data-so-ep><label for="f-quadro">Quadro do CowTalk <small>usado no filtro da página de episódios</small></label><select id="f-quadro" name="quadro"><option value="">Sem quadro</option>${(st.config.quadros || DEFAULT_CONFIG.quadros).map((q) => `<option value="${esc(q.slug)}">${esc(q.nome)}</option>`).join('')}</select></div>
        <div class="duas">
          <div class="campo"><label for="f-fonte">Fonte <small>opcional</small></label><input class="entrada" id="f-fonte" name="fonte_nome" maxlength="120" placeholder="Ex.: Cepea/Esalq-USP"></div>
          <div class="campo"><label for="f-fonte-url">Link da fonte</label><input class="entrada" id="f-fonte-url" name="fonte_url" type="url" inputmode="url" placeholder="https://"></div>
        </div>
        <div class="duas">
          <div class="campo"><label for="f-autor">Autor</label><input class="entrada" id="f-autor" name="autor" maxlength="80"></div>
          <div class="campo"><label for="f-data">Data de publicação <small>no futuro = agendada</small></label><input class="entrada" id="f-data" name="publicado_em" type="datetime-local"></div>
        </div>
        <div class="campo"><label for="f-slug">Endereço da notícia <small>${esc(SITE_URL)}noticia/…</small></label><input class="entrada" id="f-slug" name="slug" maxlength="120" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
        <label class="interruptor"><input type="checkbox" name="destaque"> Destaque na página inicial</label>
        <div class="barra-salvar">
          <span class="dica" data-dica>${post ? statusDe(post)[1] : 'Ainda não salva'}</span>
          <button class="btn btn--sutil" type="button" data-salvar="rascunho"><span class="btn-rotulo">Salvar rascunho</span></button>
          <button class="btn btn--ouro" type="button" data-salvar="publicado"><span class="btn-rotulo">${post?.status === 'publicado' ? 'Atualizar publicação' : 'Publicar'}</span></button>
        </div>
      </form>
      <aside class="editor-lado" aria-label="Prévia">
        <p class="rotulo">Prévia do card</p>
        <div class="previa-card" data-previa-card></div>
      </aside>
    </div>`;

  const form = $('[data-form]', tela);
  const f = (n) => form.elements[n];
  const foto = $('[data-foto]', tela);
  let imagem = p.imagem_url;

  function preencher(d) {
    for (const k of ['titulo', 'slug', 'resumo', 'conteudo', 'tipo', 'imagem_alt', 'imagem_credito', 'autor', 'fonte_nome', 'fonte_url', 'episodio_url', 'quadro']) f(k).value = d[k] ?? '';
    f('categoria').value = d.categoria || '';
    f('destaque').checked = !!d.destaque;
    f('publicado_em').value = paraLocal(d.publicado_em);
    imagem = d.imagem_url || '';
    desenharFoto();
  }
  function coletar() {
    return {
      titulo: f('titulo').value.trim(), slug: slugify(f('slug').value) || slugify(f('titulo').value), resumo: f('resumo').value.trim(),
      conteudo: f('conteudo').value.replace(/\s+$/, ''), tipo: f('tipo').value, categoria: f('categoria').value || null,
      imagem_url: imagem, imagem_alt: f('imagem_alt').value.trim(), imagem_credito: f('imagem_credito').value.trim(),
      autor: f('autor').value.trim() || 'Redação CowTalk News', fonte_nome: f('fonte_nome').value.trim(), fonte_url: f('fonte_url').value.trim(),
      episodio_url: f('episodio_url').value.trim(), quadro: f('tipo').value === 'episodio' ? f('quadro').value : '', destaque: f('destaque').checked, publicado_em: deLocal(f('publicado_em').value),
    };
  }
  function desenharFoto() {
    $('img', foto)?.remove();
    $('.foto-acoes', foto)?.remove();
    if (!imagem) return;
    foto.insertAdjacentHTML('beforeend', `<img src="${esc(imgSrc(imagem, BASE))}" alt=""><div class="foto-acoes"><button class="btn btn--sutil" type="button" data-trocar>Trocar</button><button class="btn btn--sutil" type="button" data-tirar>Remover</button></div>`);
    $('[data-trocar]', foto).addEventListener('click', () => $('input[type="file"]', foto).click());
    $('[data-tirar]', foto).addEventListener('click', () => { imagem = ''; desenharFoto(); mudou(); });
  }
  function previa() {
    const d = coletar();
    $('[data-previa-card]', tela).innerHTML = card(ctx(), { id: 0, ...d, titulo: d.titulo || 'Título da notícia', resumo: d.resumo || 'A descrição aparece aqui.' });
    tela.querySelectorAll('[data-so-ep]').forEach((el) => { el.hidden = d.tipo !== 'episodio'; });
    const cont = (n, max) => { const el = $(`[data-cont="${n}"]`, tela); const len = f(n).value.length; el.textContent = `${len}/${max}`; el.toggleAttribute('data-alerta', len > max * 0.9); };
    cont('titulo', 200); cont('resumo', 600);
  }
  let tAuto;
  function mudou() {
    st.sujo = true;
    $('[data-dica]', tela).textContent = 'Alterações não salvas';
    previa();
    clearTimeout(tAuto);
    tAuto = setTimeout(() => localStorage.setItem(chave, JSON.stringify({ ts: Date.now(), dados: coletar() })), 600);
  }

  preencher(p);
  previa();

  // recuperar texto não salvo
  try {
    const salvo = JSON.parse(localStorage.getItem(chave) || 'null');
    if (salvo && (!post || salvo.ts > new Date(post.atualizado_em).getTime())) {
      $('[data-recuperar]', tela).innerHTML = `<p class="aviso">Há uma versão não salva desta notícia (${fmtHora(new Date(salvo.ts).toISOString())}). <button class="link-mais" type="button" data-sim>Recuperar</button> <button class="link-mais" type="button" data-nao>Descartar</button></p>`;
      $('[data-sim]', tela).addEventListener('click', () => { preencher({ ...p, ...salvo.dados }); slugManual = true; mudou(); $('[data-recuperar]', tela).innerHTML = ''; });
      $('[data-nao]', tela).addEventListener('click', () => { localStorage.removeItem(chave); $('[data-recuperar]', tela).innerHTML = ''; });
    }
  } catch { localStorage.removeItem(chave); }

  form.addEventListener('input', (e) => {
    if (e.target.name === 'titulo' && !slugManual) f('slug').value = slugify(e.target.value);
    if (e.target.name === 'slug') slugManual = true;
    mudou();
  });
  form.addEventListener('change', mudou);

  // imagem: escolher, arrastar ou colar
  async function receber(file) {
    if (!file) return;
    foto.setAttribute('data-enviando', '');
    try {
      imagem = await enviarImagem(file, 'posts', f('slug').value || f('titulo').value, 1600);
      if (!f('imagem_alt').value) f('imagem_alt').value = f('titulo').value;
      desenharFoto();
      mudou();
    } catch (err) {
      toast(erroAmigavel(err), 4500);
    } finally {
      foto.removeAttribute('data-enviando');
    }
  }
  $('input[type="file"]', foto).addEventListener('change', (e) => { receber(e.target.files[0]); e.target.value = ''; });
  foto.addEventListener('dragover', (e) => { e.preventDefault(); foto.setAttribute('data-arrastando', ''); });
  foto.addEventListener('dragleave', () => foto.removeAttribute('data-arrastando'));
  foto.addEventListener('drop', (e) => { e.preventDefault(); foto.removeAttribute('data-arrastando'); receber(e.dataTransfer.files[0]); });
  tela.addEventListener('paste', (e) => {
    const file = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
    if (file) { e.preventDefault(); receber(file); }
  });

  // barra de formatação
  const ta = f('conteudo');
  const envolver = (antes, depois, exemplo) => {
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    const sel = v.slice(a, b) || exemplo;
    ta.setRangeText(antes + sel + depois, a, b, 'end');
    ta.setSelectionRange(a + antes.length, a + antes.length + sel.length);
    ta.focus(); mudou();
  };
  const prefixo = (pre) => {
    const { selectionStart: a, selectionEnd: b, value: v } = ta;
    const ini = v.lastIndexOf('\n', a - 1) + 1;
    const bloco = v.slice(ini, b).split('\n').map((l) => (l.startsWith(pre) ? l : pre + l)).join('\n');
    ta.setRangeText(bloco, ini, b, 'end'); ta.focus(); mudou();
  };
  $$('[data-md]', tela).forEach((b) => b.addEventListener('click', () => {
    ({ b: () => envolver('**', '**', 'texto em negrito'), i: () => envolver('*', '*', 'texto em itálico'), h2: () => prefixo('## '),
      ul: () => prefixo('- '), q: () => prefixo('> '), a: () => envolver('[', '](https://)', 'texto do link') })[b.dataset.md]();
  }));
  $$('[data-aba]', tela).forEach((b) => b.addEventListener('click', () => {
    const ver = b.dataset.aba === 'ver';
    $$('[data-aba]', tela).forEach((x) => x.setAttribute('aria-pressed', x === b));
    $$('[data-md]', tela).forEach((x) => { x.disabled = ver; });
    ta.hidden = ver;
    const pv = $('[data-previa]', tela);
    pv.hidden = !ver;
    if (ver) pv.innerHTML = md(ta.value) || '<p style="color:var(--texto-3)">Nada escrito ainda.</p>';
  }));

  // salvar
  $$('[data-salvar]', tela).forEach((btn) => btn.addEventListener('click', async () => {
    const d = { ...coletar(), status: btn.dataset.salvar };
    if (!d.titulo) { toast('Escreva o título.'); f('titulo').focus(); return; }
    if (!d.slug) { toast('O endereço ficou vazio. Use letras no título.'); return; }
    if (d.status === 'publicado' && !d.resumo) { toast('Escreva a descrição antes de publicar.'); f('resumo').focus(); return; }
    for (const k of ['fonte_url', 'episodio_url']) if (d[k] && !/^https?:\/\//i.test(d[k])) { toast('Os links precisam começar com https://'); f(k).focus(); return; }
    $$('[data-salvar]', tela).forEach((b) => { b.disabled = true; });
    const original = $('.btn-rotulo', btn).textContent;
    rotulo(btn, 'Salvando…');
    const q = post ? sb.from('news_posts').update(d).eq('id', post.id) : sb.from('news_posts').insert(d);
    const { data, error } = await q.select().single();
    $$('[data-salvar]', tela).forEach((b) => { b.disabled = false; });
    if (error) { rotulo(btn, original); toast(erroAmigavel(error), 5000); return; }
    st.sujo = false;
    localStorage.removeItem(chave);
    const resumo = { ...data };
    delete resumo.conteudo;
    st.posts = [resumo, ...st.posts.filter((x) => x.id !== data.id)].sort((a, b) => new Date(b.publicado_em) - new Date(a.publicado_em));
    rotulo(btn, 'Salvo');
    const [s] = statusDe(data);
    toast(s === 'publicado' ? 'Publicada! Já aparece no site; a página completa para Google e WhatsApp fica pronta em até 10 min.' : s === 'agendado' ? `Agendada para ${fmtData(data.publicado_em)}, ${fmtHora(data.publicado_em)}.` : 'Rascunho salvo.', 5200);
    if (!post) { ignorarHash = true; location.hash = `#/editar/${data.id}`; hashAnterior = location.hash; }
    setTimeout(() => telaEditor(data.id), 900);
  }));
}

// ---------- categorias ----------
function telaCategorias(tela) {
  const desenhar = () => {
    tela.innerHTML = `<div class="adm-cabeca"><div><h1>Categorias</h1><p>As seis primeiras aparecem no menu do site. Use as setas para mudar a ordem.</p></div></div>
    <form class="cartao" data-nova style="margin-bottom:20px">
      <div class="duas" style="align-items:end"><div class="campo"><label for="c-nome">Nova categoria</label><input class="entrada" id="c-nome" maxlength="40" placeholder="Ex.: Sanidade" required></div>
      <div><button class="btn btn--ouro" type="submit">Adicionar</button></div></div>
    </form>
    <div class="tabela">${st.cats.map((c, i) => `<div class="tabela-linha tabela-linha--cat" data-slug="${esc(c.slug)}">
      <div class="cat-nome"><input class="entrada" value="${esc(c.nome)}" maxlength="40" aria-label="Nome da categoria" data-nome><small>${esc(SITE_URL)}categoria/${esc(c.slug)}/ · ${st.posts.filter((p) => p.categoria === c.slug).length} notícias</small></div>
      <div class="linha-acoes"><div class="ordem">
        <button class="btn-icone" type="button" data-mover="-1" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${ICO.sobe}</button>
        <button class="btn-icone" type="button" data-mover="1" aria-label="Descer" ${i === st.cats.length - 1 ? 'disabled' : ''}>${ICO.desce}</button>
      </div>${btnSegurar('Excluir', 'data-del aria-label="Segure para excluir a categoria"')}</div>
    </div>`).join('') || '<p class="adm-vazio">Nenhuma categoria.</p>'}</div>`;

    $('[data-nova]', tela).addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = $('#c-nome', tela).value.trim();
      const slug = slugify(nome).slice(0, 40);
      if (!slug) return toast('Digite um nome.');
      if (st.cats.some((c) => c.slug === slug)) return toast('Essa categoria já existe.');
      const { data, error } = await sb.from('news_categorias').insert({ slug, nome, ordem: st.cats.length }).select().single();
      if (error) return toast(erroAmigavel(error), 4500);
      st.cats.push(data);
      toast('Categoria criada.');
      desenhar();
    });
    $$('[data-slug]', tela).forEach((linha) => {
      const slug = linha.dataset.slug;
      $('[data-nome]', linha).addEventListener('change', async (e) => {
        const nome = e.target.value.trim();
        if (!nome) return;
        const { error } = await sb.from('news_categorias').update({ nome }).eq('slug', slug);
        if (error) return toast(erroAmigavel(error), 4500);
        st.cats.find((c) => c.slug === slug).nome = nome;
        toast('Nome salvo.');
      });
      $$('[data-mover]', linha).forEach((b) => b.addEventListener('click', async () => {
        const i = st.cats.findIndex((c) => c.slug === slug), j = i + Number(b.dataset.mover);
        if (j < 0 || j >= st.cats.length) return;
        [st.cats[i], st.cats[j]] = [st.cats[j], st.cats[i]];
        st.cats.forEach((c, k) => { c.ordem = k; });
        desenhar();
        const res = await Promise.all(st.cats.map((c) => sb.from('news_categorias').update({ ordem: c.ordem }).eq('slug', c.slug)));
        if (res.some((r) => r.error)) toast('Não deu para salvar a ordem.');
      }));
      segurar($('[data-del]', linha), async () => {
        const { error } = await sb.from('news_categorias').delete().eq('slug', slug);
        if (error) return toast(erroAmigavel(error), 4500);
        st.cats = st.cats.filter((c) => c.slug !== slug);
        st.posts.forEach((p) => { if (p.categoria === slug) p.categoria = null; });
        toast('Categoria excluída. As notícias dela ficaram sem categoria.');
        desenhar();
      });
    });
  };
  desenhar();
}

async function salvarConfig(dados) {
  const { error } = await sb.from('news_config').upsert({ id: 1, dados, atualizado_em: new Date().toISOString() });
  if (error) throw error;
  st.config = { ...DEFAULT_CONFIG, ...dados };
}

// ---------- indicadores ----------
function telaIndicadores(tela) {
  let lista = structuredClone(st.config.indicadores || []);
  const desenhar = () => {
    tela.innerHTML = `<div class="adm-cabeca"><div><h1>Indicadores do leite</h1><p>A faixa de números no topo da página inicial. Deixe vazio para esconder.</p></div>
      <button class="btn btn--sutil" type="button" data-add>Adicionar indicador</button></div>
    <div class="tabela">${lista.map((i, k) => `<div class="tabela-linha tabela-linha--ind" data-k="${k}">
      <input class="entrada" data-c="rotulo" value="${esc(i.rotulo)}" placeholder="Rótulo (ex.: Leite ao produtor)" aria-label="Rótulo">
      <input class="entrada" data-c="valor" value="${esc(i.valor)}" placeholder="Valor (ex.: R$ 2,62/L)" aria-label="Valor">
      <input class="entrada" data-c="variacao" value="${esc(i.variacao)}" placeholder="Variação (ex.: 5,3%)" aria-label="Variação">
      <select data-c="tendencia" aria-label="Tendência"><option value="estavel">Estável</option><option value="alta">Alta</option><option value="baixa">Baixa</option></select>
      <input class="entrada" data-c="fonte" value="${esc(i.fonte)}" placeholder="Fonte (ex.: Cepea, out/26)" aria-label="Fonte">
      <div class="linha-acoes"><div class="ordem"><button class="btn-icone" type="button" data-mover="-1" aria-label="Subir" ${k === 0 ? 'disabled' : ''}>${ICO.sobe}</button><button class="btn-icone" type="button" data-mover="1" aria-label="Descer" ${k === lista.length - 1 ? 'disabled' : ''}>${ICO.desce}</button></div>
      <button class="btn-icone" type="button" data-tirar aria-label="Remover">${ICO.fechar}</button></div>
    </div>`).join('') || '<p class="adm-vazio">Nenhum indicador. A faixa fica escondida no site.</p>'}</div>
    <div class="barra-salvar"><span class="dica">${st.sujo ? 'Alterações não salvas' : ''}</span><button class="btn btn--ouro" type="button" data-salvar><span class="btn-rotulo">Salvar indicadores</span></button></div>`;
    $$('[data-k]', tela).forEach((l) => {
      const k = Number(l.dataset.k);
      $('[data-c="tendencia"]', l).value = lista[k].tendencia || 'estavel';
      $$('[data-c]', l).forEach((el) => el.addEventListener('input', () => { lista[k][el.dataset.c] = el.value; st.sujo = true; }));
      $$('[data-mover]', l).forEach((b) => b.addEventListener('click', () => { const j = k + Number(b.dataset.mover); [lista[k], lista[j]] = [lista[j], lista[k]]; st.sujo = true; desenhar(); }));
      $('[data-tirar]', l).addEventListener('click', () => { lista.splice(k, 1); st.sujo = true; desenhar(); });
    });
    $('[data-add]', tela).addEventListener('click', () => { lista.push({ rotulo: '', valor: '', variacao: '', tendencia: 'estavel', fonte: '' }); st.sujo = true; desenhar(); $$('[data-c="rotulo"]', tela).at(-1)?.focus(); });
    $('[data-salvar]', tela).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      rotulo(btn, 'Salvando…');
      try {
        await salvarConfig({ ...st.config, indicadores: lista.filter((i) => i.rotulo || i.valor) });
        st.sujo = false;
        rotulo(btn, 'Salvo');
        toast('Indicadores salvos. O site mostra em até 10 minutos.');
        setTimeout(() => rotulo(btn, 'Salvar indicadores'), 1600);
      } catch (err) { rotulo(btn, 'Salvar indicadores'); toast(erroAmigavel(err), 4500); }
    });
  };
  desenhar();
}

// ---------- configurações do site ----------
function telaSite(tela) {
  const c = st.config;
  const pat = { ...DEFAULT_CONFIG.patrocinio, ...(c.patrocinio || {}) };
  const campoPat = (id, rot, extra = '') => `<div class="campo"><label for="p-${id}">${rot}</label><input class="entrada" id="p-${id}" name="pat_${id}" value="${esc(pat[id])}" ${extra}></div>`;
  const campo = (id, rot, extra = '', dica = '') => `<div class="campo"><label for="s-${id}">${rot}${dica ? ` <small>${dica}</small>` : ''}</label><input class="entrada" id="s-${id}" name="${id}" value="${esc(c[id])}" ${extra}></div>`;
  tela.innerHTML = `<div class="adm-cabeca"><div><h1>Configurações do site</h1><p>Nome, textos, logo, cor e redes sociais. As mudanças aparecem em até 10 minutos.</p></div></div>
  <form class="form" data-form>
    <section class="cartao"><h2>Identidade</h2>
      <div class="duas">${campo('nome', 'Nome do site', 'maxlength="60" required')}${campo('slogan', 'Slogan', 'maxlength="100"')}</div>
      <div class="campo"><label for="s-descricao">Descrição <small>aparece no Google</small></label><textarea id="s-descricao" name="descricao" maxlength="300" rows="2">${esc(c.descricao)}</textarea></div>
      <div class="duas">
        <div class="campo"><span class="campo-rotulo">Logo</span><div class="cor-linha"><img class="logo-previa" data-logo src="${esc(imgSrc(c.logo_url, BASE))}" alt=""><label class="btn btn--sutil">Trocar logo<input type="file" accept="image/*" hidden data-logo-arq></label></div></div>
        <div class="campo"><label for="s-cor">Cor de destaque</label><div class="cor-linha"><input type="color" id="s-cor" name="cor" value="${esc(c.cor || '#D9A85C')}"><button class="btn btn--sutil" type="button" data-cor-padrao>Dourado CowTalk</button></div></div>
      </div>
    </section>
    <section class="cartao"><h2>Textos</h2>
      <div class="campo"><label for="s-sobre">Página “Sobre” <small>aceita **negrito**, ## subtítulo e [links](https://)</small></label><textarea id="s-sobre" name="sobre" rows="8" maxlength="8000">${esc(c.sobre)}</textarea></div>
      <div class="campo"><label for="s-rodape">Texto do rodapé</label><textarea id="s-rodape" name="rodape" rows="2" maxlength="300">${esc(c.rodape)}</textarea></div>
    </section>
    <section class="cartao"><h2>Redes e contato</h2>
      <div class="duas">${campo('instagram', 'Instagram', 'type="url" inputmode="url" placeholder="https://instagram.com/…"')}${campo('youtube', 'YouTube', 'type="url" inputmode="url" placeholder="https://youtube.com/@…"')}</div>
      <div class="duas">${campo('spotify', 'Spotify', 'type="url" inputmode="url" placeholder="https://open.spotify.com/show/…"')}${campo('whatsapp', 'WhatsApp', 'type="url" inputmode="url" placeholder="https://wa.me/55…"')}</div>
      ${campo('email', 'E-mail de contato', 'type="email" autocapitalize="none"')}
    </section>
    <section class="cartao"><h2>Patrocínio</h2>
      <p class="dica-cartao">Faixa do patrocinador: no topo da página inicial e das listas ela passa as mensagens abaixo; no fim de cada notícia mostra só a primeira.</p>
      <label class="interruptor"><input type="checkbox" name="pat_ativo" ${pat.ativo ? 'checked' : ''}> Mostrar a faixa no site</label>
      <div class="duas">${campoPat('marca', 'Marca', 'maxlength="40"')}${campoPat('botao', 'Texto do botão', 'maxlength="30"')}</div>
      <div class="campo"><span class="campo-rotulo">Mensagens que passam na faixa <small>uma de cada vez, a cada 5 segundos, com a foto ao lado</small></span>
        <div class="takes" data-takes></div>
        <button class="btn btn--sutil" type="button" data-take-novo>Adicionar mensagem</button>
      </div>
      <div class="duas">
        ${campoPat('link', 'Link do anúncio', 'type="url" inputmode="url" placeholder="https://…"')}
        <div class="campo"><span class="campo-rotulo">Logo do patrocinador</span><div class="cor-linha"><img class="logo-previa logo-previa--pat" data-pat-logo src="${esc(imgSrc(pat.logo_url, BASE))}" alt=""><label class="btn btn--sutil">Trocar logo<input type="file" accept="image/*" hidden data-pat-arq></label></div></div>
      </div>
    </section>
    <div class="barra-salvar"><span class="dica" data-dica></span><button class="btn btn--ouro" type="submit"><span class="btn-rotulo">Salvar configurações</span></button></div>
  </form>`;
  const form = $('[data-form]', tela);
  let logo = c.logo_url;
  let patLogo = pat.logo_url;
  // mensagens ("takes") da faixa: título, texto e foto de cada uma
  const takes = (pat.takes?.length ? pat.takes : [{ titulo: pat.titulo, texto: pat.texto, imagem: '' }]).map((t) => ({ titulo: t.titulo || '', texto: t.texto || '', imagem: t.imagem || '' }));
  const caixaTakes = tela.querySelector('[data-takes]');
  const botaoNovo = tela.querySelector('[data-take-novo]');
  const desenharTakes = () => {
    caixaTakes.innerHTML = takes.map((t, i) => `<div class="take" data-take="${i}">
      <div class="take-foto">${t.imagem ? `<img src="${esc(imgSrc(t.imagem, BASE))}" alt="">` : '<span>Sem foto</span>'}<label class="btn btn--sutil">Trocar foto<input type="file" accept="image/*" hidden data-take-arq></label></div>
      <div class="take-campos">
        <input class="entrada" data-take-campo="titulo" maxlength="80" placeholder="Título da mensagem ${i + 1}" value="${esc(t.titulo)}" aria-label="Título da mensagem ${i + 1}">
        <textarea class="entrada" data-take-campo="texto" rows="2" maxlength="160" placeholder="Texto (até 160 caracteres)" aria-label="Texto da mensagem ${i + 1}">${esc(t.texto)}</textarea>
        <div class="take-acoes">
          <button class="btn btn--sutil" type="button" data-take-mover="-1" ${i ? '' : 'disabled'}>Subir</button>
          <button class="btn btn--sutil" type="button" data-take-mover="1" ${i < takes.length - 1 ? '' : 'disabled'}>Descer</button>
          <button class="btn btn--sutil" type="button" data-take-tirar ${takes.length > 1 ? '' : 'disabled'}>Remover</button>
        </div>
      </div>
    </div>`).join('');
    botaoNovo.disabled = takes.length >= 6;
  };
  desenharTakes();
  caixaTakes.addEventListener('input', (e) => {
    const campo = e.target.dataset.takeCampo;
    if (campo) takes[Number(e.target.closest('[data-take]').dataset.take)][campo] = e.target.value;
  });
  caixaTakes.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = Number(b.closest('[data-take]').dataset.take);
    if (b.hasAttribute('data-take-tirar')) takes.splice(i, 1);
    else if (b.dataset.takeMover) { const j = i + Number(b.dataset.takeMover); const tmp = takes[i]; takes[i] = takes[j]; takes[j] = tmp; }
    else return;
    st.sujo = true;
    desenharTakes();
  });
  caixaTakes.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-take-arq]')) return;
    const file = e.target.files[0];
    if (!file) return;
    const i = Number(e.target.closest('[data-take]').dataset.take);
    try {
      toast('Enviando foto…', 1500);
      takes[i].imagem = await enviarImagem(file, 'site', `patrocinio-${i + 1}`, 1200);
      st.sujo = true;
      desenharTakes();
    } catch (err) { toast(erroAmigavel(err), 4500); }
  });
  botaoNovo.addEventListener('click', () => {
    if (takes.length >= 6) return;
    takes.push({ titulo: '', texto: '', imagem: '' });
    st.sujo = true;
    desenharTakes();
    const campos = caixaTakes.querySelectorAll('[data-take-campo="titulo"]');
    campos[campos.length - 1]?.focus();
  });
  $('[data-pat-arq]', tela).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('Enviando logo do patrocinador…', 1500);
      patLogo = await enviarImagem(file, 'site', 'patrocinio', 600);
      $('[data-pat-logo]', tela).src = patLogo;
      st.sujo = true;
    } catch (err) { toast(erroAmigavel(err), 4500); }
  });
  form.addEventListener('input', () => { st.sujo = true; $('[data-dica]', tela).textContent = 'Alterações não salvas'; });
  $('[data-cor-padrao]', tela).addEventListener('click', () => { form.elements.cor.value = '#d9a85c'; st.sujo = true; });
  $('[data-logo-arq]', tela).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast('Enviando logo…', 1500);
      logo = await enviarImagem(file, 'site', 'logo', 600);
      $('[data-logo]', tela).src = logo;
      st.sujo = true;
    } catch (err) { toast(erroAmigavel(err), 4500); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form));
    for (const k of ['instagram', 'youtube', 'spotify', 'whatsapp']) if (fd[k] && !/^https?:\/\//i.test(fd[k])) return toast('Os links das redes precisam começar com https://');
    const patrocinio = { ativo: !!fd.pat_ativo, logo_url: patLogo };
    for (const k of Object.keys(fd)) if (k.startsWith('pat_')) { if (k !== 'pat_ativo') patrocinio[k.slice(4)] = fd[k].trim(); delete fd[k]; }
    if (patrocinio.ativo && !/^https?:\/\//i.test(patrocinio.link || '')) return toast('O link do patrocinador precisa começar com https://');
    patrocinio.takes = takes.map((t) => ({ titulo: t.titulo.trim(), texto: t.texto.trim(), imagem: t.imagem })).filter((t) => t.titulo || t.texto);
    if (patrocinio.ativo && !patrocinio.takes.length) return toast('Escreva pelo menos uma mensagem para a faixa do patrocinador.');
    patrocinio.titulo = patrocinio.takes[0]?.titulo || '';
    patrocinio.texto = patrocinio.takes[0]?.texto || '';
    if (!fd.nome.trim()) return toast('O site precisa de um nome.');
    const btn = $('button[type="submit"]', form);
    rotulo(btn, 'Salvando…');
    try {
      await salvarConfig({ ...st.config, ...fd, logo_url: logo, patrocinio });
      st.sujo = false;
      $('[data-dica]', tela).textContent = '';
      rotulo(btn, 'Salvo');
      toast('Configurações salvas. O site atualiza em até 10 minutos.');
      setTimeout(() => rotulo(btn, 'Salvar configurações'), 1600);
    } catch (err) { rotulo(btn, 'Salvar configurações'); toast(erroAmigavel(err), 4500); }
  });
}

// ---------- administradores ----------
// ---------- leitores cadastrados no site ----------
async function telaLeitores(tela) {
  tela.innerHTML = '<p class="adm-vazio">Carregando…</p>';
  const { data, error } = await sb.from('news_leitores').select('*').order('criado_em', { ascending: false }).limit(5000);
  if (error) { tela.innerHTML = `<p class="adm-vazio">${esc(erroAmigavel(error))}</p>`; return; }
  const lista = data || [];
  const conta = (campo) => {
    const m = new Map();
    lista.forEach((l) => { const v = l[campo] || 'Não informado'; m.set(v, (m.get(v) || 0) + 1); });
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const semana = lista.filter((l) => Date.now() - new Date(l.criado_em) < 7 * 864e5).length;
  const novidades = lista.filter((l) => l.aceita_novidades).length;
  const topo = (pares) => pares.slice(0, 6).map(([v, n]) => `<li><span>${esc(v)}</span><strong>${n}</strong><span class="mini-trilho"><span style="width:${Math.round((n / lista.length) * 100)}%"></span></span></li>`).join('');
  tela.innerHTML = `<div class="adm-cabeca"><div><h1>Leitores</h1><p>Quem criou conta no site. Use os números gerais para mostrar o público aos patrocinadores; nome e contato não saem daqui sem a pessoa permitir.</p></div>
    ${lista.length ? '<button class="btn btn--sutil" type="button" data-csv>Baixar planilha (CSV)</button>' : ''}</div>
  <div class="est-kpis" style="margin-bottom:16px">
    <div class="kpi"><span class="kpi-rotulo">Leitores</span><span class="kpi-valor">${lista.length}</span></div>
    <div class="kpi"><span class="kpi-rotulo">Novos em 7 dias</span><span class="kpi-valor">${semana}</span></div>
    <div class="kpi"><span class="kpi-rotulo">Aceitam novidades</span><span class="kpi-valor">${novidades}</span><span class="kpi-delta">${lista.length ? Math.round((novidades / lista.length) * 100) : 0}% dos leitores</span></div>
  </div>
  ${lista.length ? `<div class="est-duas" style="margin-bottom:20px">
    <section class="cartao"><h2>O que fazem</h2><ul class="leitores-top">${topo(conta('atividade'))}</ul></section>
    <section class="cartao"><h2>Estados</h2><ul class="leitores-top">${topo(conta('estado'))}</ul></section>
  </div>
  <input class="campo-busca" type="search" placeholder="Buscar por nome, e-mail ou cidade" data-busca-leitor aria-label="Buscar leitor" style="margin:0 0 12px;max-width:none;width:100%">
  <div class="tabela" data-lista-leitores></div>` : '<p class="adm-vazio">Ninguém criou conta ainda. O botão “Entrar” fica no topo do site.</p>'}`;
  if (!lista.length) return;
  const caixa = $('[data-lista-leitores]', tela);
  const desenhar = (q = '') => {
    const t = q.trim().toLowerCase();
    const achados = t ? lista.filter((l) => [l.nome, l.email, l.cidade, l.estado, l.atividade].join(' ').toLowerCase().includes(t)) : lista;
    caixa.innerHTML = achados.slice(0, 300).map((l) => `<div class="tabela-linha leitor-linha">
      <div class="cat-nome"><strong>${esc(l.nome || 'Sem nome')}</strong><small>${esc(l.email)}${l.whatsapp ? ` · ${esc(l.whatsapp)}` : ''}</small></div>
      <small>${esc([l.cidade, l.estado].filter(Boolean).join(' / ') || '—')}</small>
      <small>${esc(l.atividade || '—')}</small>
      <small>${l.aceita_novidades ? 'Aceita novidades' : 'Não quer novidades'}</small>
      <small>${fmtData(l.criado_em)}</small>
    </div>`).join('') || '<p class="adm-vazio">Ninguém com esse nome.</p>';
  };
  desenhar();
  $('[data-busca-leitor]', tela).addEventListener('input', (e) => desenhar(e.target.value));
  $('[data-csv]', tela).addEventListener('click', () => {
    const col = ['nome', 'email', 'whatsapp', 'cidade', 'estado', 'atividade', 'aceita_novidades', 'criado_em'];
    const cel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [col.join(';'), ...lista.map((l) => col.map((c) => cel(c === 'aceita_novidades' ? (l[c] ? 'sim' : 'não') : l[c])).join(';'))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `leitores-cowtalk-news-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}

async function telaAdmins(tela) {
  tela.innerHTML = '<p class="adm-vazio">Carregando…</p>';
  const { data, error } = await sb.from('news_admins').select('email,criado_em').order('criado_em');
  if (error) { tela.innerHTML = `<p class="adm-vazio">${esc(erroAmigavel(error))}</p>`; return; }
  const eu = st.user.email.toLowerCase();
  tela.innerHTML = `<div class="adm-cabeca"><div><h1>Administradores</h1><p>Quem estiver nesta lista pode publicar, editar e excluir. A pessoa entra com o próprio e-mail e senha (em “Criar conta” na tela de entrada).</p></div></div>
  <form class="cartao" data-novo style="margin-bottom:20px"><div class="duas" style="align-items:end">
    <div class="campo"><label for="a-email">Adicionar e-mail</label><input class="entrada" id="a-email" type="email" autocapitalize="none" autocorrect="off" required></div>
    <div><button class="btn btn--ouro" type="submit">Adicionar</button></div></div></form>
  <div class="tabela">${data.map((a) => `<div class="tabela-linha tabela-linha--cat"><div class="cat-nome"><strong>${esc(a.email)}</strong><small>${a.email === eu ? 'Você' : `Desde ${fmtData(a.criado_em)}`}</small></div>
    <div class="linha-acoes">${a.email === eu ? '' : btnSegurar('Remover', `data-tirar="${esc(a.email)}"`)}</div></div>`).join('')}</div>`;
  $('[data-novo]', tela).addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#a-email', tela).value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Digite um e-mail válido.');
    const { error: err } = await sb.from('news_admins').insert({ email });
    if (err) return toast(err.code === '23505' ? 'Esse e-mail já é administrador.' : erroAmigavel(err), 4500);
    toast('Administrador adicionado.');
    telaAdmins(tela);
  });
  $$('[data-tirar]', tela).forEach((b) => segurar(b, async () => {
    const { error: err } = await sb.from('news_admins').delete().eq('email', b.dataset.tirar);
    if (err) return toast(erroAmigavel(err), 4500);
    toast('Acesso removido.');
    telaAdmins(tela);
  }));
}

// ---------- início ----------
let iniciando = false;
async function iniciar() {
  if (iniciando) return;
  iniciando = true;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { st.user = null; telaLogin(); return; }
    st.user = session.user;
    const { data: ehAdmin, error } = await sb.rpc('news_is_admin');
    if (error) throw error;
    if (!ehAdmin) { telaSemAcesso(); return; }
    try { localStorage.setItem('cn-admin', '1'); } catch {} // suas próprias visitas não entram nas estatísticas
    await carregarTudo();
    estrutura();
    rota();
  } catch (err) {
    app.innerHTML = `<main class="login"><div class="login-caixa"><h1>Não deu para abrir o painel</h1><p>${esc(erroAmigavel(err))}</p><button class="btn btn--sutil" type="button" onclick="location.reload()">Tentar de novo</button></div></main>`;
  } finally {
    iniciando = false;
  }
}

sb.auth.onAuthStateChange((evento, session) => {
  if (evento === 'PASSWORD_RECOVERY') { telaNovaSenha(); return; }
  if (evento === 'SIGNED_OUT') { st.user = null; telaLogin(); return; }
  if (evento === 'SIGNED_IN' && (!st.user || st.user.id !== session?.user?.id)) setTimeout(iniciar, 0);
});
iniciar();
