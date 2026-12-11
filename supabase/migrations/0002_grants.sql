-- Memochi — table privileges for the Data API.
-- New Supabase projects no longer expose new tables automatically, so the
-- signed-in role needs explicit grants. Row-level security (0001) still
-- limits every row to its owner; anon (not signed in) gets nothing.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.accounts, public.categories, public.budgets, public.recurring_rules, public.intakes,
  public.transactions, public.savings_goals, public.goal_deposits, public.events, public.courses,
  public.todos, public.push_subscriptions, public.ai_usage
to authenticated;

grant select on public.fx_rates to authenticated;

grant all on all tables in schema public to service_role;
grant execute on function public.seed_defaults() to authenticated;
grant execute on function public.add_ai_usage(text, bigint, bigint) to authenticated;
