// CowTalk News — contagem de visitas própria (sem cookies, sem IP, sem empresas de fora).
// Cada navegador recebe um código aleatório guardado no próprio aparelho. Nada identifica a pessoa.
import { SUPABASE_URL, SUPABASE_KEY, BASE, SITE_URL } from './config.js';

const ARMAZEM = (() => { try { localStorage.setItem('cn-t', '1'); localStorage.removeItem('cn-t'); return localStorage; } catch { return null; } })();
const UA = navigator.userAgent || '';
const ROBO = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|pingdom|monitor/i;

function ativo() {
  if (!ARMAZEM) return false;
  if (ARMAZEM.getItem('cn-admin') === '1') return false; // quem administra não conta
  if (navigator.webdriver || ROBO.test(UA)) return false;
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return false;
  const host = new URL(SITE_URL).host;
  return location.host === host || ARMAZEM.getItem('cn-teste') === '1';
}
const LIGADO = ativo();

const id = () => (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24);

let visitante = '', sessao = '', novo = false, entrada = false;
if (LIGADO) {
  visitante = ARMAZEM.getItem('cn-v') || '';
  if (!/^[a-z0-9]{8,40}$/.test(visitante)) { visitante = id(); novo = true; ARMAZEM.setItem('cn-v', visitante); }
  // sessão: termina depois de 30 minutos sem nenhuma página aberta
  let s = null;
  try { s = JSON.parse(ARMAZEM.getItem('cn-s') || 'null'); } catch {}
  if (!s || !/^[a-z0-9]{8,40}$/.test(s.id) || Date.now() - s.ultimo > 30 * 60 * 1000) { s = { id: id() }; entrada = true; }
  s.ultimo = Date.now();
  ARMAZEM.setItem('cn-s', JSON.stringify(s));
  sessao = s.id;
}
const pv = id();

function caminho() {
  const p = location.pathname;
  return p.startsWith(BASE) ? '/' + p.slice(BASE.length) : p;
}
function slugDaPagina() {
  const m = caminho().match(/^\/noticia\/([a-z0-9-]+)\/?$/);
  return m ? m[1] : '';
}

function origem() {
  const utm = new URLSearchParams(location.search).get('utm_source') || '';
  const porUtm = { whatsapp: 'WhatsApp', wa: 'WhatsApp', instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook', youtube: 'YouTube', spotify: 'Spotify', link: 'Link copiado', compartilhar: 'Compartilhado', email: 'E-mail', newsletter: 'E-mail' };
  let ref = '';
  try { ref = document.referrer ? new URL(document.referrer).host.replace(/^www\./, '') : ''; } catch {}
  if (ref === location.host) ref = '';
  if (utm) return { origem: porUtm[utm.toLowerCase()] || utm.slice(0, 40), ref };
  if (/Instagram/.test(UA)) return { origem: 'Instagram', ref };
  if (/FBAN|FBAV|FB_IAB/.test(UA)) return { origem: 'Facebook', ref };
  const regras = [
    [/(^|\.)google\./, 'Google'], [/bing\.com$/, 'Bing'], [/duckduckgo\.com$/, 'DuckDuckGo'], [/yahoo\./, 'Yahoo'],
    [/instagram\.com$/, 'Instagram'], [/facebook\.com$|fb\.me$/, 'Facebook'], [/whatsapp\.com$|wa\.me$|l\.wl\.co$/, 'WhatsApp'],
    [/youtube\.com$|youtu\.be$/, 'YouTube'], [/^t\.co$|twitter\.com$|x\.com$/, 'X (Twitter)'], [/linkedin\.com$|lnkd\.in$/, 'LinkedIn'],
    [/spotify\.com$/, 'Spotify'], [/t\.me$|telegram/, 'Telegram'], [/threads\.net$/, 'Threads'], [/tiktok\.com$/, 'TikTok'],
    [/mail\.|outlook\.|gmail/, 'E-mail'],
  ];
  if (!ref) return { origem: 'Direto', ref };
  for (const [re, nome] of regras) if (re.test(ref)) return { origem: nome, ref };
  return { origem: 'Outros sites', ref };
}

function aparelho() {
  const dispositivo = /iPad|Tablet/i.test(UA) || (/Android/i.test(UA) && !/Mobile/i.test(UA)) ? 'Tablet'
    : /Mobi|iPhone|iPod|Android/i.test(UA) ? 'Celular' : 'Computador';
  const navegador = /Instagram/.test(UA) ? 'Instagram' : /FBAN|FBAV/.test(UA) ? 'Facebook' : /SamsungBrowser/.test(UA) ? 'Samsung Internet'
    : /Edg\//.test(UA) ? 'Edge' : /OPR\/|Opera/.test(UA) ? 'Opera' : /CriOS|Chrome\//.test(UA) ? 'Chrome'
    : /FxiOS|Firefox\//.test(UA) ? 'Firefox' : /Safari\//.test(UA) ? 'Safari' : 'Outro';
  const sistema = /iPhone|iPad|iPod/.test(UA) ? 'iOS' : /Android/.test(UA) ? 'Android' : /Windows/.test(UA) ? 'Windows'
    : /Mac OS X/.test(UA) ? 'macOS' : /CrOS/.test(UA) ? 'ChromeOS' : /Linux/.test(UA) ? 'Linux' : 'Outro';
  return { dispositivo, navegador, sistema };
}

function enviar(dados) {
  if (!LIGADO) return;
  const corpo = JSON.stringify({ e: { pv, visitante, sessao, caminho: caminho(), slug: slugDaPagina(), ...dados } });
  try {
    fetch(`${SUPABASE_URL}/rest/v1/rpc/news_registrar`, {
      method: 'POST', keepalive: true, headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: corpo,
    }).catch(() => {});
  } catch { /* estatística nunca quebra o site */ }
}

// ---------- tempo de leitura e quanto do texto a pessoa viu ----------
let segundos = 0, ultimoGesto = Date.now(), rolagem = 0, ultimoEnvio = -1;
function medirRolagem() {
  const alvo = document.querySelector('.artigo .prosa');
  let pct;
  if (alvo) {
    const r = alvo.getBoundingClientRect();
    pct = r.height > 0 ? ((innerHeight - r.top) / r.height) * 100 : 100;
  } else {
    const total = document.documentElement.scrollHeight - innerHeight;
    pct = total > 0 ? (scrollY / total) * 100 : 100;
  }
  rolagem = Math.max(rolagem, Math.min(100, Math.max(0, Math.round(pct))));
}
function enviarLeitura() {
  if (segundos === ultimoEnvio || segundos < 1) return;
  ultimoEnvio = segundos;
  enviar({ tipo: 'leitura', valor: segundos, rolagem });
}

export function registrarVisita() {
  if (!LIGADO) return;
  const o = origem();
  const utm = new URLSearchParams(location.search);
  enviar({
    tipo: 'visita', novo, entrada, origem: entrada ? o.origem : 'Interno', ref_host: entrada ? o.ref : '',
    campanha: [utm.get('utm_campaign'), utm.get('utm_medium')].filter(Boolean).join(' · ').slice(0, 80),
    ...aparelho(), idioma: (navigator.language || '').slice(0, 20),
    fuso: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })(),
    valor: Math.round(screen.width || 0),
  });
  novo = false;

  const gesto = () => { ultimoGesto = Date.now(); };
  ['scroll', 'pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, gesto, { passive: true }));
  addEventListener('scroll', medirRolagem, { passive: true });
  medirRolagem();
  // conta só o tempo com a página na tela e alguém mexendo nela no último minuto
  setInterval(() => {
    if (document.visibilityState === 'visible' && Date.now() - ultimoGesto < 60000) segundos += 5;
  }, 5000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviarLeitura(); });
  addEventListener('pagehide', enviarLeitura);

  // cliques que interessam
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-ev]');
    if (!a) return;
    const [tipo, detalhe = ''] = a.dataset.ev.split(':');
    enviar({ tipo, detalhe });
  });
}

const buscasEnviadas = new Set();
export function registrarBusca(termo, resultados) {
  const t = String(termo || '').trim().toLowerCase().slice(0, 120);
  if (t.length < 3 || buscasEnviadas.has(t)) return;
  buscasEnviadas.add(t);
  enviar({ tipo: 'busca', detalhe: t, valor: resultados });
}
