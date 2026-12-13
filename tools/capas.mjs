// Gera capas tipográficas (webp) com o Chrome headless.
// Uso: node tools/capas.mjs <pasta-temporária>   (gera as capas iniciais, o og e o favicon)
// No código: import { gerarCapa } from './capas.mjs'
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
const PRINCIPAL = process.argv[1] === fileURLToPath(import.meta.url);
const TMP = PRINCIPAL && process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'capas-'));
const PROJETO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RAIZ = join(PROJETO, 'site');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const fontes = `@font-face{font-family:F;src:url(file://${RAIZ}/assets/fonts/fraunces-latin-full-normal.woff2)}
@font-face{font-family:I;src:url(file://${RAIZ}/assets/fonts/inter-latin-wght-normal.woff2)}`;
const base = (w, h, corpo) => `<!doctype html><html><head><meta charset="utf-8"><style>${fontes}
*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden}
body{background:#0b0a09;color:#f3ebdd;font-family:I;position:relative}
.g{position:absolute;inset:0;background:radial-gradient(70% 90% at 85% 10%,rgba(217,168,92,.28),transparent 60%),radial-gradient(60% 70% at 0% 100%,rgba(217,168,92,.10),transparent 60%)}
.grao{position:absolute;inset:0;opacity:.07;background-image:repeating-linear-gradient(0deg,#fff 0 1px,transparent 1px 3px)}
</style></head><body><div class="g"></div><div class="grao"></div>${corpo}</body></html>`;
const capa = ({ rot, num, txt }) => base(1600, 900, `
<div style="position:absolute;left:110px;top:100px;font:600 30px I;letter-spacing:.18em;text-transform:uppercase;color:#D9A85C">${rot}</div>
<div style="position:absolute;left:100px;top:210px;font:600 ${num.length > 8 ? 190 : 250}px/1 F;letter-spacing:-.03em;color:#D9A85C;font-variation-settings:'opsz' 144">${num}</div>
<div style="position:absolute;left:110px;bottom:110px;width:1150px;font:500 54px/1.2 F;color:#f3ebdd">${txt}</div>
<img src="file://${RAIZ}/img/logo-cowtalk.png" style="position:absolute;right:100px;bottom:100px;height:70px;opacity:.9">`);
const tiro = (nome, html, w, h) => {
  const arq = join(TMP, nome + '.html'); writeFileSync(arq, html);
  const png = join(TMP, nome + '.png');
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--window-size=${w},${h}`, '--virtual-time-budget=3000', `--screenshot=${png}`, 'file://' + arq], { stdio: 'ignore' });
  return png;
};
export function gerarCapa(nome, c) {
  const png = tiro(nome, capa(c), 1600, 900);
  const saida = join(RAIZ, 'img/posts', `${nome}.webp`);
  execFileSync('cwebp', ['-quiet', '-q', '82', png, '-o', saida]);
  return `img/posts/${nome}.webp`;
}
if (PRINCIPAL) {
const capas = {
  'capa-preco-leite': { rot: 'Cepea · outubro de 2026', num: 'R$ 2,62', txt: 'por litro: o leite ao produtor caiu pelo segundo mês seguido' },
  'capa-importacoes': { rot: 'Secex · início de dezembro', num: '+112,9%', txt: 'no volume diário de leite e derivados importados' },
  'capa-preco-minimo': { rot: 'Câmara dos Deputados', num: 'PL 913', txt: 'Preço mínimo do leite avança, agora ligado ao custo de produção' },
  'capa-qualidade': { rot: 'Cepea · laticínios', num: '75,8%', txt: 'dos laticínios ouvidos põem a qualidade acima do volume' },
  'capa-ms': { rot: 'Famasul · Mato Grosso do Sul', num: '+27,5%', txt: 'no preço do leite em um ano, mas a captação caiu 4,5%' },
};
for (const [nome, c] of Object.entries(capas)) gerarCapa(nome, c);
// imagem de compartilhamento
const og = tiro('og', base(1200, 630, `
<img src="file://${RAIZ}/img/logo-cowtalk.png" style="position:absolute;left:90px;top:90px;height:80px">
<div style="position:absolute;left:84px;top:230px;font:600 150px/1 F;letter-spacing:-.03em;color:#f3ebdd">CowTalk <span style="color:#D9A85C;font-style:italic">News</span></div>
<div style="position:absolute;left:90px;bottom:100px;font:500 40px I;color:#c9bfae">Notícias diárias da pecuária leiteira</div>`), 1200, 630);
execFileSync('cp', [og, join(RAIZ, 'img/og-cowtalk-news.png')]);
// favicon
const fav = tiro('fav', `<!doctype html><html><head><style>${fontes}*{margin:0}html,body{width:512px;height:512px;background:transparent}
div{width:512px;height:512px;border-radius:112px;background:#0b0a09;display:grid;place-items:center;font:600 330px/1 F;color:#D9A85C;padding-bottom:30px;box-sizing:border-box}</style></head><body><div>C</div></body></html>`, 512, 512);
execFileSync('sips', ['-z', '180', '180', fav, '--out', join(RAIZ, 'img/favicon.png')], { stdio: 'ignore' });
console.log('capas prontas');
}
