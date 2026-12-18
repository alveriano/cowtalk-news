// "Pergunte às notícias": botão flutuante e painel que respondem com trechos das notícias publicadas.
// Roda todo no navegador, sem IA paga: busca no índice busca.json gerado pelo build.mjs.
import { BASE } from './config.js';
import { esc, fmtData } from './render.js';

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
quantos quantas o que oque porque por que pq vc voce você me diga diz dizer explica explique`.split(/\s+/).map(sem));

// Termos parecidos que o leitor pode usar
const SINONIMOS = {
  preco: ['valor', 'cotacao', 'pago', 'remuneracao'], valor: ['preco'], cotacao: ['preco'],
  vacina: ['vacinacao', 'imunizacao'], vacinacao: ['vacina'], doenca: ['sanidade', 'surto', 'foco'],
  imposto: ['tributaria', 'tributario', 'icms', 'cbs', 'ibs'], tributo: ['tributaria', 'imposto'],
  importacao: ['importacoes', 'importado', 'importados'], exportacao: ['exportacoes'],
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
  if (!principais.length) return { lista: recentes ? idx.docs.slice(0, MAX_RESULTADOS) : [], principais };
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
  const melhor = notas[0]?.s || 0;
  const lista = notas.filter((n) => n.s >= melhor * 0.35 && (principais.length < 3 || n.cobre >= 0.34)).slice(0, MAX_RESULTADOS).map((n) => n.d);
  return { lista, principais: [...principais, ...extras] };
}

// Frase da notícia que mais responde à pergunta, com as palavras encontradas em destaque
function trecho(doc, rads) {
  let melhor = null;
  let nota = -1;
  for (const f of doc.frases) {
    const rs = new Set(palavras(f).map(radical));
    const n = rads.filter((r) => rs.has(r)).length + (/\d/.test(f) ? 0.3 : 0);
    if (n > nota) { nota = n; melhor = f; }
  }
  const txt = (nota >= 1 && melhor) || doc.r;
  const limpo = txt.length > 320 ? `${txt.slice(0, 317).replace(/\s+\S*$/, '')}…` : txt;
  return esc(limpo).replace(/[\p{L}\p{N}]+/gu, (w) => (rads.includes(radical(sem(w))) && w.length > 2 ? `<mark>${w}</mark>` : w));
}

function respostaHtml(pergunta, idx) {
  const { lista, principais } = buscar(pergunta, idx);
  if (!lista.length) {
    return '<p>Não achei nada sobre isso nas notícias publicadas no site.</p><p class="ia-dica">Tente com outras palavras, por exemplo o nome do assunto, da cidade ou do órgão (Cepea, Embrapa, Conab…).</p>';
  }
  const itens = lista.map((d) => `
    <a class="ia-res" href="${BASE}noticia/${esc(d.s)}/">
      <span class="ia-res-meta">${esc(fmtData(d.d))}${d.cn ? ` · ${esc(d.cn)}` : ''}</span>
      <strong>${esc(d.t)}</strong>
      <span class="ia-res-trecho">${trecho(d, principais)}</span>
      ${d.f ? `<span class="ia-res-fonte">Fonte: ${esc(d.f)}</span>` : ''}
    </a>`).join('');
  const qtd = lista.length === 1 ? 'Encontrei esta notícia' : `Encontrei ${lista.length} notícias`;
  return `<p>${qtd} sobre o assunto:</p><div class="ia-lista">${itens}</div>`;
}

// ---------- Painel ----------
let perguntas = [];
try { perguntas = JSON.parse(sessionStorage.getItem(GUARDA) || '[]'); } catch { perguntas = []; }
const guardar = () => { try { sessionStorage.setItem(GUARDA, JSON.stringify(perguntas.slice(-10))); } catch { /* sem armazenamento */ } };

function montar() {
  const botao = document.createElement('button');
  botao.className = 'ia-botao';
  botao.type = 'button';
  botao.setAttribute('aria-haspopup', 'dialog');
  botao.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 6a1.3 1.3 0 1 0 0 2.6A1.3 1.3 0 0 0 7 10Zm5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/></svg><span>Pergunte às notícias</span>';

  const painel = document.createElement('dialog');
  painel.className = 'ia-painel';
  painel.setAttribute('aria-label', 'Pergunte às notícias do CowTalk News');
  painel.innerHTML = `
    <header class="ia-topo">
      <div><strong>Pergunte às notícias</strong><small>Respostas com trechos das notícias publicadas aqui</small></div>
      <button type="button" class="ia-fechar" aria-label="Fechar">✕</button>
    </header>
    <div class="ia-msgs" aria-live="polite"></div>
    <form class="ia-form">
      <textarea name="p" rows="1" maxlength="300" placeholder="Ex.: preço do leite no Paraná" aria-label="Sua pergunta" required></textarea>
      <button type="submit" class="ia-enviar" aria-label="Perguntar">➤</button>
    </form>
    <p class="ia-aviso">Clique na notícia para ler o texto completo.</p>`;

  document.body.append(botao, painel);
  const msgs = painel.querySelector('.ia-msgs');
  const form = painel.querySelector('.ia-form');
  const campo = form.elements.p;

  const balao = (role, html) => {
    const el = document.createElement('div');
    el.className = `ia-msg ia-msg--${role}`;
    el.innerHTML = html;
    msgs.append(el);
    return el;
  };

  async function responder(texto, rolar = true) {
    balao('user', esc(texto));
    const resp = balao('assistant', '<span class="ia-digitando" aria-label="Procurando"><i></i><i></i><i></i></span>');
    try {
      resp.innerHTML = respostaHtml(texto, await carregarIndice());
    } catch {
      resp.classList.add('ia-msg--erro');
      resp.textContent = 'Não consegui carregar as notícias agora. Verifique a internet e tente de novo.';
    }
    if (rolar) resp.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function desenhar() {
    msgs.innerHTML = '';
    balao('assistant', 'Olá! Pergunte sobre preços, mercado, sanidade, genética, leis ou os episódios do CowTalk. Eu mostro as notícias do site que tratam do assunto, com o trecho que responde.');
    if (!perguntas.length) {
      const sug = document.createElement('div');
      sug.className = 'ia-sugestoes';
      sug.innerHTML = SUGESTOES.map((s) => `<button type="button">${esc(s)}</button>`).join('');
      sug.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) perguntar(b.textContent); });
      msgs.append(sug);
    }
    for (const q of perguntas) await responder(q, false);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function perguntar(texto) {
    texto = texto.trim();
    if (!texto) return;
    msgs.querySelector('.ia-sugestoes')?.remove();
    perguntas.push(texto);
    guardar();
    campo.value = '';
    ajustar();
    responder(texto);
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
