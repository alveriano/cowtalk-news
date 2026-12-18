// "Pergunte às notícias": botão flutuante e painel que respondem com trechos das notícias publicadas.
// Roda todo no navegador, sem IA paga: busca no índice busca.json gerado pelo build.mjs.
import { BASE, SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { esc } from './render.js';

const GUARDA = 'cn-pergunte';
const MAX_RESULTADOS = 4;
const SUGESTOES = [
  'Como está o preço do leite?',
  'O que saiu sobre a escala 5x2?',
  'Notícias sobre vacinação do rebanho',
];

// Palavras que não ajudam a achar a notícia
const VAZIAS = new Set(`a o as os um uma uns umas de da do das dos em na no nas nos ao aos à às por pelo pela pelos pelas para pra pro
com sem sob sobre entre ate até e ou mas que se como qual quais quando onde quem cujo isso isto esse essa este esta aquele aquela
eu tu ele ela nos vos eles elas me te lhe mim meu minha seu sua seus suas nosso nossa ja já nao não sim mais menos muito muita
muitos muitas pouco tudo todo toda todos todas algum alguma alguns algumas ser estar ter haver foi era sao são esta está estao estão
tem têm teve vai vao vão pode podem fica ficou saiu sai teve houve ha há hoje ontem agora ultima ultimas última últimas recente recentes semana novidade novidades destaque destaques sabe saber quero queria gostaria falar fala
noticia noticias notícia notícias materia matéria site cowtalk news alguma algo coisa coisas existe existem tem teve qual quanto quanta
quantos quantas o que oque porque por que pq vc voce você me diga diz dizer explica explique fonte fontes link links reportagem reportagens leia ler mostra mostre mostrar`.split(/\s+/).map(sem));

// Termos parecidos que o leitor pode usar
const SINONIMOS = {
  preco: ['valor', 'cotacao', 'pago', 'remuneracao'], valor: ['preco'], cotacao: ['preco'],
  vacina: ['vacinacao', 'imunizacao'], vacinacao: ['vacina'], doenca: ['sanidade', 'surto', 'foco'],
  imposto: ['tributaria', 'tributario', 'icms', 'cbs', 'ibs'], tributo: ['tributaria', 'imposto'],
  importacao: ['importacoes', 'importado', 'importados'], importado: ['importacao', 'importacoes'], importados: ['importacao'], exportacao: ['exportacoes'],
  custo: ['custos', 'insumo', 'insumos'], custa: ['custo'], custam: ['custo'], produzir: ['producao'], gasto: ['custo'], chuva: ['chuvas', 'temporal', 'temporais', 'enchente'],
  calor: ['estresse', 'termico', 'temperatura'], lei: ['projeto', 'senado', 'camara'],
};

function sem(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
// Radical simples: corta plural e sufixos comuns, para "vacinação" achar "vacina" e "produtores" achar "produtor"
function radical(p) {
  if (/^\d/.test(p)) return p;
  let r = p.length > 4 ? p.replace(/s$/, '') : p;
  r = r.replace(/(coe|cao)$/, 'c').replace(/(mente|idade)$/, '');
  return r.length > 6 ? r.slice(0, 6) : r;
}
function palavras(txt) { return sem(txt).match(/[a-z0-9]+(?:[.,][0-9]+)*/g) || []; }
function termos(pergunta) {
  const base = palavras(pergunta).filter((p) => p.length > 1 && !VAZIAS.has(p));
  const extra = base.flatMap((p) => SINONIMOS[p] || []);
  return { principais: [...new Set(base.map(radical))], extras: [...new Set(extra.map(radical))].filter((r) => !base.map(radical).includes(r)) };
}

// ---------- Índice ----------
let indice = null;
function carregarIndice() {
  indice ||= fetch(`${BASE}busca.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((lista) => {
      const docs = lista.map((d) => {
        const frases = (d.x || '').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9“"])/).filter((f) => f.length > 30);
        const campo = (txt) => { const m = new Map(); for (const w of palavras(txt)) { const r = radical(w); m.set(r, (m.get(r) || 0) + 1); } return m; };
        return { ...d, frases, tit: campo(d.t), res: campo(d.r), txt: campo(d.x), tam: palavras(d.x).length || 1 };
      });
      const df = new Map();
      for (const d of docs) for (const r of new Set([...d.tit.keys(), ...d.res.keys(), ...d.txt.keys()])) df.set(r, (df.get(r) || 0) + 1);
      const media = docs.reduce((s, d) => s + d.tam, 0) / (docs.length || 1);
      return { docs, df, media };
    })
    .catch((e) => { indice = null; throw e; });
  return indice;
}

// BM25 com pesos por campo (título vale mais) e um empurrão para notícias recentes
function pontuar(doc, lista, peso, idx) {
  let s = 0;
  const N = idx.docs.length;
  for (const r of lista) {
    const n = idx.df.get(r);
    if (!n) continue;
    const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
    const tf = 3 * (doc.tit.get(r) || 0) + 2 * (doc.res.get(r) || 0) + (doc.txt.get(r) || 0);
    if (!tf) continue;
    s += peso * idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * doc.tam / idx.media));
  }
  return s;
}

function buscar(pergunta, idx) {
  const { principais, extras } = termos(pergunta);
  const recentes = /\b(ultimas?|recentes?|semana|novidades?|hoje|destaques?)\b/.test(sem(pergunta));
  if (!principais.length) return { lista: recentes ? idx.docs.slice(0, MAX_RESULTADOS) : [], principais, recentes };
  // palavra importante que não aparece em nenhuma notícia do site: o site não tem a resposta
  if (principais.some((r) => r.length >= 4 && !/^\d/.test(r) && !idx.df.has(r))) return { lista: [], principais, recentes };
  const agora = Date.now();
  const notas = idx.docs.map((d) => {
    let s = pontuar(d, principais, 1, idx) + pontuar(d, extras, 0.4, idx);
    // quantos termos da pergunta a notícia cobre: cobrir todos vale mais que repetir um só
    const cobre = principais.filter((r) => d.tit.has(r) || d.res.has(r) || d.txt.has(r)).length / principais.length;
    s *= 0.4 + cobre;
    // título que traz as palavras da pergunta é o sinal mais forte de que a notícia é sobre aquilo
    s *= 1 + 0.6 * principais.filter((r) => d.tit.has(r)).length / principais.length;
    const dias = (agora - new Date(d.d)) / 864e5;
    s *= 1 + (recentes ? 0.8 : 0.25) * Math.exp(-dias / 30);
    return { d, s, cobre };
  }).filter((n) => n.s > 0).sort((a, b) => b.s - a.s);
  // Perguntas de preço ou quantidade: a melhor resposta é a que traz o número (R$, %, litros)
  if (/\b(preco|precos|quanto|quanta|valor|cotacao|custa|custo|paga|pago)\b/.test(sem(pergunta))) {
    for (const n of notas.slice(0, 6)) {
      const frase = resposta(n.d, principais);
      const rs = new Set(palavras(frase).map(radical));
      const cobreFrase = principais.filter((r) => rs.has(r)).length / principais.length;
      if (cobreFrase >= 0.5 && /R\$\s?\d|\d+(,\d+)?\s?%|\d\s?(mil\s)?(litros|l\b)/.test(frase)) n.s *= 1.5;
    }
    notas.sort((a, b) => b.s - a.s);
  }
  const melhor = notas[0]?.s || 0;
  const lista = notas.filter((n) => n.s >= melhor * 0.35 && (principais.length < 3 || n.cobre >= 0.34)).slice(0, MAX_RESULTADOS).map((n) => n.d);
  return { lista, principais: [...principais, ...extras], recentes };
}

// Resposta: a frase da notícia que mais responde à pergunta (e a seguinte, se ela for curta)
function resposta(doc, rads) {
  let i = -1;
  let nota = 0.99;
  doc.frases.forEach((f, k) => {
    const rs = new Set(palavras(f).map(radical));
    const n = rads.filter((r) => rs.has(r)).length + (/\d/.test(f) ? 0.3 : 0) - k * 0.01;
    if (n > nota) { nota = n; i = k; }
  });
  if (i < 0) return doc.r;
  let txt = doc.frases[i];
  if (txt.length < 160 && doc.frases[i + 1]) txt += ` ${doc.frases[i + 1]}`;
  return txt.length > 420 ? `${txt.slice(0, 417).replace(/\s+\S*$/, '')}…` : txt;
}

const dataCurta = (iso) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)).replace(/\./g, '');
const linkNoticia = (d) => `${BASE}noticia/${encodeURIComponent(d.s)}/`;

function respostaHtml(pergunta, idx) {
  const { lista, principais, recentes } = buscar(pergunta, idx);
  if (!lista.length) {
    return '<p>Não encontrei isso nas notícias do site.</p><p class="ia-dica">Tente outras palavras: o assunto, a cidade ou o órgão (Cepea, Embrapa, Conab…).</p>';
  }
  if (recentes && !principais.length) {
    return `<p>As mais recentes no site:</p><ul class="ia-recentes">${lista.map((d) => `<li><a href="${linkNoticia(d)}">${esc(d.t)}</a></li>`).join('')}</ul>`;
  }
  const d = lista[0];
  // A notícia só aparece quando o leitor pede (notícia, fonte, link, matéria…)
  const pedeNoticia = /\b(noticias?|materias?|reportagens?|links?|fontes?|leia|ler mais|onde (li|saiu|vi))\b/.test(sem(pergunta));
  const fonte = pedeNoticia
    ? `<a class="ia-fonte" href="${linkNoticia(d)}">${esc(d.t)} · ${esc(dataCurta(d.d))}<span aria-hidden="true">↗</span></a>`
    : '';
  return `<p class="ia-resposta">${esc(resposta(d, principais))}</p>${fonte}`;
}

// ---------- Busca no Google Notícias (pela função "assistente" do Supabase) ----------
const PEDE_WEB = /\b(google|internet|web|outros sites|na rede|fora do site)\b/i;
const querWeb = (q) => PEDE_WEB.test(sem(q));

async function buscarWeb(pergunta) {
  const q = pergunta.replace(/\b(no|na|pelo|pela)?\s*(google|internet|web|outros sites|rede|fora do site)\b/gi, ' ').replace(/\b(busque|buscar|procure|procurar|pesquise|pesquisar)\b/gi, ' ').replace(/\s+/g, ' ').trim() || pergunta;
  const r = await fetch(`${SUPABASE_URL}/functions/v1/assistente`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
    body: JSON.stringify({ q }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || r.status);
  // manchetes que trazem mais palavras da pergunta primeiro; a data desempata
  const rads = termos(q).principais;
  const nota = (i) => { const rs = new Set(palavras(i.titulo).map(radical)); return rads.filter((x) => rs.has(x)).length; };
  return (d.itens || []).map((i) => ({ ...i, n: nota(i) })).sort((a, b) => b.n - a.n || (b.data > a.data ? 1 : -1));
}

function webHtml(itens, introducao) {
  if (!itens.length) return '<p class="ia-resposta">Também não achei notícias recentes sobre isso no Google.</p>';
  const lista = itens.slice(0, 3).map((i) => `<li><a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.titulo)}</a><span>${esc(i.fonte)}${i.data ? ` · ${esc(dataCurta(i.data))}` : ''}</span></li>`).join('');
  return `<p class="ia-resposta">${introducao}</p><ul class="ia-web">${lista}</ul>`;
}

// ---------- Painel ----------
let perguntas = [];
try { perguntas = JSON.parse(sessionStorage.getItem(GUARDA) || '[]'); } catch { perguntas = []; }
const guardar = () => { try { sessionStorage.setItem(GUARDA, JSON.stringify(perguntas.slice(-10))); } catch { /* sem armazenamento */ } };

const BRILHO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="url(#ia-grad)" d="M11 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5Z"/><path fill="url(#ia-grad)" d="M18.5 14.5c.25 2.1 1.4 3.25 3.5 3.5-2.1.25-3.25 1.4-3.5 3.5-.25-2.1-1.4-3.25-3.5-3.5 2.1-.25 3.25-1.4 3.5-3.5Z"/></svg>';
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Escreve a resposta palavra por palavra, como um assistente
async function digitar(el) {
  const alvo = el.querySelector('.ia-resposta');
  const depois = [...el.children].filter((c) => c !== alvo);
  if (!alvo || semMovimento()) return;
  const texto = alvo.textContent;
  const partes = texto.split(/(\s+)/);
  depois.forEach((c) => { c.style.opacity = '0'; });
  alvo.textContent = '';
  const passo = Math.max(8, Math.min(28, 1400 / partes.length));
  for (let i = 0; i < partes.length; i += 2) {
    alvo.textContent += partes[i] + (partes[i + 1] || '');
    await espera(passo);
  }
  depois.forEach((c) => { c.style.transition = 'opacity 300ms ease'; c.style.opacity = '1'; });
}

function montar() {
  const botao = document.createElement('button');
  botao.className = 'ia-botao';
  botao.type = 'button';
  botao.setAttribute('aria-haspopup', 'dialog');
  botao.innerHTML = `<span class="ia-botao-ico">${BRILHO}</span><span class="ia-botao-txt">Assistente</span>`;

  const painel = document.createElement('dialog');
  painel.className = 'ia-painel';
  painel.setAttribute('aria-label', 'Assistente do CowTalk News');
  painel.innerHTML = `
    <button type="button" class="ia-fechar" aria-label="Fechar">✕</button>
    <div class="ia-msgs" aria-live="polite"></div>
    <div class="ia-vazio" aria-hidden="true"><span class="ia-orbe">${BRILHO}</span><p>Como posso ajudar?</p></div>
    <form class="ia-form">
      <textarea name="p" rows="1" maxlength="300" placeholder="Pergunte algo sobre o leite…" aria-label="Sua pergunta" required></textarea>
      <button type="submit" class="ia-enviar" aria-label="Perguntar"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 19V5M5 12l7-7 7 7"/></svg></button>
    </form>`;

  // degradê do ícone, definido uma vez num SVG que nunca fica escondido
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defs.innerHTML = '<defs><linearGradient id="ia-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5d58a"/><stop offset=".55" stop-color="#d9a441"/><stop offset="1" stop-color="#b8742a"/></linearGradient></defs>';
  document.body.append(defs, botao, painel);
  const msgs = painel.querySelector('.ia-msgs');
  const form = painel.querySelector('.ia-form');
  const campo = form.elements.p;
  const enviar = form.querySelector('.ia-enviar');
  let ocupado = false;
  const vazio = () => painel.classList.toggle('ia-painel--vazio', !msgs.children.length);

  const balao = (role, html) => {
    const el = document.createElement('div');
    el.className = `ia-msg ia-msg--${role}`;
    if (role === 'assistant') {
      el.innerHTML = `<span class="ia-avatar">${BRILHO}</span><div class="ia-corpo">${html}</div>`;
    } else el.innerHTML = html;
    msgs.append(el);
    vazio();
    return el;
  };

  async function responder(texto, animar = true) {
    const q = balao('user', esc(texto));
    const resp = balao('assistant', '<span class="ia-pensando">Pensando…</span>');
    const corpo = resp.querySelector('.ia-corpo');
    if (animar) msgs.scrollTo({ top: q.offsetTop - 8, behavior: semMovimento() ? 'auto' : 'smooth' });
    try {
      const [idx] = await Promise.all([carregarIndice(), animar ? espera(650) : null]);
      const doSite = respostaHtml(texto, idx);
      const semResposta = doSite.includes('Não encontrei');
      if (querWeb(texto) || semResposta) {
        corpo.innerHTML = '<span class="ia-pensando">Buscando no Google…</span>';
        try {
          const itens = await buscarWeb(texto);
          corpo.innerHTML = webHtml(itens, semResposta && !querWeb(texto) ? 'Não achei no site, mas no Google Notícias saiu:' : 'No Google Notícias:');
        } catch {
          corpo.innerHTML = semResposta ? doSite : '<p class="ia-resposta">Não consegui buscar no Google agora. Tente de novo em instantes.</p>';
        }
      } else corpo.innerHTML = doSite;
      if (animar) await digitar(corpo);
    } catch {
      resp.classList.add('ia-msg--erro');
      corpo.textContent = 'Não consegui responder agora. Verifique a internet e tente de novo.';
    }
  }

  async function desenhar() {
    msgs.innerHTML = '';
    for (const q of perguntas) await responder(q, false);
    vazio();
    msgs.scrollTop = msgs.scrollHeight;
  }

  async function perguntar(texto) {
    texto = texto.trim();
    if (!texto || ocupado) return;
    ocupado = true;
    enviar.disabled = true;
    perguntas.push(texto);
    guardar();
    campo.value = '';
    ajustar();
    await responder(texto);
    ocupado = false;
    enviar.disabled = false;
  }

  function ajustar() { campo.style.height = 'auto'; campo.style.height = `${Math.min(campo.scrollHeight, 120)}px`; }
  campo.addEventListener('input', ajustar);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); perguntar(campo.value); });
  painel.querySelector('.ia-fechar').addEventListener('click', () => painel.close());
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') painel.close(); });
  painel.addEventListener('close', () => { botao.hidden = false; botao.focus(); });
  botao.addEventListener('mouseenter', () => carregarIndice().catch(() => {}), { once: true });
  botao.addEventListener('click', () => {
    botao.hidden = true;
    painel.show();
    desenhar();
    campo.focus();
  });
}

export function iniciarAssistente() {
  if (document.body.dataset.pagina === 'admin') return;
  montar();
}
