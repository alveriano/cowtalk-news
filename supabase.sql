-- CowTalk News: notícias, categorias, configurações do site e administradores.
-- Cole tudo no Supabase em SQL Editor > New query > Run. Pode rodar de novo sem perder dados.

-- ADMINISTRADORES (por e-mail; o login é o do Supabase Auth deste projeto)
create table if not exists public.news_admins (
  email text primary key check (email = lower(email)),
  criado_em timestamptz not null default now()
);
alter table public.news_admins enable row level security;

create or replace function public.news_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.news_admins a
    where a.email = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;
grant execute on function public.news_is_admin() to anon, authenticated;

drop policy if exists "admins veem admins" on public.news_admins;
create policy "admins veem admins" on public.news_admins for select to authenticated using (public.news_is_admin());
drop policy if exists "admins gerenciam admins" on public.news_admins;
create policy "admins gerenciam admins" on public.news_admins for all to authenticated
  using (public.news_is_admin()) with check (public.news_is_admin());

-- CONFIGURAÇÕES DO SITE (uma linha só, id = 1)
create table if not exists public.news_config (
  id int primary key default 1 check (id = 1),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
alter table public.news_config enable row level security;
drop policy if exists "todos leem config" on public.news_config;
create policy "todos leem config" on public.news_config for select to anon, authenticated using (true);
drop policy if exists "admins editam config" on public.news_config;
create policy "admins editam config" on public.news_config for all to authenticated
  using (public.news_is_admin()) with check (public.news_is_admin());

-- CATEGORIAS
create table if not exists public.news_categorias (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,40}$'),
  nome text not null check (char_length(nome) between 1 and 40),
  ordem int not null default 0
);
alter table public.news_categorias enable row level security;
drop policy if exists "todos leem categorias" on public.news_categorias;
create policy "todos leem categorias" on public.news_categorias for select to anon, authenticated using (true);
drop policy if exists "admins editam categorias" on public.news_categorias;
create policy "admins editam categorias" on public.news_categorias for all to authenticated
  using (public.news_is_admin()) with check (public.news_is_admin());

-- NOTÍCIAS
create table if not exists public.news_posts (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,120}$'),
  titulo text not null check (char_length(titulo) between 1 and 200),
  resumo text not null default '' check (char_length(resumo) <= 600),
  conteudo text not null default '' check (char_length(conteudo) <= 60000),
  categoria text references public.news_categorias (slug) on update cascade on delete set null,
  tipo text not null default 'noticia' check (tipo in ('noticia', 'episodio')),
  imagem_url text not null default '',
  imagem_alt text not null default '',
  imagem_credito text not null default '',
  autor text not null default 'Redação CowTalk News',
  fonte_nome text not null default '',
  fonte_url text not null default '',
  episodio_url text not null default '',
  destaque boolean not null default false,
  status text not null default 'rascunho' check (status in ('rascunho', 'publicado')),
  publicado_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists news_posts_publicado_idx on public.news_posts (publicado_em desc);
alter table public.news_posts enable row level security;

drop policy if exists "todos leem publicadas" on public.news_posts;
create policy "todos leem publicadas" on public.news_posts for select to anon, authenticated
  using (status = 'publicado' and publicado_em <= now());
drop policy if exists "admins leem tudo" on public.news_posts;
create policy "admins leem tudo" on public.news_posts for select to authenticated using (public.news_is_admin());
drop policy if exists "admins escrevem" on public.news_posts;
create policy "admins escrevem" on public.news_posts for all to authenticated
  using (public.news_is_admin()) with check (public.news_is_admin());

create or replace function public.news_tocar() returns trigger language plpgsql set search_path = '' as $$
begin new.atualizado_em = now(); return new; end $$;
drop trigger if exists news_posts_tocar on public.news_posts;
create trigger news_posts_tocar before update on public.news_posts for each row execute function public.news_tocar();

-- IMAGENS (bucket público para leitura; só admins enviam e apagam)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news', 'news', true, 8388608, array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "news admins enviam imagens" on storage.objects;
create policy "news admins enviam imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'news' and public.news_is_admin());
drop policy if exists "news admins trocam imagens" on storage.objects;
create policy "news admins trocam imagens" on storage.objects for update to authenticated
  using (bucket_id = 'news' and public.news_is_admin());
drop policy if exists "news admins apagam imagens" on storage.objects;
create policy "news admins apagam imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'news' and public.news_is_admin());

-- ROBÔ: publica por token (o hash do token fica aqui; o token fica só no Mac)
create table if not exists public.news_robo (hash text primary key);
alter table public.news_robo enable row level security;

-- Quadro do CowTalk em cada episódio (CowTalk Podcast, CowTalk Science, Agroleite 2026, RumenCast, Qualy&Calf, CowmedCast)
alter table public.news_posts add column if not exists quadro text not null default '' check (quadro ~ '^[a-z0-9-]{0,40}$');

create or replace function public.news_robo_publicar(token text, post jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare novo_id bigint;
begin
  if not exists (select 1 from public.news_robo where hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')) then
    raise exception 'token invalido';
  end if;
  insert into public.news_posts (slug, titulo, resumo, conteudo, categoria, tipo, imagem_url, imagem_alt, imagem_credito,
    autor, fonte_nome, fonte_url, episodio_url, destaque, status, publicado_em, quadro)
  values (post->>'slug', post->>'titulo', coalesce(post->>'resumo', ''), coalesce(post->>'conteudo', ''), post->>'categoria',
    coalesce(post->>'tipo', 'noticia'), coalesce(post->>'imagem_url', ''), coalesce(post->>'imagem_alt', ''),
    coalesce(post->>'imagem_credito', ''), coalesce(post->>'autor', 'Redação CowTalk News'), coalesce(post->>'fonte_nome', ''),
    coalesce(post->>'fonte_url', ''), coalesce(post->>'episodio_url', ''), coalesce((post->>'destaque')::boolean, false),
    coalesce(post->>'status', 'publicado'), coalesce((post->>'publicado_em')::timestamptz, now()), coalesce(post->>'quadro', ''))
  on conflict (slug) do update set titulo = excluded.titulo, resumo = excluded.resumo, conteudo = excluded.conteudo,
    categoria = excluded.categoria, tipo = excluded.tipo, imagem_url = excluded.imagem_url, imagem_alt = excluded.imagem_alt,
    imagem_credito = excluded.imagem_credito, autor = excluded.autor, fonte_nome = excluded.fonte_nome,
    fonte_url = excluded.fonte_url, episodio_url = excluded.episodio_url, destaque = excluded.destaque,
    status = excluded.status, publicado_em = excluded.publicado_em,
    -- se o post vier sem quadro, mantém o que já estava
    quadro = case when post ? 'quadro' then excluded.quadro else public.news_posts.quadro end
  returning id into novo_id;
  return novo_id;
end $$;
revoke all on function public.news_robo_publicar(text, jsonb) from public;
grant execute on function public.news_robo_publicar(text, jsonb) to anon, authenticated;

create or replace function public.news_robo_config(token text, dados_ jsonb, categorias_ jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.news_robo where hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')) then
    raise exception 'token invalido';
  end if;
  insert into public.news_config (id, dados) values (1, dados_)
    on conflict (id) do update set dados = excluded.dados, atualizado_em = now();
  insert into public.news_categorias (slug, nome, ordem)
    select c->>'slug', c->>'nome', (c->>'ordem')::int from jsonb_array_elements(categorias_) c
    on conflict (slug) do update set nome = excluded.nome, ordem = excluded.ordem;
end $$;
revoke all on function public.news_robo_config(text, jsonb, jsonb) from public;
grant execute on function public.news_robo_config(text, jsonb, jsonb) to anon, authenticated;
