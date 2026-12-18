// Assistente do CowTalk News: busca no Google Notícias as manchetes sobre a pergunta do leitor.
// Roda como Supabase Edge Function (Deno). Usa o feed RSS público do Google Notícias: sem chave e sem custo.
const ORIGENS = (Deno.env.get('ORIGENS') ?? 'https://alveriano.github.io,http://localhost:4321').split(',');
const MAX_ITENS = 5;
const LIMITE_POR_IP = 30;           // buscas a cada 10 minutos, por instância da função
const JANELA_MS = 10 * 60 * 1000;
const CACHE_MS = 30 * 60 * 1000;    // a mesma pergunta não vai ao Google de novo por 30 minutos

const usos = new Map<string, number[]>();
function passouDoLimite(ip: string) {
  const agora = Date.now();
  const lista = (usos.get(ip) ?? []).filter((t) => agora - t < JANELA_MS);
  lista.push(agora);
  usos.set(ip, lista);
  if (usos.size > 5000) usos.clear();
  return lista.length > LIMITE_POR_IP;
}

type Item = { titulo: string; fonte: string; data: string; link: string };
const cache = new Map<string, { em: number; itens: Item[] }>();

const entidades: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const texto = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
    : entidades[e.toLowerCase()] ?? m)
  .replace(/<[^>]+>/g, '')
  .trim();
const tag = (bloco: string, nome: string) => texto(bloco.match(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`))?.[1] ?? '');

async function buscarGoogle(pergunta: string): Promise<Item[]> {
  const chave = pergunta.toLowerCase();
  const guardado = cache.get(chave);
  if (guardado && Date.now() - guardado.em < CACHE_MS) return guardado.itens;

  // mantém a busca no assunto do site: acrescenta "leite" quando a pergunta não fala de leite ou gado
  const doSetor = /leit|lact|latic|vaca|gado|bovin|pecu|ordenh|queij/i.test(pergunta);
  const q = `${pergunta}${doSetor ? '' : ' leite'} when:30d`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
  // o Google às vezes recusa (429) pedidos vindos de servidores compartilhados: tenta de novo com pausa
  let r: Response | null = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    if (tentativa) await new Promise((ok) => setTimeout(ok, 700 * tentativa));
    r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CowTalkNews/1.0)', Accept: 'application/rss+xml' } });
    if (r.ok || (r.status !== 429 && r.status < 500)) break;
    await r.body?.cancel();
  }
  if (!r?.ok) throw new Error(`Google ${r?.status}`);
  const xml = await r.text();

  const itens = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, b]) => {
    const fonte = tag(b, 'source');
    let titulo = tag(b, 'title');
    if (fonte && titulo.endsWith(` - ${fonte}`)) titulo = titulo.slice(0, -(fonte.length + 3));
    const quando = new Date(tag(b, 'pubDate'));
    return { titulo, fonte, data: isNaN(+quando) ? '' : quando.toISOString(), link: tag(b, 'link') };
  }).filter((i) => i.titulo && /^https:\/\//.test(i.link))
    .sort((a, b) => (b.data > a.data ? 1 : -1))
    .slice(0, MAX_ITENS);

  cache.set(chave, { em: Date.now(), itens });
  if (cache.size > 500) cache.clear();
  return itens;
}

function cors(origem: string | null) {
  const ok = origem && ORIGENS.includes(origem) ? origem : ORIGENS[0];
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
    Vary: 'Origin',
  };
}

Deno.serve(async (req) => {
  const cab = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cab });
  const json = (obj: unknown, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { ...cab, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return json({ erro: 'Método não aceito' }, 405);

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'desconhecido';
  if (passouDoLimite(ip)) return json({ erro: 'Muitas buscas seguidas. Espere alguns minutos.' }, 429);

  let pergunta = '';
  try { pergunta = String((await req.json())?.q ?? '').replace(/\s+/g, ' ').trim().slice(0, 200); } catch { /* corpo inválido */ }
  if (pergunta.length < 2) return json({ erro: 'Pergunta vazia.' }, 400);

  try {
    return json({ itens: await buscarGoogle(pergunta) });
  } catch (e) {
    console.error('busca google:', e);
    return json({ erro: 'Não consegui buscar no Google agora.' }, 502);
  }
});
