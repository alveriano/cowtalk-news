// CowTalk News — conta do leitor (entrar, criar conta, salvar notícias, Minha conta)
// Este arquivo só carrega quando o leitor precisa dele (clicou em Entrar, em Salvar, ou já está logado).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, BASE, SITE_URL } from './config.js';
import { card, esc } from './render.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const VOLTA = new URL('conta/', SITE_URL).href; // para onde o link de "esqueci a senha" leva

let usuario = null;
let ficha = null;            // linha de news_leitores
let eAdmin = false;          // só quem está em news_admins vê o atalho do painel
let salvos = new Set();      // ids das notícias salvas
let depoisDeEntrar = null;   // ação que ficou esperando o login (ex.: salvar uma notícia)
let recuperandoSenha = false;

function toast(msg, ms = 3200) {
  const box = $('.toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  box.append(t);
  setTimeout(() => { t.dataset.saindo = ''; setTimeout(() => t.remove(), 600); }, ms);
}

const erroAmigavel = (e) => {
  const m = String(e?.message || e || '');
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered|already been registered|user_already_exists/i.test(m)) return 'Este e-mail já tem conta. Use a aba Entrar.';
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/password.*(at least|short|weak)/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Confira o e-mail digitado.';
  if (/failed to fetch|network/i.test(m)) return 'Sem conexão agora. Tente de novo.';
  return 'Não deu certo agora. Tente de novo em instantes.';
};

const primeiroNome = () => (ficha?.nome || usuario?.user_metadata?.nome || usuario?.email || '').trim().split(/[\s@]/)[0];

// ---------- Topo: "Entrar" vira o nome do leitor ----------
function atualizarTopo() {
  $$('[data-conta]').forEach((b) => {
    const rot = $('[data-conta-rotulo]', b);
    if (usuario) {
      const nome = primeiroNome() || 'Minha conta';
      if (rot) rot.textContent = nome.length > 12 ? 'Minha conta' : nome;
      b.setAttribute('aria-label', 'Minha conta');
      b.dataset.logado = '';
    } else {
      if (rot) rot.textContent = 'Entrar';
      b.setAttribute('aria-label', 'Entrar ou criar conta');
      delete b.dataset.logado;
    }
  });
  $$('[data-conta-menu]').forEach((a) => { a.textContent = usuario ? 'Minha conta' : 'Entrar ou criar conta'; });
  $$('[data-so-admin]').forEach((a) => { a.hidden = !eAdmin; });
}

async function carregarFicha() {
  ficha = null; salvos = new Set(); eAdmin = false;
  if (!usuario) return;
  const [f, s, a] = await Promise.all([
    sb.from('news_leitores').select('*').eq('id', usuario.id).maybeSingle(),
    sb.from('news_salvos').select('post_id'),
    sb.rpc('news_is_admin'),
  ]);
  eAdmin = a.data === true;
  ficha = f.data || null;
  salvos = new Set((s.data || []).map((r) => r.post_id));
}

// ---------- Janela de entrar / criar conta ----------
const dlg = () => $('[data-conta-dlg]');

export function abrirConta(aba = 'entrar', aviso = '') {
  const d = dlg();
  if (!d) return;
  trocarAba(aba);
  const caixa = $('[data-conta-aviso]', d);
  caixa.textContent = aviso;
  caixa.hidden = !aviso;
  if (!d.open) d.showModal();
  setTimeout(() => $(`[data-painel="${aba}"] input:not([type=hidden])`, d)?.focus(), 60);
}

function trocarAba(aba) {
  const d = dlg();
  $$('[data-aba]', d).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === aba)));
  $$('[data-painel]', d).forEach((p) => { p.hidden = p.dataset.painel !== aba; });
  $$('[data-msg]', d).forEach((m) => { m.textContent = ''; });
  $('.conta-abas', d).hidden = aba === 'esqueci';
}

function ocupado(form, sim, rotulo) {
  const b = $('button[type="submit"]', form);
  if (!b) return;
  b.disabled = sim;
  if (rotulo) { b.dataset.rotulo ||= b.textContent; b.textContent = sim ? rotulo : b.dataset.rotulo; }
}

function ligarJanela() {
  const d = dlg();
  if (!d || d.dataset.ligado) return;
  d.dataset.ligado = '1';
  d.addEventListener('click', (e) => {
    const aba = e.target.closest('[data-aba], [data-ir-aba]');
    if (aba) trocarAba(aba.dataset.aba || aba.dataset.irAba);
  });

  $('[data-form-entrar]', d).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget, msg = $('[data-msg]', f);
    msg.textContent = '';
    ocupado(f, true, 'Entrando…');
    try {
      const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
      if (error) throw error;
      d.close();
      f.reset();
      toast(`Que bom te ver, ${primeiroNome() || 'leitor'}!`);
    } catch (err) { msg.textContent = erroAmigavel(err); }
    finally { ocupado(f, false, 'Entrando…'); }
  });

  $('[data-form-cadastro]', d).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget, msg = $('[data-msg]', f);
    msg.textContent = '';
    if (f.senha.value.length < 8) { msg.textContent = 'A senha precisa ter pelo menos 8 caracteres.'; f.senha.focus(); return; }
    if (!f.aceite.checked) { msg.textContent = 'Para criar a conta, aceite a política de privacidade.'; f.aceite.focus(); return; }
    ocupado(f, true, 'Criando conta…');
    try {
      const dados = {
        origem: 'cowtalk-news',
        nome: f.nome.value.trim(), whatsapp: f.whatsapp.value.trim(), estado: f.estado.value,
        cidade: f.cidade.value.trim(), atividade: f.atividade.value, aceita_novidades: String(f.novidades.checked),
      };
      const { data, error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.senha.value, options: { data: dados, emailRedirectTo: VOLTA } });
      if (error) throw error;
      if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('already registered');
      if (!data.session) { msg.textContent = 'Conta criada! Enviamos um link para o seu e-mail. Clique nele para confirmar e depois entre.'; return; }
      d.close();
      f.reset();
      toast(`Conta criada. Bem-vindo, ${dados.nome.split(' ')[0] || 'leitor'}!`);
    } catch (err) { msg.textContent = erroAmigavel(err); }
    finally { ocupado(f, false, 'Criando conta…'); }
  });

  $('[data-form-esqueci]', d).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget, msg = $('[data-msg]', f);
    ocupado(f, true, 'Enviando…');
    try {
      const { error } = await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: VOLTA });
      if (error) throw error;
      msg.textContent = 'Se este e-mail tiver conta, chega um link para criar uma senha nova. Confira também o spam.';
    } catch (err) { msg.textContent = erroAmigavel(err); }
    finally { ocupado(f, false, 'Enviando…'); }
  });
}

// ---------- Salvar notícias ----------
function marcarBotoesSalvar() {
  $$('[data-salvar]').forEach((b) => {
    const sim = salvos.has(Number(b.dataset.salvar));
    b.setAttribute('aria-pressed', String(sim));
    const rot = $('span', b);
    if (rot) rot.textContent = sim ? 'Salvo' : 'Salvar';
  });
}

export async function alternarSalvo(botao) {
  const id = Number(botao.dataset.salvar);
  if (!usuario) {
    depoisDeEntrar = () => alternarSalvo(botao);
    abrirConta('entrar', 'Entre ou crie sua conta para salvar notícias e episódios.');
    return;
  }
  const tinha = salvos.has(id);
  tinha ? salvos.delete(id) : salvos.add(id);
  marcarBotoesSalvar(); // muda na hora; desfaz se o banco recusar
  const q = tinha
    ? sb.from('news_salvos').delete().eq('leitor', usuario.id).eq('post_id', id)
    : sb.from('news_salvos').insert({ leitor: usuario.id, post_id: id });
  const { error } = await q;
  if (error && !/duplicate/i.test(error.message)) {
    tinha ? salvos.add(id) : salvos.delete(id);
    marcarBotoesSalvar();
    toast(erroAmigavel(error));
    return;
  }
  toast(tinha ? 'Tirado dos salvos.' : 'Salvo. Veja em Minha conta.');
}

// ---------- Página "Minha conta" ----------
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
export const ATIVIDADES = ['Produtor de leite', 'Funcionário de fazenda', 'Técnico ou consultor', 'Veterinário', 'Zootecnista ou agrônomo', 'Indústria ou laticínio', 'Cooperativa', 'Estudante', 'Pesquisador', 'Outro'];
const opcoes = (lista, atual, vazio) => `<option value="">${vazio}</option>${lista.map((v) => `<option${v === atual ? ' selected' : ''}>${esc(v)}</option>`).join('')}`;

function ctxSite() {
  const d = $('#ctx');
  return { base: BASE, siteUrl: SITE_URL, ...(d ? JSON.parse(d.textContent) : { config: {}, cats: [] }) };
}

async function desenharPagina() {
  const caixa = $('[data-conta-pagina]');
  if (!caixa) return;
  if (recuperandoSenha) {
    caixa.innerHTML = `<div class="conta-cartao">
      <h2>Crie uma senha nova</h2>
      <form class="conta-form" data-form-nova-senha>
        <label class="conta-campo"><span>Senha nova <small>pelo menos 8 caracteres</small></span><input class="conta-entrada" name="senha" type="password" minlength="8" autocomplete="new-password" required></label>
        <button class="btn btn--ouro" type="submit">Salvar senha</button>
        <p class="conta-msg" data-msg aria-live="polite"></p>
      </form>
    </div>`;
    $('[data-form-nova-senha]', caixa).addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      ocupado(f, true, 'Salvando…');
      const { error } = await sb.auth.updateUser({ password: f.senha.value });
      ocupado(f, false, 'Salvando…');
      if (error) { $('[data-msg]', f).textContent = erroAmigavel(error); return; }
      recuperandoSenha = false;
      toast('Senha nova salva.');
      desenharPagina();
    });
    return;
  }
  if (!usuario) {
    caixa.innerHTML = `<div class="conta-cartao conta-cartao--convite">
      <h2>Entre para ver seus salvos</h2>
      <p>Com uma conta grátis você salva notícias e episódios para ler e ouvir depois, em qualquer aparelho.</p>
      <div class="conta-botoes">
        <button class="btn btn--ouro" type="button" data-abrir-aba="cadastro">Criar conta</button>
        <button class="btn" type="button" data-abrir-aba="entrar">Já tenho conta</button>
      </div>
    </div>`;
    $$('[data-abrir-aba]', caixa).forEach((b) => b.addEventListener('click', () => abrirConta(b.dataset.abrirAba)));
    return;
  }

  const c = ctxSite();
  const { data: linhas, error } = await sb.from('news_salvos')
    .select('criado_em, news_posts(id,slug,titulo,resumo,categoria,tipo,imagem_url,imagem_alt,publicado_em,quadro)')
    .order('criado_em', { ascending: false });
  const posts = error ? [] : (linhas || []).map((l) => l.news_posts).filter(Boolean);
  const fi = ficha || {};
  caixa.innerHTML = `<div class="conta-ola">
      <p class="rotulo">Minha conta</p>
      <h2>Olá, ${esc(primeiroNome() || 'leitor')}</h2>
      <p class="conta-email">${esc(usuario.email || '')}</p>
    </div>
    ${eAdmin ? `<div class="conta-cartao conta-admin">
      <h2>Painel admin</h2>
      <p>Você é administrador do site. Publique e edite notícias, veja as estatísticas e os leitores.</p>
      <a class="btn btn--ouro" href="${BASE}admin/">Abrir o painel admin</a>
    </div>` : ''}
    <div class="conta-abas conta-abas--pagina" role="tablist" aria-label="Minha conta">
      <button type="button" role="tab" aria-selected="true" data-pag-aba="salvos">Salvos <span class="chip-n">${posts.length}</span></button>
      <button type="button" role="tab" aria-selected="false" data-pag-aba="dados">Meus dados</button>
    </div>
    <section data-pag-painel="salvos">
      ${posts.length ? `<div class="grade">${posts.map((p) => `<div class="salvo">${card(c, p)}<button class="btn btn--sutil salvo-tirar" type="button" data-tirar="${p.id}">Tirar dos salvos</button></div>`).join('')}</div>`
        : `<div class="conta-cartao"><h2>Nada salvo ainda</h2><p>Abra uma notícia ou episódio e toque em <strong>Salvar</strong>. Eles aparecem aqui.</p><a class="btn btn--ouro" href="${BASE}">Ver as notícias</a></div>`}
    </section>
    <section data-pag-painel="dados" hidden>
      <form class="conta-cartao conta-form" data-form-dados>
        <label class="conta-campo"><span>Nome</span><input class="conta-entrada" name="nome" maxlength="80" autocomplete="name" required value="${esc(fi.nome || usuario.user_metadata?.nome || '')}"></label>
        <label class="conta-campo"><span>WhatsApp <small>opcional</small></span><input class="conta-entrada" name="whatsapp" type="tel" inputmode="tel" maxlength="30" autocomplete="tel" value="${esc(fi.whatsapp || '')}"></label>
        <div class="conta-duas">
          <label class="conta-campo"><span>Estado</span><select class="conta-entrada" name="estado">${opcoes(UFS, fi.estado, 'UF')}</select></label>
          <label class="conta-campo"><span>Cidade</span><input class="conta-entrada" name="cidade" maxlength="80" autocomplete="address-level2" value="${esc(fi.cidade || '')}"></label>
        </div>
        <label class="conta-campo"><span>O que você faz</span><select class="conta-entrada" name="atividade">${opcoes(ATIVIDADES, fi.atividade, 'Escolha')}</select></label>
        <label class="conta-check"><input type="checkbox" name="novidades" ${fi.aceita_novidades ? 'checked' : ''}><span>Quero receber novidades do CowTalk e ofertas de parceiros, enviadas pelo CowTalk</span></label>
        <button class="btn btn--ouro" type="submit">Salvar meus dados</button>
        <p class="conta-msg" data-msg aria-live="polite"></p>
      </form>
      <div class="conta-cartao conta-perigo">
        <h2>Sair ou apagar a conta</h2>
        <p>Apagar a conta tira seu cadastro e seus salvos para sempre. <a href="${BASE}privacidade/">Como cuidamos dos seus dados</a></p>
        <div class="conta-botoes">
          <button class="btn" type="button" data-sair>Sair da conta</button>
          <button class="btn btn--perigo" type="button" data-excluir>Apagar minha conta</button>
        </div>
      </div>
    </section>`;

  if (!caixa.dataset.ligado) caixa.addEventListener('click', cliquePagina);
  caixa.dataset.ligado = '1';

  $('[data-form-dados]', caixa).addEventListener('submit', salvarDados);
}

async function cliquePagina(e) {
    const caixa = e.currentTarget;
    const aba = e.target.closest('[data-pag-aba]');
    if (aba) {
      $$('[data-pag-aba]', caixa).forEach((b) => b.setAttribute('aria-selected', String(b === aba)));
      $$('[data-pag-painel]', caixa).forEach((p) => { p.hidden = p.dataset.pagPainel !== aba.dataset.pagAba; });
      return;
    }
    const tirar = e.target.closest('[data-tirar]');
    if (tirar) {
      const id = Number(tirar.dataset.tirar);
      const { error: er } = await sb.from('news_salvos').delete().eq('leitor', usuario.id).eq('post_id', id);
      if (er) { toast(erroAmigavel(er)); return; }
      salvos.delete(id);
      tirar.closest('.salvo').remove();
      const n = $('[data-pag-aba="salvos"] .chip-n', caixa);
      if (n) n.textContent = salvos.size;
      toast('Tirado dos salvos.');
      return;
    }
    if (e.target.closest('[data-sair]')) { await sb.auth.signOut(); toast('Você saiu da conta.'); return; }
    if (e.target.closest('[data-excluir]')) {
      if (!confirm('Apagar sua conta e todos os seus salvos? Isso não pode ser desfeito.')) return;
      const { error: er } = await sb.rpc('news_excluir_conta');
      if (er) { toast(/equipe/.test(er.message) ? 'Conta da equipe não pode ser apagada por aqui.' : erroAmigavel(er), 4500); return; }
      await sb.auth.signOut();
      toast('Conta apagada.');
    }
}

async function salvarDados(e) {
    e.preventDefault();
    const f = e.currentTarget;
    ocupado(f, true, 'Salvando…');
    const linha = {
      id: usuario.id, email: usuario.email || '', nome: f.nome.value.trim(), whatsapp: f.whatsapp.value.trim(),
      estado: f.estado.value, cidade: f.cidade.value.trim(), atividade: f.atividade.value,
      aceita_novidades: f.novidades.checked, atualizado_em: new Date().toISOString(),
    };
    const { error: er } = await sb.from('news_leitores').upsert(linha);
    ocupado(f, false, 'Salvando…');
    if (er) { $('[data-msg]', f).textContent = erroAmigavel(er); return; }
    ficha = { ...(ficha || {}), ...linha };
    atualizarTopo();
    $('[data-msg]', f).textContent = 'Dados salvos.';
}

// ---------- Início ----------
let iniciado = false;
export async function iniciar() {
  if (iniciado) return;
  iniciado = true;
  ligarJanela();
  // a página "Minha conta" é refeita a cada mudança; os botões do topo também
  let primeira = true;
  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') recuperandoSenha = true;
    const antes = usuario?.id;
    usuario = sessao?.user || null;
    if (!primeira && antes === usuario?.id && evento !== 'PASSWORD_RECOVERY' && evento !== 'USER_UPDATED') return;
    primeira = false;
    // fora do callback, como pede a biblioteca
    setTimeout(async () => {
      await carregarFicha().catch(() => {});
      atualizarTopo();
      marcarBotoesSalvar();
      if (usuario && depoisDeEntrar) { const f = depoisDeEntrar; depoisDeEntrar = null; f(); }
      desenharPagina();
    }, 0);
  });
}

export const logado = () => !!usuario;
