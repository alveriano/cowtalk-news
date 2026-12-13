-- =====================================================================
-- 1) SEGURANÇA DO ESCRITÓRIO (mesmo projeto Supabase)
-- Antes: qualquer conta criada lia "instagram" e "perfis".
-- Agora: só quem está na tabela "equipe" lê. Quem entrar no escritório
-- no futuro precisa ser posto na equipe:
--   insert into public.equipe (id) select id from auth.users where email = 'pessoa@exemplo.com';
-- =====================================================================
create table if not exists public.equipe (
  id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.equipe enable row level security; -- sem regras: ninguém lê nem muda pela API

-- os usuários que existem hoje são todos da casa
insert into public.equipe (id) select id from auth.users on conflict do nothing;

create or replace function public.e_da_equipe() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.equipe where id = (select auth.uid()))
$$;
revoke all on function public.e_da_equipe() from public;
grant execute on function public.e_da_equipe() to authenticated;

drop policy if exists "cadastrados veem instagram" on public.instagram;
drop policy if exists "equipe ve instagram" on public.instagram;
create policy "equipe ve instagram" on public.instagram for select to authenticated using (public.e_da_equipe());

drop policy if exists "logados leem perfis" on public.perfis;
drop policy if exists "equipe le perfis" on public.perfis;
create policy "equipe le perfis" on public.perfis for select to authenticated
  using (public.e_da_equipe() or (select auth.uid()) = id);

-- leitor do CowTalk News não ganha perfil no escritório
create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'origem', '') = 'cowtalk-news' then return new; end if;
  insert into public.perfis (id, nome) values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), 'Visitante'), 24));
  return new;
end $$;

-- =====================================================================
-- 2) LEITORES DO COWTALK NEWS
-- =====================================================================
create table if not exists public.news_leitores (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '' check (char_length(nome) <= 80),
  email text not null default '' check (char_length(email) <= 200),
  whatsapp text not null default '' check (char_length(whatsapp) <= 30),
  estado text not null default '' check (char_length(estado) <= 2),
  cidade text not null default '' check (char_length(cidade) <= 80),
  atividade text not null default '' check (char_length(atividade) <= 40),
  aceita_novidades boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.news_leitores enable row level security;
drop policy if exists "leitor ve o seu" on public.news_leitores;
create policy "leitor ve o seu" on public.news_leitores for select to authenticated
  using ((select auth.uid()) = id or public.news_is_admin());
drop policy if exists "leitor cria o seu" on public.news_leitores;
create policy "leitor cria o seu" on public.news_leitores for insert to authenticated
  with check ((select auth.uid()) = id);
drop policy if exists "leitor edita o seu" on public.news_leitores;
create policy "leitor edita o seu" on public.news_leitores for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create table if not exists public.news_salvos (
  leitor uuid not null references auth.users (id) on delete cascade,
  post_id bigint not null references public.news_posts (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (leitor, post_id)
);
alter table public.news_salvos enable row level security;
drop policy if exists "leitor ve seus salvos" on public.news_salvos;
create policy "leitor ve seus salvos" on public.news_salvos for select to authenticated using ((select auth.uid()) = leitor);
drop policy if exists "leitor salva" on public.news_salvos;
create policy "leitor salva" on public.news_salvos for insert to authenticated with check ((select auth.uid()) = leitor);
drop policy if exists "leitor tira dos salvos" on public.news_salvos;
create policy "leitor tira dos salvos" on public.news_salvos for delete to authenticated using ((select auth.uid()) = leitor);

-- cria a ficha do leitor a partir dos dados do cadastro
create or replace function public.news_novo_leitor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if coalesce(m ->> 'origem', '') <> 'cowtalk-news' then return new; end if;
  insert into public.news_leitores (id, nome, email, whatsapp, estado, cidade, atividade, aceita_novidades)
  values (new.id, left(trim(coalesce(m ->> 'nome', '')), 80), left(coalesce(new.email, ''), 200),
    left(trim(coalesce(m ->> 'whatsapp', '')), 30), left(upper(trim(coalesce(m ->> 'estado', ''))), 2),
    left(trim(coalesce(m ->> 'cidade', '')), 80), left(trim(coalesce(m ->> 'atividade', '')), 40),
    coalesce(m ->> 'aceita_novidades', '') = 'true')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists news_ao_criar_leitor on auth.users;
create trigger news_ao_criar_leitor after insert on auth.users for each row execute function public.news_novo_leitor();

-- o leitor pode apagar a própria conta (nunca a da equipe ou de admin)
create or replace function public.news_excluir_conta() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sem login'; end if;
  if public.e_da_equipe() or public.news_is_admin() then raise exception 'conta da equipe não pode ser apagada por aqui'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;
revoke all on function public.news_excluir_conta() from public;
grant execute on function public.news_excluir_conta() to authenticated;
