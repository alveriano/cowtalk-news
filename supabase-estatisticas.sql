-- CowTalk News: estatísticas próprias (sem cookies e sem IP).
-- Cada navegador recebe um código aleatório (localStorage). Nada identifica a pessoa.
-- Pode rodar de novo sem perder dados.

create table if not exists public.news_eventos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  tipo text not null check (tipo in ('visita', 'leitura', 'compartilhar', 'busca', 'episodio', 'fonte', 'patrocinio')),
  pv text not null check (pv ~ '^[a-z0-9]{8,40}$'),            -- uma página vista
  visitante text not null check (visitante ~ '^[a-z0-9]{8,40}$'),
  sessao text not null check (sessao ~ '^[a-z0-9]{8,40}$'),
  novo boolean not null default false,                         -- primeira visita deste navegador
  entrada boolean not null default false,                      -- primeira página da sessão
  caminho text not null default '',
  slug text,                                                   -- notícia, quando for
  origem text not null default 'Direto',
  ref_host text not null default '',
  campanha text not null default '',
  dispositivo text not null default '',
  navegador text not null default '',
  sistema text not null default '',
  idioma text not null default '',
  fuso text not null default '',
  valor int,                                                   -- leitura: segundos; busca: resultados
  rolagem int,                                                 -- leitura: % do texto que a pessoa viu
  detalhe text not null default ''                             -- compartilhar: canal; busca: termo
);
create index if not exists news_eventos_data_idx on public.news_eventos (criado_em);
create index if not exists news_eventos_slug_idx on public.news_eventos (slug, criado_em);
create index if not exists news_eventos_visitante_idx on public.news_eventos (visitante, criado_em);
create unique index if not exists news_eventos_leitura_pv on public.news_eventos (pv) where tipo = 'leitura';
alter table public.news_eventos enable row level security;
-- tipos aceitos (atualiza a regra quando a tabela já existe)
alter table public.news_eventos drop constraint if exists news_eventos_tipo_check;
alter table public.news_eventos add constraint news_eventos_tipo_check
  check (tipo in ('visita', 'leitura', 'compartilhar', 'busca', 'episodio', 'fonte', 'patrocinio'));
-- sem políticas: ninguém lê nem grava direto; só pelas funções abaixo

-- Registrar um evento (o site chama sem login)
create or replace function public.news_registrar(e jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t text := e->>'tipo';
  v text := e->>'visitante';
  txt text[] := array['caminho', 'slug', 'origem', 'ref_host', 'campanha', 'dispositivo', 'navegador', 'sistema', 'idioma', 'fuso', 'detalhe'];
begin
  if t is null or t not in ('visita', 'leitura', 'compartilhar', 'busca', 'episodio', 'fonte', 'patrocinio') then return; end if;
  if v is null or v !~ '^[a-z0-9]{8,40}$' then return; end if;
  -- freio contra abuso: no máximo 400 eventos por navegador por hora
  if (select count(*) from public.news_eventos where visitante = v and criado_em > now() - interval '1 hour') >= 400 then return; end if;

  if t = 'leitura' then
    insert into public.news_eventos (tipo, pv, visitante, sessao, caminho, slug, valor, rolagem)
    values ('leitura', e->>'pv', v, e->>'sessao', left(coalesce(e->>'caminho', ''), 300), left(nullif(e->>'slug', ''), 120),
      least(greatest(coalesce((e->>'valor')::int, 0), 0), 7200), least(greatest(coalesce((e->>'rolagem')::int, 0), 0), 100))
    on conflict (pv) where tipo = 'leitura' do update
      set valor = greatest(public.news_eventos.valor, excluded.valor),
          rolagem = greatest(public.news_eventos.rolagem, excluded.rolagem);
    return;
  end if;

  insert into public.news_eventos (tipo, pv, visitante, sessao, novo, entrada, caminho, slug, origem, ref_host, campanha,
    dispositivo, navegador, sistema, idioma, fuso, valor, detalhe)
  values (t, e->>'pv', v, e->>'sessao', coalesce((e->>'novo')::boolean, false), coalesce((e->>'entrada')::boolean, false),
    left(coalesce(e->>'caminho', ''), 300), left(nullif(e->>'slug', ''), 120), left(coalesce(nullif(e->>'origem', ''), 'Direto'), 40),
    left(coalesce(e->>'ref_host', ''), 120), left(coalesce(e->>'campanha', ''), 80), left(coalesce(e->>'dispositivo', ''), 20),
    left(coalesce(e->>'navegador', ''), 30), left(coalesce(e->>'sistema', ''), 30), left(coalesce(e->>'idioma', ''), 20),
    left(coalesce(e->>'fuso', ''), 60), least(greatest(coalesce((e->>'valor')::int, 0), 0), 100000), left(coalesce(e->>'detalhe', ''), 120));
exception when others then
  return; -- evento malformado: ignora sem quebrar o site
end $$;
revoke all on function public.news_registrar(jsonb) from public;
grant execute on function public.news_registrar(jsonb) to anon, authenticated;

-- Relatório completo de um período (só administradores)
create or replace function public.news_estatisticas(inicio timestamptz, fim timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  dur interval := fim - inicio;
  ant_ini timestamptz := inicio - (fim - inicio);
  por_hora boolean := (fim - inicio) <= interval '2 days';
  r jsonb;
begin
  if not public.news_is_admin() then raise exception 'sem permissao'; end if;

  with ev as (select * from public.news_eventos where criado_em >= inicio and criado_em < fim),
  vis as (select * from ev where tipo = 'visita'),
  lei as (select * from ev where tipo = 'leitura' and valor between 3 and 3600),
  ses as (select sessao, count(*) n from vis group by sessao),
  ant as (select * from public.news_eventos where criado_em >= ant_ini and criado_em < inicio),
  posts as (select slug, titulo, categoria, tipo, publicado_em from public.news_posts)
  select jsonb_build_object(
    'inicio', inicio, 'fim', fim, 'por_hora', por_hora,
    'primeiro_evento', (select min(criado_em) from public.news_eventos),
    'resumo', jsonb_build_object(
      'visitas', (select count(*) from vis),
      'visitantes', (select count(distinct visitante) from vis),
      'novos', (select count(distinct visitante) from vis where novo),
      'sessoes', (select count(*) from ses),
      'paginas_por_sessao', (select round(avg(n)::numeric, 2) from ses),
      'rejeicao', (select round(100.0 * count(*) filter (where n = 1) / nullif(count(*), 0), 1) from ses),
      'tempo_medio', (select round(avg(valor)) from lei),
      'tempo_medio_noticia', (select round(avg(valor)) from lei where slug is not null),
      'leram_ate_o_fim', (select round(100.0 * count(*) filter (where rolagem >= 90) / nullif(count(*), 0), 1) from lei where slug is not null),
      'compartilhamentos', (select count(*) from ev where tipo = 'compartilhar'),
      'buscas', (select count(*) from ev where tipo = 'busca'),
      'cliques_episodio', (select count(*) from ev where tipo = 'episodio'),
      'cliques_fonte', (select count(*) from ev where tipo = 'fonte'),
      'cliques_patrocinio', (select count(*) from ev where tipo = 'patrocinio'),
      'publicadas', (select count(*) from public.news_posts where status = 'publicado' and publicado_em >= inicio and publicado_em < fim)
    ),
    'anterior', jsonb_build_object(
      'visitas', (select count(*) from ant where tipo = 'visita'),
      'visitantes', (select count(distinct visitante) from ant where tipo = 'visita'),
      'novos', (select count(distinct visitante) from ant where tipo = 'visita' and novo),
      'tempo_medio', (select round(avg(valor)) from ant where tipo = 'leitura' and valor between 3 and 3600),
      'leram_ate_o_fim', (select round(100.0 * count(*) filter (where rolagem >= 90) / nullif(count(*), 0), 1) from ant where tipo = 'leitura' and valor between 3 and 3600 and slug is not null),
      'compartilhamentos', (select count(*) from ant where tipo = 'compartilhar')
    ),
    'serie', coalesce((
      select jsonb_agg(jsonb_build_object('t', t, 'visitas', visitas, 'visitantes', visitantes) order by t)
      from (
        select g.t, count(v.*) visitas, count(distinct v.visitante) visitantes
        from generate_series(
               date_trunc(case when por_hora then 'hour' else 'day' end, inicio at time zone 'America/Sao_Paulo'),
               date_trunc(case when por_hora then 'hour' else 'day' end, (fim - interval '1 second') at time zone 'America/Sao_Paulo'),
               case when por_hora then interval '1 hour' else interval '1 day' end) g(t)
        left join vis v on date_trunc(case when por_hora then 'hour' else 'day' end, v.criado_em at time zone 'America/Sao_Paulo') = g.t
        group by g.t
      ) s), '[]'),
    'horas', coalesce((select jsonb_agg(jsonb_build_object('h', h, 'n', n) order by h) from (
        select g.h, count(v.*) n from generate_series(0, 23) g(h)
        left join vis v on extract(hour from v.criado_em at time zone 'America/Sao_Paulo') = g.h group by g.h) s), '[]'),
    'semana', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d) from (
        select g.d, count(v.*) n from generate_series(0, 6) g(d)
        left join vis v on extract(dow from v.criado_em at time zone 'America/Sao_Paulo') = g.d group by g.d) s), '[]'),
    'noticias', coalesce((select jsonb_agg(x order by (x->>'visitas')::int desc) from (
        select jsonb_build_object(
          'slug', v.slug, 'titulo', coalesce(p.titulo, v.slug), 'categoria', p.categoria, 'tipo', p.tipo, 'publicado_em', p.publicado_em,
          'visitas', count(*), 'visitantes', count(distinct v.visitante),
          'tempo_medio', (select round(avg(l.valor)) from lei l where l.slug = v.slug),
          'leram_ate_o_fim', (select round(100.0 * count(*) filter (where l.rolagem >= 90) / nullif(count(*), 0), 1) from lei l where l.slug = v.slug),
          'compartilhamentos', (select count(*) from ev c where c.tipo = 'compartilhar' and c.slug = v.slug),
          'cliques_episodio', (select count(*) from ev c where c.tipo = 'episodio' and c.slug = v.slug)) x
        from vis v left join posts p on p.slug = v.slug
        where v.slug is not null group by v.slug, p.titulo, p.categoria, p.tipo, p.publicado_em
        order by count(*) desc limit 50) s), '[]'),
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('nome', coalesce(c.nome, case when p.tipo = 'episodio' then 'Episódios' else 'Sem categoria' end), 'n', n) order by n desc) from (
        select p.categoria, p.tipo, count(*) n from vis v join posts p on p.slug = v.slug group by p.categoria, p.tipo) p
        left join public.news_categorias c on c.slug = p.categoria), '[]'),
    'paginas', coalesce((select jsonb_agg(jsonb_build_object('k', caminho, 'n', n) order by n desc) from (
        select caminho, count(*) n from vis group by caminho order by n desc limit 20) s), '[]'),
    'entradas', coalesce((select jsonb_agg(jsonb_build_object('k', caminho, 'n', n) order by n desc) from (
        select caminho, count(*) n from vis where entrada group by caminho order by n desc limit 15) s), '[]'),
    'origens', coalesce((select jsonb_agg(jsonb_build_object('k', origem, 'n', n, 'visitantes', u) order by n desc) from (
        select origem, count(*) n, count(distinct visitante) u from vis where entrada group by origem) s), '[]'),
    'sites', coalesce((select jsonb_agg(jsonb_build_object('k', ref_host, 'n', n) order by n desc) from (
        select ref_host, count(*) n from vis where entrada and ref_host <> '' group by ref_host order by n desc limit 15) s), '[]'),
    'campanhas', coalesce((select jsonb_agg(jsonb_build_object('k', campanha, 'n', n) order by n desc) from (
        select campanha, count(*) n from vis where campanha <> '' group by campanha order by n desc limit 15) s), '[]'),
    'dispositivos', coalesce((select jsonb_agg(jsonb_build_object('k', dispositivo, 'n', n) order by n desc) from (
        select coalesce(nullif(dispositivo, ''), 'Outro') dispositivo, count(distinct visitante) n from vis group by 1) s), '[]'),
    'navegadores', coalesce((select jsonb_agg(jsonb_build_object('k', navegador, 'n', n) order by n desc) from (
        select coalesce(nullif(navegador, ''), 'Outro') navegador, count(distinct visitante) n from vis group by 1) s), '[]'),
    'sistemas', coalesce((select jsonb_agg(jsonb_build_object('k', sistema, 'n', n) order by n desc) from (
        select coalesce(nullif(sistema, ''), 'Outro') sistema, count(distinct visitante) n from vis group by 1) s), '[]'),
    'fusos', coalesce((select jsonb_agg(jsonb_build_object('k', fuso, 'n', n) order by n desc) from (
        select coalesce(nullif(fuso, ''), '?') fuso, count(distinct visitante) n from vis group by 1) s), '[]'),
    'idiomas', coalesce((select jsonb_agg(jsonb_build_object('k', idioma, 'n', n) order by n desc) from (
        select coalesce(nullif(idioma, ''), '?') idioma, count(distinct visitante) n from vis group by 1) s), '[]'),
    'buscas', coalesce((select jsonb_agg(jsonb_build_object('k', termo, 'n', n, 'sem_resultado', z) order by n desc) from (
        select lower(detalhe) termo, count(*) n, count(*) filter (where valor = 0) z from ev
        where tipo = 'busca' and detalhe <> '' group by lower(detalhe) order by n desc limit 25) s), '[]'),
    'compartilhar', coalesce((select jsonb_agg(jsonb_build_object('k', detalhe, 'n', n) order by n desc) from (
        select coalesce(nullif(detalhe, ''), 'Outro') detalhe, count(*) n from ev where tipo = 'compartilhar' group by 1) s), '[]'),
    'fidelidade', jsonb_build_object(
      'novos', (select count(distinct visitante) from vis where novo),
      'voltaram', (select count(distinct visitante) from vis where not novo),
      'mais_de_um_dia', (select count(*) from (select visitante from vis group by visitante
        having count(distinct (criado_em at time zone 'America/Sao_Paulo')::date) > 1) s)
    )
  ) into r;
  return r;
end $$;
revoke all on function public.news_estatisticas(timestamptz, timestamptz) from public;
grant execute on function public.news_estatisticas(timestamptz, timestamptz) to authenticated;

-- Quem está no site agora (últimos 5 minutos; só administradores)
create or replace function public.news_agora() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.news_is_admin() then raise exception 'sem permissao'; end if;
  return jsonb_build_object(
    'visitantes', (select count(distinct visitante) from public.news_eventos where criado_em > now() - interval '5 minutes'),
    'paginas', coalesce((select jsonb_agg(jsonb_build_object('k', caminho, 'n', n) order by n desc) from (
      select caminho, count(distinct visitante) n from public.news_eventos
      where tipo = 'visita' and criado_em > now() - interval '5 minutes' group by caminho order by n desc limit 8) s), '[]'));
end $$;
revoke all on function public.news_agora() from public;
grant execute on function public.news_agora() to authenticated;
