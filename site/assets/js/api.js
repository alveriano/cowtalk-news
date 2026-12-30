// Leitura pública do Supabase (REST). Funciona no navegador e no Node (build).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const CAMPOS = 'id,slug,titulo,resumo,categoria,tipo,imagem_url,imagem_alt,imagem_credito,autor,destaque,publicado_em,episodio_url,quadro,fonte_nome,fonte_url';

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
  // valor de referência dos Conseleites, com link para a notícia de cada um; a linha some sozinha depois de "ate", para não mostrar preço velho
  conseleites: { periodo: 'projeção de dezembro, por litro', curto: 'proj. dez.', ate: '2027-02-10', itens: [
    { uf: 'PR', valor: 'R$ 2,3397', slug: 'conseleite-pr-leite-novembro-dezembro-2026' },
    { uf: 'SC', valor: 'R$ 2,4355', slug: 'conseleite-sc-leite-dezembro-2026-projecao' },
    { uf: 'RS', valor: 'R$ 2,2815', slug: 'conseleite-rs-leite-dezembro-2026' },
    { uf: 'MG', valor: 'R$ 2,7143', slug: 'conseleite-mg-leite-dezembro-2026' },
  ] },
  // quadros do CowTalk (o filtro da página de episódios mostra só os que têm episódio)
  quadros: [
    { slug: 'podcast', nome: 'CowTalk Podcast' },
    { slug: 'science', nome: 'CowTalk Science' },
    { slug: 'agroleite', nome: 'Agroleite 2026' },
    { slug: 'rumencast', nome: 'RumenCast' },
    { slug: 'qualy-calf', nome: 'Qualy&Calf' },
    { slug: 'cowmedcast', nome: 'CowmedCast' },
  ],
  patrocinio: {
    ativo: true,
    marca: 'Cowmed',
    titulo: 'Monitore seu rebanho 100% do tempo',
    texto: 'Coleiras inteligentes que avisam o cio na hora certa de inseminar e mostram alterações de saúde antes dos sintomas.',
    botao: 'Conheça a Cowmed',
    link: 'https://www.cowmed.com.br/?utm_source=cowtalk-news&utm_medium=faixa',
    logo_url: 'img/patrocinio-cowmed.webp',
    // mensagens que passam na faixa do topo, uma de cada vez
    takes: [
      { titulo: 'Monitore seu rebanho 100% do tempo', texto: 'Coleiras inteligentes acompanham cada vaca, dia e noite, e transformam o comportamento em alertas no celular.', imagem: 'img/patrocinio/cowmed-1-coleiras.webp' },
      { titulo: 'O cio na melhor hora de inseminar', texto: 'O alerta chega no momento certo, inclusive quando o cio acontece de madrugada.', imagem: 'img/patrocinio/cowmed-2-cio.webp' },
      { titulo: 'Saúde antes dos sintomas', texto: 'Detecção precoce de doenças, com os alertas classificados em 4 níveis.', imagem: 'img/patrocinio/cowmed-3-saude.webp' },
      { titulo: 'Nutrição na medida certa', texto: 'Saiba quantas vezes cada lote se alimenta e ajuste a dieta com mais precisão.', imagem: 'img/patrocinio/cowmed-4-nutricao.webp' },
      { titulo: 'Mais de 1.400 fazendas conectadas', texto: 'Mais de 1 milhão de vacas monitoradas com tecnologia 100% brasileira, há 16 anos.', imagem: 'img/patrocinio/cowmed-5-fazendas.webp' },
    ],
  },
  // outros patrocinadores: a faixa alterna as marcas a cada página aberta
  // textos tirados do site oficial da DeLaval Brasil (delaval.com/pt-br), dezembro de 2026
  patrocinios_extra: [
    {
      ativo: true,
      marca: 'DeLaval',
      // o topo é exclusivo da Cowmed; a DeLaval aparece no meio da página inicial e, em rodízio, no fim das notícias
      lugares: ['meio', 'artigo'],
      titulo: 'Ordenha robotizada DeLaval VMS™ V300',
      texto: 'Cada vaca ordenhada de acordo com a sua necessidade, com menos horas de trabalho por litro de leite.',
      botao: 'Conheça a DeLaval',
      link: 'https://www.delaval.com/pt-br/?utm_source=cowtalk-news&utm_medium=faixa',
      logo_url: 'img/patrocinio-delaval.svg',
      takes: [
        { titulo: 'Ordenha robotizada DeLaval VMS™ V300', texto: 'Cada vaca ordenhada de acordo com a sua necessidade, com menos horas de trabalho por litro de leite.', imagem: 'img/patrocinio/delaval-1-vms.webp' },
        { titulo: 'Prenhez e cio durante a ordenha', texto: 'O VMS™ V310 com DeLaval RePro™ faz análise de prenhez e detecta o cio enquanto a vaca é ordenhada.', imagem: 'img/patrocinio/delaval-2-repro.webp' },
        { titulo: 'Ordenha rotatória DeLaval Série E', texto: 'Mais fluxo de vacas e menos tempo de operação em cada ordenha.', imagem: 'img/patrocinio/delaval-3-rotatoria.webp' },
        { titulo: 'A fazenda inteira no DeLaval Plus', texto: 'Rebanho, ordenha e equipamentos numa só plataforma online, de qualquer lugar e em qualquer dispositivo.', imagem: 'img/patrocinio/delaval-4-plus.webp' },
        { titulo: 'Desenvolvido com os produtores', texto: 'Tecnologia para ordenha, alimentação, bem-estar animal e gestão da fazenda leiteira.', imagem: 'img/patrocinio/delaval-5-produtores.webp' },
      ],
    },
  ],
};

// indicadores conferidos em 30/12/2026: entram só enquanto o banco ainda tiver os de outubro; o que for salvo no painel depois disso vale
const INDICADORES_DEZ = [
  { rotulo: 'Leite ao produtor · Média Brasil', valor: 'R$ 2,62/L', variacao: '5,3% no mês', tendencia: 'baixa', fonte: 'Cepea · out/26 (real), o mais recente' },
  { rotulo: 'Leite spot · Média Brasil', valor: 'R$ 2,49/L', variacao: '2,6% na quinzena', tendencia: 'alta', fonte: 'Conab · 2ª quinzena de dez/26' },
  { rotulo: 'Importação de lácteos', valor: '225,4 mi L', variacao: '16,1% no mês', tendencia: 'baixa', fonte: 'Cepea · nov/26, equivalente-leite' },
  { rotulo: 'Custo da fazenda (COE)', valor: '+0,52%', variacao: '', tendencia: 'estavel', fonte: 'Cepea · nov/26 sobre outubro' },
];
export function montarConfig(dados) {
  const c = { ...DEFAULT_CONFIG, ...(dados || {}), conseleites: DEFAULT_CONFIG.conseleites };
  const velhos = ['R$ 2,62/L', 'R$ 2,80/L', '268,7 mi L', '-0,04%'];
  if (c.indicadores?.length === 4 && c.indicadores.every((i, n) => i.valor === velhos[n])) c.indicadores = INDICADORES_DEZ;
  return c;
}

export async function getConfig() {
  const [linha] = await rest('news_config?id=eq.1&select=dados');
  return montarConfig(linha?.dados);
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
