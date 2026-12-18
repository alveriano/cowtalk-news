// Assistente com IA: botão flutuante e painel de conversa sobre as notícias do site.
import { SUPABASE_URL, SUPABASE_KEY, BASE } from './config.js';
import { esc } from './render.js';

const ENDERECO = `${SUPABASE_URL}/functions/v1/assistente`;
const GUARDA = 'cn-assistente';
const SUGESTOES = [
  'Como está o preço do leite?',
  'Quais as principais notícias da semana?',
  'O que saiu sobre sanidade do rebanho?',
];

let conversa = [];
try { conversa = JSON.parse(sessionStorage.getItem(GUARDA) || '[]'); } catch { conversa = []; }
const guardar = () => { try { sessionStorage.setItem(GUARDA, JSON.stringify(conversa.slice(-20))); } catch { /* sem armazenamento */ } };

// Markdown mínimo e seguro: escapa tudo, depois liga **negrito**, [texto](link) e quebras de linha.
function formatar(txt) {
  return esc(txt)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, url) => {
      const interno = url.includes(location.host) || url.includes(BASE);
      return `<a href="${url}"${interno ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`;
    })
    .replace(/\n/g, '<br>');
}

function montar() {
  const botao = document.createElement('button');
  botao.className = 'ia-botao';
  botao.type = 'button';
  botao.setAttribute('aria-haspopup', 'dialog');
  botao.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 6a1.3 1.3 0 1 0 0 2.6A1.3 1.3 0 0 0 7 10Zm5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/></svg><span>Pergunte ao CowTalk</span>';

  const painel = document.createElement('dialog');
  painel.className = 'ia-painel';
  painel.setAttribute('aria-label', 'Assistente do CowTalk News');
  painel.innerHTML = `
    <header class="ia-topo">
      <div><strong>Assistente CowTalk</strong><small>Respostas com IA a partir das notícias do site</small></div>
      <button type="button" class="ia-fechar" aria-label="Fechar">✕</button>
    </header>
    <div class="ia-msgs" aria-live="polite"></div>
    <form class="ia-form">
      <textarea name="p" rows="1" maxlength="1200" placeholder="Pergunte sobre as notícias do leite" aria-label="Sua pergunta" required></textarea>
      <button type="submit" class="ia-enviar" aria-label="Enviar">➤</button>
    </form>
    <p class="ia-aviso">A IA pode errar. Confira na notícia original.</p>`;

  document.body.append(botao, painel);
  const msgs = painel.querySelector('.ia-msgs');
  const form = painel.querySelector('.ia-form');
  const campo = form.elements.p;
  const enviarBtn = form.querySelector('.ia-enviar');
  let ocupado = false;

  const balao = (role, html) => {
    const el = document.createElement('div');
    el.className = `ia-msg ia-msg--${role}`;
    el.innerHTML = html;
    msgs.append(el);
    msgs.scrollTop = msgs.scrollHeight;
    return el;
  };

  function desenhar() {
    msgs.innerHTML = '';
    if (!conversa.length) {
      balao('assistant', 'Olá! Pergunte sobre mercado, preços, sanidade, genética ou os episódios do CowTalk. Respondo com base nas notícias publicadas aqui.');
      const sug = document.createElement('div');
      sug.className = 'ia-sugestoes';
      sug.innerHTML = SUGESTOES.map((s) => `<button type="button">${esc(s)}</button>`).join('');
      sug.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) perguntar(b.textContent); });
      msgs.append(sug);
    }
    for (const m of conversa) balao(m.role, m.role === 'user' ? esc(m.content) : formatar(m.content));
  }

  async function perguntar(texto) {
    texto = texto.trim();
    if (!texto || ocupado) return;
    ocupado = true;
    enviarBtn.disabled = true;
    msgs.querySelector('.ia-sugestoes')?.remove();
    conversa.push({ role: 'user', content: texto });
    balao('user', esc(texto));
    campo.value = '';
    ajustar();
    const resp = balao('assistant', '<span class="ia-digitando" aria-label="Escrevendo"><i></i><i></i><i></i></span>');
    let acumulado = '';
    let erro = '';
    try {
      const r = await fetch(ENDERECO, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
        body: JSON.stringify({ mensagens: conversa }),
      });
      if (!r.ok || !r.body) {
        erro = (await r.json().catch(() => null))?.erro || 'O assistente não respondeu. Tente de novo.';
      } else {
        const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let resto = '';
        for (;;) {
          const { value, done } = await leitor.read();
          if (done) break;
          resto += value;
          const partes = resto.split('\n\n');
          resto = partes.pop();
          for (const p of partes) {
            if (!p.startsWith('data: ')) continue;
            const ev = JSON.parse(p.slice(6));
            if (ev.t) { acumulado += ev.t; resp.innerHTML = formatar(acumulado); msgs.scrollTop = msgs.scrollHeight; }
            if (ev.erro) erro = ev.erro;
          }
        }
      }
    } catch {
      erro = 'Sem conexão com o assistente. Verifique a internet e tente de novo.';
    }
    if (acumulado) conversa.push({ role: 'assistant', content: acumulado });
    else conversa.pop(); // pergunta sem resposta não entra no histórico
    if (erro) { resp.classList.add('ia-msg--erro'); resp.innerHTML = (acumulado ? formatar(acumulado) + '<br><br>' : '') + esc(erro); }
    guardar();
    ocupado = false;
    enviarBtn.disabled = false;
    campo.focus();
  }

  function ajustar() { campo.style.height = 'auto'; campo.style.height = `${Math.min(campo.scrollHeight, 120)}px`; }
  campo.addEventListener('input', ajustar);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); perguntar(campo.value); });
  painel.querySelector('.ia-fechar').addEventListener('click', () => painel.close());
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') painel.close(); });
  painel.addEventListener('close', () => { botao.hidden = false; botao.focus(); });
  botao.addEventListener('click', () => {
    desenhar();
    botao.hidden = true;
    painel.show();
    campo.focus();
  });
}

export function iniciarAssistente() {
  if (document.body.dataset.pagina === 'admin') return;
  montar();
}
