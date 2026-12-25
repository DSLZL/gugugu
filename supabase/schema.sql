-- 咕咕咕 · 全球计数 Supabase schema
-- 用法：Supabase 控制台 → SQL Editor → 新建查询 → 粘贴全文 → Run（可重复执行）
-- 验证：select gugu_pop(1, 'CN');  select gugu_leaderboard('CN');
-- 回滚：drop function if exists gugu_pop(integer, text);
--       drop function if exists gugu_leaderboard(text);
--       drop table if exists gugu_counts;

create table if not exists public.gugu_counts (
  country text primary key,
  pops bigint not null default 0
);

-- anon / authenticated 不能直接读写表，只能通过下面两个 SECURITY DEFINER 函数
alter table public.gugu_counts enable row level security;
revoke all on table public.gugu_counts from anon, authenticated;

-- 累加：p_pops 夹在 1..800，p_country 非两位大写字母则记 XX；返回全球总数与本国数
create or replace function public.gugu_pop(p_pops integer, p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pops integer := least(greatest(coalesce(p_pops, 1), 1), 800);
  v_country text := case when coalesce(p_country, '') ~ '^[A-Z]{2}$' then p_country else 'XX' end;
  v_total bigint;
  v_country_pops bigint;
begin
  insert into public.gugu_counts as c (country, pops)
  values (v_country, v_pops)
  on conflict (country) do update set pops = c.pops + excluded.pops;

  select coalesce(sum(pops), 0) into v_total from public.gugu_counts;
  select pops into v_country_pops from public.gugu_counts where country = v_country;

  return jsonb_build_object('total', v_total, 'country_pops', v_country_pops);
end;
$$;

-- 排行榜：全球总数 + 前 10 国家 + 自己国家（前端传 p_country）的名次与数值
create or replace function public.gugu_leaderboard(p_country text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_country text := case when coalesce(p_country, '') ~ '^[A-Z]{2}$' then p_country else 'XX' end;
  v_total bigint;
  v_top jsonb;
  v_me jsonb;
begin
  select coalesce(sum(pops), 0) into v_total from public.gugu_counts;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_top
  from (
    select country, pops from public.gugu_counts order by pops desc, country limit 10
  ) t;

  select jsonb_build_object(
    'country', c.country,
    'pops', c.pops,
    'rank', 1 + (select count(*) from public.gugu_counts g where g.pops > c.pops)
  ) into v_me
  from public.gugu_counts c where c.country = v_country;

  return jsonb_build_object('total', v_total, 'top', v_top, 'me', v_me);
end;
$$;

grant execute on function public.gugu_pop(integer, text) to anon, authenticated;
grant execute on function public.gugu_leaderboard(text) to anon, authenticated;
