-- PeriodX · schema do app (projeto Supabase separado do da lista de espera)
-- Rodar inteiro no SQL Editor do projeto "periodx-app" após criá-lo.
-- Todas as tabelas têm user_id e RLS: cada conta só acessa o próprio dado.
-- Sessão finalizada é imutável: só insert e select para o dono.

create table if not exists public.preferencias (
  user_id uuid primary key references auth.users (id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  treino_dia_id text,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.fichas (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  id_local text not null,
  nome text not null,
  etapa text,
  descanso_apos boolean not null default false,
  ordem integer not null default 0,
  exercicios jsonb not null default '[]'::jsonb,
  atualizado_em timestamptz not null default now(),
  excluido_em timestamptz,
  unique (user_id, id_local)
);

create table if not exists public.sessoes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  ficha_id uuid references public.fichas (id) on delete set null,
  id_local_ficha text,
  nome text not null,
  fim timestamptz not null,
  volume numeric not null default 0,
  tempos jsonb not null default '{}'::jsonb,
  exercicios jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now()
);

create table if not exists public.personalizados (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  id_local text not null,
  nome text not null,
  grupo text not null,
  equipamento text not null,
  unilateral boolean not null default false,
  atualizado_em timestamptz not null default now(),
  excluido_em timestamptz,
  unique (user_id, id_local)
);

alter table public.preferencias enable row level security;
alter table public.fichas enable row level security;
alter table public.sessoes enable row level security;
alter table public.personalizados enable row level security;

-- preferencias: dono lê e escreve a própria linha
drop policy if exists preferencias_dono on public.preferencias;
create policy preferencias_dono on public.preferencias
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- fichas: dono lê e escreve as próprias (exclusão é lógica, via excluido_em)
drop policy if exists fichas_dono on public.fichas;
create policy fichas_dono on public.fichas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- sessoes: imutáveis — dono só insere e lê; sem update nem delete
drop policy if exists sessoes_ler on public.sessoes;
create policy sessoes_ler on public.sessoes
  for select using (auth.uid() = user_id);
drop policy if exists sessoes_inserir on public.sessoes;
create policy sessoes_inserir on public.sessoes
  for insert with check (auth.uid() = user_id);

-- personalizados: dono lê e escreve os próprios
drop policy if exists personalizados_dono on public.personalizados;
create policy personalizados_dono on public.personalizados
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Excluir a própria conta apaga o usuário; o cascade limpa as tabelas.
create or replace function public.excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'sem sessão';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.excluir_minha_conta() from public;
grant execute on function public.excluir_minha_conta() to authenticated;
