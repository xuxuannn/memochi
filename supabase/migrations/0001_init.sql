-- Memochi v1 — tables, row-level security, default data.
-- Every business table has user_id = auth.uid() and RLS so only the owner can read/write.
-- Money is stored as integer minor units (分) in bigint columns.

create extension if not exists pgcrypto;

-- ── 记账 ──────────────────────────────────────────────────────────────
create table public.accounts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  name          text not null,
  currency      text not null check (currency in ('MYR', 'CNY')),
  "group"       text not null check ("group" in ('cash', 'ewallet_bank', 'cny', 'other')),
  opening_minor bigint not null default 0,
  sort          int not null default 0,
  archived      boolean not null default false,
  created_at    timestamptz not null default now()
);

create table public.categories (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  kind            text not null check (kind in ('expense', 'income')),
  parent_id       uuid references public.categories on delete cascade, -- null = 大类
  name            text not null,
  icon            text not null default '',
  color           text not null default 'stone',
  sort            int not null default 0,
  last_account_id uuid references public.accounts on delete set null,
  created_at      timestamptz not null default now()
);

create table public.budgets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users on delete cascade,
  category_id       uuid references public.categories on delete cascade, -- null = 整月总预算
  month_limit_minor bigint not null check (month_limit_minor >= 0)
);
create unique index budgets_one_per_category on public.budgets (user_id, coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.recurring_rules (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  name       text not null,
  freq       text not null check (freq in ('monthly', 'weekly', 'yearly')),
  day        int not null,
  month      int check (month between 1 and 12),
  template   jsonb not null,
  next_on    date not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.intakes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  raw_text    text,
  photo_path  text,
  status      text not null default 'pending' check (status in ('pending', 'applied', 'failed')),
  ai_actions  jsonb,
  error       text,
  created_at  timestamptz not null default now()
);

create table public.transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  kind            text not null check (kind in ('expense', 'income', 'transfer')),
  amount_minor    bigint not null check (amount_minor > 0),
  currency        text not null check (currency in ('MYR', 'CNY')),
  account_id      uuid not null references public.accounts,
  to_account_id   uuid references public.accounts,
  to_amount_minor bigint,
  category_id     uuid references public.categories on delete set null,
  occurred_on     date not null,
  note            text,
  fx_to_myr       numeric(12, 6) not null default 1,
  source          text not null default 'manual' check (source in ('manual', 'ai', 'recurring', 'import')),
  intake_id       uuid references public.intakes on delete set null,
  recurring_id    uuid references public.recurring_rules on delete set null,
  import_ref      text,
  created_at      timestamptz not null default now(),
  check (kind <> 'transfer' or to_account_id is not null)
);
create index transactions_user_date on public.transactions (user_id, occurred_on desc);
-- the same fixed deduction is never posted twice on one day
create unique index transactions_recurring_once on public.transactions (recurring_id, occurred_on) where recurring_id is not null;
-- importing the same old-app row twice is skipped
create unique index transactions_import_once on public.transactions (user_id, import_ref) where import_ref is not null;

create table public.savings_goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  name         text not null,
  target_minor bigint not null check (target_minor > 0),
  account_id   uuid references public.accounts on delete set null,
  due_on       date,
  created_at   timestamptz not null default now()
);

create table public.goal_deposits (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id      uuid not null references public.savings_goals on delete cascade,
  amount_minor bigint not null,
  occurred_on  date not null
);

-- Shared, not per-user: one CNY→MYR rate per day, written only by the fx-daily function.
create table public.fx_rates (
  on_date    date primary key,
  cny_to_myr numeric(12, 6) not null check (cny_to_myr > 0)
);

-- ── 日程 / 待办 ───────────────────────────────────────────────────────
create table public.events (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  title          text not null,
  starts_at      timestamptz not null,
  ends_at        timestamptz,
  location       text,
  remind_minutes int,
  source         text not null default 'manual',
  intake_id      uuid references public.intakes on delete set null,
  created_at     timestamptz not null default now()
);

create table public.courses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  title          text not null,
  weekday        int not null check (weekday between 1 and 7),
  start_time     time not null,
  end_time       time not null,
  location       text,
  color          text not null default 'blue',
  term_start     date not null,
  term_end       date not null,
  remind_minutes int
);

create table public.todos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null,
  due_at     timestamptz,
  due_date   date,
  remind_at  timestamptz,
  done_at    timestamptz,
  source     text not null default 'manual',
  intake_id  uuid references public.intakes on delete set null,
  created_at timestamptz not null default now()
);

-- ── 推送 / AI 用量 ───────────────────────────────────────────────────
create table public.push_subscriptions (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text not null unique,
  keys     jsonb not null
);

create table public.reminders_sent (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users on delete cascade,
  ref_table text not null,
  ref_id    uuid not null,
  fire_at   timestamptz not null,
  unique (ref_table, ref_id, fire_at)
);

create table public.ai_usage (
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  month         text not null, -- '2026-12'
  input_tokens  bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (user_id, month)
);

-- ── Row-level security ──────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'accounts', 'categories', 'budgets', 'recurring_rules', 'intakes', 'transactions',
    'savings_goals', 'goal_deposits', 'events', 'courses', 'todos', 'push_subscriptions',
    'reminders_sent', 'ai_usage'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t
    );
  end loop;
end $$;

-- fx_rates: everyone signed in can read; only the service role (Edge Functions) writes.
alter table public.fx_rates enable row level security;
create policy read_rates on public.fx_rates for select to authenticated using (true);

-- ── 默认账户和分类 ─────────────────────────────────────────────────────
-- Called by the app right after the first sign-in. Does nothing if the user already has accounts.
create or replace function public.seed_defaults() returns void
language plpgsql security invoker as $$
declare
  uid uuid := auth.uid();
  parent uuid;
  rec record;
  sub text;
  i int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  -- two tabs (or a double render) may call this at once: only one seeds
  perform pg_advisory_xact_lock(hashtext('seed_defaults:' || uid::text));
  if exists (select 1 from public.accounts where user_id = uid) then return; end if;

  insert into public.accounts (user_id, name, currency, "group", sort) values
    (uid, '现金', 'MYR', 'cash', 0),
    (uid, 'Touch ''n Go', 'MYR', 'ewallet_bank', 1),
    (uid, '银行卡', 'MYR', 'ewallet_bank', 2),
    (uid, '支付宝', 'CNY', 'cny', 3),
    (uid, '微信支付', 'CNY', 'cny', 4);

  for rec in
    select * from (values
      ('expense', 0, '餐饮', 'peach',  array['正餐', '饮料', '小食', '夜宵', '买菜']),
      ('expense', 1, '交通', 'blue',   array['打车', '公交地铁', '油费', '收费站', '停车']),
      ('expense', 2, '医疗', 'mint',   array['看病', '药品', '保健品']),
      ('expense', 3, '购物', 'pink',   array['衣服', '鞋包', '护肤', '数码']),
      ('expense', 4, '娱乐', 'lilac',  array['电影', '游戏', '出游']),
      ('expense', 5, '学习', 'butter', array['课本', '文具', '课程']),
      ('expense', 6, '日用', 'teal',   array['日用品', '洗护', '话费']),
      ('expense', 7, '订阅', 'stone',  array['音乐', '视频', '云存储']),
      ('income',  0, '零用钱', 'mint',   array['家里给', '其他']),
      ('income',  1, '兼职', 'blue',   array['工资', '小费']),
      ('income',  2, '奖学金', 'butter', array['奖学金', '比赛奖金']),
      ('income',  3, '红包', 'pink',   array['生日', '节日']),
      ('income',  4, '退款', 'stone',  array['网购退款', '其他']),
      ('income',  5, '其他收入', 'lilac', array['卖二手', '其他'])
    ) as v(kind, sort, name, color, subs)
  loop
    insert into public.categories (user_id, kind, name, icon, color, sort)
    values (uid, rec.kind, rec.name, left(rec.name, 1), rec.color, rec.sort)
    returning id into parent;
    i := 0;
    foreach sub in array rec.subs loop
      insert into public.categories (user_id, kind, parent_id, name, icon, color, sort)
      values (uid, rec.kind, parent, sub, left(sub, 1), rec.color, i);
      i := i + 1;
    end loop;
  end loop;
end $$;

grant execute on function public.seed_defaults() to authenticated;

-- ── AI 用量（Edge Function 用用户自己的登录身份调用）────────────────
create or replace function public.add_ai_usage(p_month text, p_input bigint, p_output bigint)
returns void language sql as $$
  insert into public.ai_usage (user_id, month, input_tokens, output_tokens)
  values (auth.uid(), p_month, p_input, p_output)
  on conflict (user_id, month) do update
    set input_tokens  = public.ai_usage.input_tokens  + excluded.input_tokens,
        output_tokens = public.ai_usage.output_tokens + excluded.output_tokens;
$$;

-- ── 随手记照片：私有 bucket，每人只能读写自己文件夹（<user id>/...）────
insert into storage.buckets (id, name, public) values ('intake-photos', 'intake-photos', false)
on conflict (id) do nothing;

create policy intake_photos_own on storage.objects for all to authenticated
  using (bucket_id = 'intake-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'intake-photos' and (storage.foldername(name))[1] = auth.uid()::text);
