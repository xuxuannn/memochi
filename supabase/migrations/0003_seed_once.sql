-- Memochi — seed_defaults() runs only once per user even if called twice at the same time.
-- (Same function as in 0001, plus an advisory lock.)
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
