-- Memochi — choose per account whether it counts in 全部折合 (total assets).
-- false = the account still works for records, it just isn't added to the total
-- (e.g. 现金, 人民币 / 支付宝).
alter table public.accounts add column if not exists in_total boolean not null default true;
