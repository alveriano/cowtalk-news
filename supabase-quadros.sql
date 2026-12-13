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
