# CowTalk News

Portal de notícias diárias da pecuária leiteira, do CowTalk Podcast.

- **Site:** https://alveriano.github.io/cowtalk-news/
- **Painel do administrador:** https://alveriano.github.io/cowtalk-news/admin/

## Como funciona

- O conteúdo (notícias, categorias, indicadores e configurações) fica no **Supabase**.
- O **painel** (`/admin/`) grava direto no Supabase: imagem de capa, título, descrição, texto, categoria, fonte, destaque, rascunho/agendamento.
- O **GitHub Actions** gera o site estático a cada 10 minutos (`build.mjs`) e publica no **GitHub Pages**. Assim cada notícia tem página própria para o Google e para a prévia do WhatsApp.
- Uma notícia publicada aparece na hora no site (aviso “notícias novas” e página gerada no navegador); a página completa fica pronta no próximo ciclo.

## Primeira configuração

1. No Supabase (SQL Editor), rode `supabase.sql`.
2. Adicione o e-mail de quem vai administrar:
   ```sql
   insert into public.news_admins (email) values ('email@exemplo.com');
   ```
3. A pessoa entra em `/admin/`, clica em **Criar conta** com esse e-mail, confirma pelo e-mail e entra.

Enquanto as tabelas não existem, o build usa `tools/conteudo.json` (conteúdo inicial).

## Assistente com IA

Botão **Pergunte ao CowTalk** em todas as páginas do site. O leitor pergunta e o Claude responde com base nas notícias publicadas, com link para cada uma.

- Código do servidor: `supabase/functions/assistente/index.ts` (Supabase Edge Function). A chave da Anthropic fica só nos segredos do Supabase, nunca no site.
- Código do site: `site/assets/js/assistente.js` e o bloco “Assistente com IA” em `site.css`.
- Contexto enviado ao Claude: as 30 publicações mais recentes com texto completo e as 150 anteriores só com título, resumo e link. Atualiza a cada 5 minutos.
- Limites: 20 perguntas a cada 10 minutos por IP, 1.200 caracteres por pergunta, 12 mensagens de histórico.

Para ativar (uma vez, no Mac, com a [CLI do Supabase](https://supabase.com/docs/guides/cli)):

```bash
supabase login
supabase link --project-ref ekkxiwasmwhhotblbvpi
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy assistente --no-verify-jwt
```

A chave da Anthropic se cria em platform.claude.com → API Keys. Defina lá um limite de gasto mensal.

## Comandos

```bash
npm run build                                  # gera dist/ a partir do Supabase
CONTEUDO=tools/conteudo.json node build.mjs    # gera a partir do arquivo local
node tools/servidor.mjs                        # http://localhost:4321/cowtalk-news/
node tools/capas.mjs /tmp/capas                # gera capas, imagem de compartilhamento e favicon
node tools/publicar.mjs tools/conteudo.json    # publica pelo robô (token em ~/.config/matrix-code/news-token)
```

O token do robô fica só no Mac. Ele nunca vai para o GitHub.

## Estrutura

- `site/`: páginas, estilos, scripts e imagens
- `site/assets/js/render.js`: gera o HTML (usado no build e no navegador)
- `site/assets/js/admin.js`: painel do administrador
- `build.mjs`: gerador do site estático
- `supabase.sql`: tabelas, regras de acesso, armazenamento de imagens e funções do robô
