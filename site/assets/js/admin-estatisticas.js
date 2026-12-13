// CowTalk News — tela de estatísticas do painel.
// Cores validadas para o fundo escuro (#14120f): visitas #C28E44, visitantes #4A90E8.
const COR_A = '#C28E44';
const COR_B = '#4A90E8';
const PERIODOS = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias'], ['365', '12 meses']];
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const nf = new Intl.NumberFormat('pt-BR');
const num = (n) => nf.format(Number(n) || 0);
const compacto = (n) => (n >= 10000 ? new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : num(n));
const pct = (n) => (n == null ? '—' : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n)}%`);
function tempo(s) {
  if (s == null) return '—';
  s = Math.round(s);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}
const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (v != null && v !== false) e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null) e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return e;
};
const svg = (tag, attrs = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

const FUSOS = {
  'America/Sao_Paulo': 'Horário de Brasília (Sul, Sudeste, GO e DF)', 'America/Bahia': 'Bahia', 'America/Fortaleza': 'CE, RN, PB, PI e MA',
  'America/Recife': 'Pernambuco', 'America/Maceio': 'Alagoas e Sergipe', 'America/Belem': 'Pará e Amapá', 'America/Santarem': 'Oeste do Pará',
  'America/Araguaina': 'Tocantins', 'America/Cuiaba': 'Mato Grosso', 'America/Campo_Grande': 'Mato Grosso do Sul', 'America/Manaus': 'Amazonas',
  'America/Porto_Velho': 'Rondônia', 'America/Boa_Vista': 'Roraima', 'America/Rio_Branco': 'Acre', 'America/Eirunepe': 'Oeste do Amazonas',
  'America/Noronha': 'Fernando de Noronha',
};
const regiao = (f) => FUSOS[f] || (f === '?' ? 'Não informado' : `Fora do Brasil (${f.split('/').pop().replace(/_/g, ' ')})`);
let nomesIdioma;
try { nomesIdioma = new Intl.DisplayNames(['pt-BR'], { type: 'language' }); } catch {}
const idioma = (c) => { if (c === '?') return 'Não informado'; try { return nomesIdioma?.of(c) || c; } catch { return c; } };
const pagina = (c) => (c === '/' ? 'Início' : c.replace(/^\/noticia\/([^/]+)\/?$/, 'Notícia: $1').replace(/^\/categoria\/([^/]+)\/?$/, 'Categoria: $1')
  .replace(/^\/episodios\/?$/, 'Episódios').replace(/^\/sobre\/?$/, 'Sobre').replace(/^\/busca\/?$/, 'Busca'));

function intervalo(p) {
  const agora = new Date();
  if (p === 'hoje') {
    // meia-noite em São Paulo (UTC−3, sem horário de verão)
    const sp = new Date(agora.getTime() - 3 * 3600e3);
    const ini = new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate(), 3));
    return [ini, agora];
  }
  return [new Date(agora.getTime() - Number(p) * 86400e3), agora];
}

// ---------- peças ----------
function delta(atual, antes, comparavel, maiorEhMelhor = true) {
  if (!comparavel || antes == null || atual == null) return el('span', { class: 'kpi-delta', text: 'sem comparação ainda' });
  if (Number(antes) === 0) return el('span', { class: 'kpi-delta', text: Number(atual) ? 'novo neste período' : 'igual ao período anterior' });
  const d = ((atual - antes) / antes) * 100;
  if (Math.abs(d) < 0.5) return el('span', { class: 'kpi-delta', text: 'igual ao período anterior' });
  const bom = d > 0 === maiorEhMelhor;
  return el('span', { class: `kpi-delta ${bom ? 'kpi-delta--bom' : 'kpi-delta--ruim'}` },
    el('span', { 'aria-hidden': 'true', text: d > 0 ? '↑ ' : '↓ ' }), `${pct(Math.abs(d))} vs período anterior`);
}

function kpi(rotulo, valor, extra, dica) {
  return el('div', { class: 'kpi', title: dica || null }, el('span', { class: 'kpi-rotulo', text: rotulo }), el('strong', { class: 'kpi-valor', text: valor }), extra);
}

function cartao(titulo, sub, ...corpo) {
  return el('section', { class: 'est-card' }, el('header', {}, el('h2', { text: titulo }), sub ? el('p', { text: sub }) : null), ...corpo);
}

function vazio(txt = 'Ainda sem dados neste período.') { return el('p', { class: 'est-vazio', text: txt }); }

// lista de barras horizontais (uma cor só: é tamanho, não identidade)
function barras(itens, { rotulo = (i) => i.k, valor = (i) => i.n, extra, max = 10 } = {}) {
  if (!itens?.length) return vazio();
  const lista = itens.slice(0, max);
  const total = itens.reduce((s, i) => s + Number(valor(i)), 0) || 1;
  const topo = Math.max(...lista.map((i) => Number(valor(i)))) || 1;
  return el('ol', { class: 'hbarras' }, lista.map((i) => {
    const v = Number(valor(i));
    return el('li', {},
      el('span', { class: 'hb-rotulo', text: rotulo(i) }),
      el('span', { class: 'hb-valor' }, el('strong', { text: num(v) }), el('small', { text: pct((v / total) * 100) })),
      el('span', { class: 'hb-trilho', 'aria-hidden': 'true' }, el('span', { class: 'hb-barra', style: `width:${Math.max(2, (v / topo) * 100)}%` })),
      extra ? el('small', { class: 'hb-extra', text: extra(i) }) : null);
  }));
}

// ---------- gráfico de linhas (visitas e visitantes) ----------
function graficoLinhas(serie, porHora) {
  const caixa = el('div', { class: 'grafico' });
  const dica = el('div', { class: 'grafico-dica', role: 'status', hidden: '' });
  const legenda = el('div', { class: 'legenda' },
    el('span', {}, el('i', { class: 'leg-linha', style: `background:${COR_A}` }), 'Visitas (páginas vistas)'),
    el('span', {}, el('i', { class: 'leg-linha', style: `background:${COR_B}` }), 'Visitantes únicos'));
  const rotuloX = (t) => {
    const d = new Date(t + (t.endsWith('Z') ? '' : 'Z'));
    return porHora ? `${String(d.getUTCHours()).padStart(2, '0')}h` : `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const rotuloLongo = (t) => {
    const d = new Date(t + (t.endsWith('Z') ? '' : 'Z'));
    const data = `${DIAS[d.getUTCDay()]}, ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    return porHora ? `${data}, ${String(d.getUTCHours()).padStart(2, '0')}h` : data;
  };
  const desenhar = () => {
    caixa.querySelector('svg')?.remove();
    const W = Math.max(320, caixa.clientWidth || 640), H = 240;
    const m = { t: 12, r: 12, b: 28, l: 44 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const maxV = Math.max(1, ...serie.map((p) => p.visitas));
    // eixo limpo: 4 passos redondos
    const passo = (() => { const bruto = maxV / 4; const p10 = 10 ** Math.floor(Math.log10(bruto)); return [1, 2, 2.5, 5, 10].map((f) => f * p10).find((f) => f >= bruto) || bruto; })();
    const topo = Math.max(passo * 4, 4);
    const x = (i) => m.l + (serie.length <= 1 ? iw / 2 : (i / (serie.length - 1)) * iw);
    const y = (v) => m.t + ih - (v / topo) * ih;
    const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Visitas e visitantes no período' });
    for (let v = 0; v <= topo; v += topo / 4) {
      g.append(svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: 'grade-linha' }));
      const t = svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'eixo' }); t.textContent = compacto(Math.round(v)); g.append(t);
    }
    const cada = Math.max(1, Math.ceil(serie.length / Math.floor(iw / 56)));
    serie.forEach((p, i) => {
      if (i % cada) return;
      const t = svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'eixo' }); t.textContent = rotuloX(p.t); g.append(t);
    });
    const caminho = (k) => serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
    g.append(svg('path', { d: `${caminho('visitas')}L${x(serie.length - 1)},${y(0)}L${x(0)},${y(0)}Z`, fill: COR_A, 'fill-opacity': '0.1' }));
    g.append(svg('path', { d: caminho('visitantes'), fill: 'none', stroke: COR_B, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    g.append(svg('path', { d: caminho('visitas'), fill: 'none', stroke: COR_A, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    // ponto final com rótulo do último valor
    const ult = serie.length - 1;
    if (ult >= 0) {
      g.append(svg('circle', { cx: x(ult), cy: y(serie[ult].visitas), r: 4, fill: COR_A, stroke: '#14120f', 'stroke-width': 2 }));
    }
    const mira = svg('line', { y1: m.t, y2: m.t + ih, class: 'mira', visibility: 'hidden' });
    const pa = svg('circle', { r: 4, fill: COR_A, stroke: '#14120f', 'stroke-width': 2, visibility: 'hidden' });
    const pb = svg('circle', { r: 4, fill: COR_B, stroke: '#14120f', 'stroke-width': 2, visibility: 'hidden' });
    const alvo = svg('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', tabindex: 0, class: 'grafico-alvo' });
    g.append(mira, pa, pb, alvo);
    const mostrar = (i) => {
      const p = serie[i];
      [mira].forEach((e) => { e.setAttribute('x1', x(i)); e.setAttribute('x2', x(i)); e.setAttribute('visibility', 'visible'); });
      pa.setAttribute('cx', x(i)); pa.setAttribute('cy', y(p.visitas)); pa.setAttribute('visibility', 'visible');
      pb.setAttribute('cx', x(i)); pb.setAttribute('cy', y(p.visitantes)); pb.setAttribute('visibility', 'visible');
      dica.replaceChildren(el('span', { class: 'dica-titulo', text: rotuloLongo(p.t) }),
        el('span', { class: 'dica-linha' }, el('i', { class: 'leg-linha', style: `background:${COR_A}` }), el('strong', { text: num(p.visitas) }), ' visitas'),
        el('span', { class: 'dica-linha' }, el('i', { class: 'leg-linha', style: `background:${COR_B}` }), el('strong', { text: num(p.visitantes) }), ' visitantes'));
      dica.hidden = false;
      const esq = Math.min(Math.max(x(i) - 80, 0), W - 170);
      dica.style.transform = `translate(${esq}px, 0)`;
    };
    const esconder = () => { [mira, pa, pb].forEach((e) => e.setAttribute('visibility', 'hidden')); dica.hidden = true; };
    let foco = ult;
    alvo.addEventListener('pointermove', (e) => {
      const r = g.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      foco = Math.max(0, Math.min(serie.length - 1, Math.round(((px - m.l) / iw) * (serie.length - 1))));
      mostrar(foco);
    });
    alvo.addEventListener('pointerleave', esconder);
    alvo.addEventListener('focus', () => mostrar(foco));
    alvo.addEventListener('blur', esconder);
    alvo.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') foco = Math.min(serie.length - 1, foco + 1); else if (e.key === 'ArrowLeft') foco = Math.max(0, foco - 1); else return;
      e.preventDefault(); mostrar(foco);
    });
    caixa.prepend(g);
  };
  caixa.append(dica);
  requestAnimationFrame(desenhar);
  new ResizeObserver(() => desenhar()).observe(caixa);
  const tabela = el('details', { class: 'ver-tabela' }, el('summary', { text: 'Ver em tabela' }),
    el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: porHora ? 'Hora' : 'Dia' }), el('th', { text: 'Visitas' }), el('th', { text: 'Visitantes' }))),
      el('tbody', {}, serie.map((p) => el('tr', {}, el('td', { text: rotuloLongo(p.t) }), el('td', { text: num(p.visitas) }), el('td', { text: num(p.visitantes) }))))));
  return el('div', {}, legenda, caixa, tabela);
}

// colunas simples (horas do dia, dias da semana)
function colunas(itens, rotulo, titulo) {
  const total = itens.reduce((s, i) => s + i.n, 0);
  if (!total) return vazio();
  const max = Math.max(...itens.map((i) => i.n)) || 1;
  const dica = el('div', { class: 'grafico-dica grafico-dica--fixa', hidden: '' });
  const lista = el('div', { class: 'colunas', role: 'list', 'aria-label': titulo });
  itens.forEach((i, k) => {
    const col = el('button', { class: 'coluna', type: 'button', role: 'listitem', 'aria-label': `${rotulo(i, true)}: ${num(i.n)} visitas` },
      el('span', { class: 'coluna-barra', style: `height:${Math.max(i.n ? 4 : 0, (i.n / max) * 100)}%` }));
    const ver = () => { dica.replaceChildren(el('span', { class: 'dica-titulo', text: rotulo(i, true) }), el('span', { class: 'dica-linha' }, el('strong', { text: num(i.n) }), ` visitas · ${pct((i.n / total) * 100)}`)); dica.hidden = false; };
    col.addEventListener('pointerenter', ver); col.addEventListener('focus', ver);
    col.addEventListener('pointerleave', () => { dica.hidden = true; }); col.addEventListener('blur', () => { dica.hidden = true; });
    lista.append(col);
  });
  const eixo = el('div', { class: 'colunas-eixo', 'aria-hidden': 'true' }, itens.map((i, k) => el('span', { text: itens.length > 12 && k % 3 ? '' : rotulo(i) })));
  const pico = itens.reduce((a, b) => (b.n > a.n ? b : a));
  return el('div', { class: 'colunas-caixa' }, el('p', { class: 'colunas-pico', text: `Pico: ${rotulo(pico, true)} (${pct((pico.n / total) * 100)} das visitas)` }), dica, lista, eixo);
}

function tabelaNoticias(lista, base) {
  if (!lista?.length) return vazio('Nenhuma notícia lida neste período.');
  const max = Math.max(...lista.map((n) => n.visitas)) || 1;
  const t = el('table', { class: 'tabela-est' },
    el('thead', {}, el('tr', {}, ['Notícia', 'Visitas', 'Visitantes', 'Tempo médio', 'Leram até o fim', 'Compart.'].map((h, i) => el('th', { text: h, class: i ? 'num' : null })))),
    el('tbody', {}, lista.map((n) => el('tr', {},
      el('td', {}, el('a', { href: `${base}noticia/${n.slug}/`, target: '_blank', rel: 'noopener', text: n.titulo }),
        el('span', { class: 'mini-trilho', 'aria-hidden': 'true' }, el('span', { style: `width:${(n.visitas / max) * 100}%` }))),
      el('td', { class: 'num', text: num(n.visitas) }), el('td', { class: 'num', text: num(n.visitantes) }),
      el('td', { class: 'num', text: tempo(n.tempo_medio) }), el('td', { class: 'num', text: pct(n.leram_ate_o_fim) }),
      el('td', { class: 'num', text: num(n.compartilhamentos) })))));
  return el('div', { class: 'tabela-rolagem' }, t);
}

function baixarCSV(d) {
  const linhas = [['notícia', 'endereço', 'visitas', 'visitantes', 'tempo médio (s)', 'leram até o fim (%)', 'compartilhamentos', 'cliques no episódio']]
    .concat((d.noticias || []).map((n) => [n.titulo, n.slug, n.visitas, n.visitantes, n.tempo_medio ?? '', n.leram_ate_o_fim ?? '', n.compartilhamentos, n.cliques_episodio]));
  const csv = linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })), download: `cowtalk-news-estatisticas-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
}

// ---------- tela ----------
let periodo = '30';
let relogio = null;

export async function telaEstatisticas(tela, { sb, toast, base, erroAmigavel }) {
  clearInterval(relogio);
  tela.replaceChildren(
    el('div', { class: 'adm-cabeca' },
      el('div', {}, el('h1', { text: 'Estatísticas' }), el('p', { class: 'est-sub', text: 'Contagem própria do site, sem cookies. Suas visitas como administrador não entram.' })),
      el('span', { class: 'agora', 'data-agora': '' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'Carregando…' }))),
    el('div', { class: 'filtros', role: 'group', 'aria-label': 'Período' },
      PERIODOS.map(([k, n]) => el('button', { class: 'chip', type: 'button', 'data-p': k, 'aria-pressed': String(periodo === k), text: n })),
      el('button', { class: 'btn btn--sutil est-csv', type: 'button', 'data-csv': '', text: 'Baixar planilha (CSV)' })),
    el('div', { class: 'est-corpo', 'data-corpo': '' }, el('p', { class: 'adm-vazio', text: 'Carregando estatísticas…' })));

  let dados = null;
  const corpo = tela.querySelector('[data-corpo]');

  async function agora() {
    if (!tela.isConnected || !tela.querySelector('[data-agora]')) { clearInterval(relogio); return; }
    const { data, error } = await sb.rpc('news_agora');
    const alvo = tela.querySelector('[data-agora] span');
    if (error || !alvo) return;
    const n = data.visitantes || 0;
    alvo.textContent = `${num(n)} ${n === 1 ? 'pessoa' : 'pessoas'} no site agora`;
    tela.querySelector('[data-agora]').title = (data.paginas || []).map((p) => `${pagina(p.k)}: ${p.n}`).join('\n') || 'Ninguém nos últimos 5 minutos';
    tela.querySelector('[data-agora]').toggleAttribute('data-ativo', n > 0);
  }
  agora();
  relogio = setInterval(agora, 30000);

  async function carregar() {
    corpo.setAttribute('data-carregando', '');
    const [ini, fim] = intervalo(periodo);
    const { data, error } = await sb.rpc('news_estatisticas', { inicio: ini.toISOString(), fim: fim.toISOString() });
    corpo.removeAttribute('data-carregando');
    if (error) { corpo.replaceChildren(el('p', { class: 'adm-vazio', text: erroAmigavel(error) })); return; }
    dados = data;
    desenhar(data, ini);
  }

  function desenhar(d, ini) {
    const r = d.resumo, a = d.anterior;
    const primeiro = d.primeiro_evento ? new Date(d.primeiro_evento) : null;
    const duracao = new Date(d.fim) - new Date(d.inicio);
    const comparavel = !!primeiro && primeiro <= new Date(ini.getTime() - duracao);
    const filhos = [];
    if (!primeiro) {
      filhos.push(el('p', { class: 'aviso', text: 'A contagem começou agora. As primeiras visitas aparecem aqui em poucos minutos (as suas, como administrador, não contam).' }));
    } else if (!r.visitas) {
      filhos.push(el('p', { class: 'aviso', text: `Nenhuma visita neste período. A contagem começou em ${primeiro.toLocaleDateString('pt-BR')}.` }));
    }
    filhos.push(el('div', { class: 'est-kpis' },
      kpi('Visitas', num(r.visitas), delta(r.visitas, a.visitas, comparavel), 'Páginas vistas. Cada página aberta conta uma vez.'),
      kpi('Visitantes únicos', num(r.visitantes), delta(r.visitantes, a.visitantes, comparavel), 'Aparelhos diferentes que abriram o site.'),
      kpi('Novos visitantes', num(r.novos), delta(r.novos, a.novos, comparavel), 'Primeira vez no site.'),
      kpi('Tempo médio de leitura', tempo(r.tempo_medio_noticia), delta(r.tempo_medio_noticia, a.tempo_medio, comparavel), 'Tempo com a notícia na tela e alguém mexendo nela.'),
      kpi('Leram até o fim', pct(r.leram_ate_o_fim), delta(r.leram_ate_o_fim, a.leram_ate_o_fim, comparavel), 'Quem chegou a pelo menos 90% do texto da notícia.'),
      kpi('Compartilhamentos', num(r.compartilhamentos), delta(r.compartilhamentos, a.compartilhamentos, comparavel), 'Cliques em WhatsApp, Copiar link e Compartilhar.')));
    filhos.push(el('div', { class: 'est-mini' },
      [['Sessões', num(r.sessoes)], ['Páginas por sessão', r.paginas_por_sessao ? String(r.paginas_por_sessao).replace('.', ',') : '—'],
        ['Saíram na 1ª página', pct(r.rejeicao)], ['Buscas', num(r.buscas)], ['Cliques em “Ouvir o episódio”', num(r.cliques_episodio)],
        ['Cliques na fonte', num(r.cliques_fonte)], ['Cliques no patrocinador', num(r.cliques_patrocinio)], ['Notícias publicadas', num(r.publicadas)]]
        .map(([k, v]) => el('div', {}, el('span', { text: k }), el('strong', { text: v })))));
    filhos.push(cartao('Visitas ao longo do tempo', d.por_hora ? 'Por hora, no horário de Brasília' : 'Por dia, no horário de Brasília', graficoLinhas(d.serie || [], d.por_hora)));
    filhos.push(el('div', { class: 'est-duas' },
      cartao('Horários de pico', 'Visitas por hora do dia', colunas(d.horas || [], (i, longo) => (longo ? `Das ${i.h}h às ${i.h + 1}h` : `${i.h}h`), 'Visitas por hora')),
      cartao('Dias da semana', 'Visitas por dia da semana', colunas(d.semana || [], (i, longo) => (longo ? DIAS_LONGOS[i.d] : DIAS[i.d]), 'Visitas por dia da semana'))));
    filhos.push(cartao('Notícias mais lidas', 'As 50 com mais visitas no período', tabelaNoticias(d.noticias, base)));
    const fid = d.fidelidade || {};
    filhos.push(el('div', { class: 'est-grade' },
      cartao('De onde vieram', 'Origem de cada visita que entrou no site. “Direto” inclui links abertos no WhatsApp e em outros apps que não informam a origem.',
        barras(d.origens, { extra: (i) => `${num(i.visitantes)} visitantes` })),
      cartao('Sites que trouxeram visitas', null, barras(d.sites)),
      cartao('Categorias mais lidas', null, barras(d.categorias, { rotulo: (i) => i.nome })),
      cartao('Por onde entraram', 'Primeira página de cada visita', barras(d.entradas, { rotulo: (i) => pagina(i.k) })),
      cartao('Páginas mais vistas', null, barras(d.paginas, { rotulo: (i) => pagina(i.k) })),
      cartao('Aparelhos', 'Visitantes únicos', barras(d.dispositivos)),
      cartao('Navegadores', 'Visitantes únicos', barras(d.navegadores)),
      cartao('Sistemas', 'Visitantes únicos', barras(d.sistemas)),
      cartao('Região aproximada', 'Pelo fuso horário do aparelho. Estados com o mesmo horário ficam juntos.', barras(d.fusos, { rotulo: (i) => regiao(i.k) })),
      cartao('Idioma do aparelho', null, barras(d.idiomas, { rotulo: (i) => idioma(i.k) })),
      cartao('Como compartilharam', null, barras(d.compartilhar)),
      cartao('O que buscaram', 'Termos digitados na busca do site', barras(d.buscas, { max: 15, extra: (i) => (i.sem_resultado ? `${num(i.sem_resultado)}× sem resultado` : '') })),
      cartao('Campanhas', 'Links com utm_campaign', barras(d.campanhas)),
      cartao('Fidelidade', 'Quem é novo e quem voltou',
        barras([{ k: 'Primeira vez no site', n: fid.novos || 0 }, { k: 'Já tinham vindo antes', n: fid.voltaram || 0 }].filter((i) => i.n)),
        el('p', { class: 'est-nota', text: `${num(fid.mais_de_um_dia || 0)} visitantes vieram em mais de um dia neste período.` }))));
    corpo.replaceChildren(...filhos);
  }

  tela.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
    periodo = b.dataset.p;
    tela.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    carregar();
  }));
  tela.querySelector('[data-csv]').addEventListener('click', () => { if (dados) baixarCSV(dados); else toast('Espere as estatísticas carregarem.'); });
  carregar();
}
