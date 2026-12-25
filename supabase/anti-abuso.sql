-- PeriodX · teto anti-abuso (P0)
-- Rodar inteiro no SQL Editor do projeto Supabase "periodx-app".
-- Idempotente: pode rodar de novo sem duplicar constraints/triggers.
-- Não altera policies RLS nem a imutabilidade das sessões finalizadas:
-- só adiciona limites de tamanho/formato e teto de linhas por usuário.
-- Limites generosos para uso real (rotina completa do João ≈ 23 KB no
-- backup inteiro); o alvo é payload abusivo em loop, não treino de verdade.
-- Se alguma linha existente já passar do limite, o ADD CONSTRAINT falha
-- sem aplicar nada daquela constraint — rode o bloco de verificação no
-- fim (ou as consultas de tamanho) antes se quiser conferir.

-- ---------- preferencias: 1 linha por usuário (PK), dados pequenos ----------
alter table public.preferencias
  drop constraint if exists preferencias_dados_limite;
alter table public.preferencias
  add constraint preferencias_dados_limite check (
    jsonb_typeof(dados) = 'object'
    and pg_column_size(dados) <= 16384            -- 16 KB
    and (treino_dia_id is null or char_length(treino_dia_id) <= 100)
  );

-- ---------- fichas ----------
alter table public.fichas
  drop constraint if exists fichas_limite;
alter table public.fichas
  add constraint fichas_limite check (
    char_length(nome) between 1 and 120
    and char_length(id_local) between 1 and 100
    and (etapa is null or char_length(etapa) <= 60)
    and ordem between 0 and 10000
    and jsonb_typeof(exercicios) = 'array'
    and jsonb_array_length(exercicios) <= 200
    and pg_column_size(exercicios) <= 262144       -- 256 KB
  );

-- ---------- sessoes (finalizadas, imutáveis) ----------
alter table public.sessoes
  drop constraint if exists sessoes_limite;
alter table public.sessoes
  add constraint sessoes_limite check (
    char_length(nome) between 1 and 120
    and (id_local_ficha is null or char_length(id_local_ficha) <= 100)
    and volume between 0 and 10000000
    and fim >= timestamptz '2000-01-01'
    and jsonb_typeof(tempos) = 'object'
    and pg_column_size(tempos) <= 16384            -- 16 KB
    and jsonb_typeof(exercicios) = 'array'
    and jsonb_array_length(exercicios) <= 200
    and pg_column_size(exercicios) <= 524288       -- 512 KB
  );

-- ---------- personalizados ----------
alter table public.personalizados
  drop constraint if exists personalizados_limite;
alter table public.personalizados
  add constraint personalizados_limite check (
    char_length(nome) between 1 and 120
    and char_length(id_local) between 1 and 100
    and char_length(grupo) between 1 and 60
    and char_length(equipamento) between 1 and 60
  );

-- ---------- teto de linhas por usuário ----------
-- Trigger só no INSERT de linha nova: upsert de linha existente (a
-- sincronização reenvia o catálogo inteiro) não conta nem é barrado.
create or replace function public.periodx_teto_linhas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  limite integer;
  total integer;
begin
  limite := case tg_table_name
    when 'fichas' then 500
    when 'personalizados' then 1000
    when 'sessoes' then 20000
  end;
  if limite is null then
    return new;
  end if;

  -- Linha já existente (upsert da sincronização): deixa passar.
  if tg_table_name = 'fichas' and exists (
    select 1 from public.fichas
    where user_id = new.user_id and (id = new.id or id_local = new.id_local)
  ) then
    return new;
  end if;
  if tg_table_name = 'personalizados' and exists (
    select 1 from public.personalizados
    where user_id = new.user_id and (id = new.id or id_local = new.id_local)
  ) then
    return new;
  end if;
  if tg_table_name = 'sessoes' and exists (
    select 1 from public.sessoes where id = new.id
  ) then
    return new;
  end if;

  -- Trava por usuário+tabela para inserts simultâneos não furarem o teto.
  perform pg_advisory_xact_lock(hashtext(tg_table_name), hashtext(new.user_id::text));

  execute format('select count(*) from public.%I where user_id = $1', tg_table_name)
    into total using new.user_id;

  if total >= limite then
    raise exception 'limite de % registros em % atingido para esta conta', limite, tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.periodx_teto_linhas() from public;

drop trigger if exists fichas_teto on public.fichas;
create trigger fichas_teto
  before insert on public.fichas
  for each row execute function public.periodx_teto_linhas();

drop trigger if exists personalizados_teto on public.personalizados;
create trigger personalizados_teto
  before insert on public.personalizados
  for each row execute function public.periodx_teto_linhas();

drop trigger if exists sessoes_teto on public.sessoes;
create trigger sessoes_teto
  before insert on public.sessoes
  for each row execute function public.periodx_teto_linhas();

-- ---------- verificação (rodar depois e conferir) ----------
-- Constraints criadas:
-- select conrelid::regclass as tabela, conname
-- from pg_constraint
-- where conname like '%_limite' order by 1, 2;
--
-- Triggers criados:
-- select event_object_table as tabela, trigger_name
-- from information_schema.triggers
-- where trigger_name like '%_teto' order by 1;
--
-- Maiores payloads atuais (devem estar bem abaixo dos tetos):
-- select 'fichas' as tabela, max(pg_column_size(exercicios)) as maior_bytes from public.fichas
-- union all
-- select 'sessoes', max(pg_column_size(exercicios)) from public.sessoes
-- union all
-- select 'preferencias', max(pg_column_size(dados)) from public.preferencias;
--
-- Linhas por usuário (conferir distância dos tetos 500/1000/20000):
-- select user_id, count(*) from public.sessoes group by user_id order by 2 desc limit 5;
