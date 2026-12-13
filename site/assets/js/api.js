// Leitura pública do Supabase (REST). Funciona no navegador e no Node (build).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const CAMPOS = 'id,slug,titulo,resumo,categoria,tipo,imagem_url,imagem_alt,imagem_credito,autor,destaque,publicado_em,episodio_url';

async function rest(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

export const DEFAULT_CONFIG = {
  nome: 'CowTalk News',
  slogan: 'Notícias diárias da pecuária leiteira',
  descricao: 'Notícias diárias sobre o leite: mercado, produção, sanidade, genética e as conversas do CowTalk Podcast.',
  sobre: '',
  logo_url: 'img/logo-cowtalk.png',
  cor: '#D9A85C',
  instagram: '',
  youtube: '',
  spotify: '',
  whatsapp: '',
  email: '',
  rodape: 'CowTalk News é o portal de notícias do CowTalk Podcast.',
  indicadores: [],
  patrocinio: {
    ativo: true,
    marca: 'Cowmed',
    titulo: 'Monitore seu rebanho 100% do tempo',
    texto: 'Coleiras inteligentes que avisam o cio na hora certa de inseminar e mostram alterações de saúde antes dos sintomas.',
    botao: 'Conheça a Cowmed',
    link: 'https://www.cowmed.com.br/?utm_source=cowtalk-news&utm_medium=faixa',
    logo_url: 'img/patrocinio-cowmed.webp',
  },
};

export async function getConfig() {
  const [linha] = await rest('news_config?id=eq.1&select=dados');
  return { ...DEFAULT_CONFIG, ...(linha?.dados || {}) };
}

export const getCats = () => rest('news_categorias?select=slug,nome,ordem&order=ordem.asc,nome.asc');

export function getPosts({ limit = 12, offset = 0, categoria, tipo, destaque, excluir, depoisDe, q, completo } = {}) {
  const p = new URLSearchParams();
  p.set('select', completo ? '*' : CAMPOS);
  p.set('order', 'publicado_em.desc,id.desc');
  p.set('limit', String(limit));
  if (offset) p.set('offset', String(offset));
  if (categoria) p.set('categoria', `eq.${categoria}`);
  if (tipo) p.set('tipo', `eq.${tipo}`);
  if (destaque) p.set('destaque', 'is.true');
  if (excluir?.length) p.set('id', `not.in.(${excluir.join(',')})`);
  if (depoisDe) p.set('publicado_em', `gt.${depoisDe}`);
  if (q) {
    const termo = q.replace(/[(),*%]/g, ' ').trim().slice(0, 60);
    if (termo) p.set('or', `(titulo.ilike.*${termo}*,resumo.ilike.*${termo}*)`);
  }
  return rest(`news_posts?${p}`);
}

export async function getPost(slug) {
  const [post] = await rest(`news_posts?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`);
  return post || null;
}
