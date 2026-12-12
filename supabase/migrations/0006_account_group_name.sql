-- Memochi — her own group names on 账户与资产 (e.g. 钱包 / 储蓄 / 人民币).
-- null = use the default name of the fixed `group`.
alter table public.accounts add column if not exists group_name text;
