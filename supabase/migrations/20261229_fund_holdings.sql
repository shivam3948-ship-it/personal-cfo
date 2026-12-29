-- What each mutual fund holds (D-184): one row, replaced each month by jobs/fund_holdings. Public market data only, nothing
-- about any user, so there is nothing for a person's deletion to cover. Only the server's service-role key can read or write it.
create table if not exists public.fund_holdings (
  id text primary key check (id = 'current'),
  body jsonb not null,
  at timestamptz not null default now()
);
alter table public.fund_holdings enable row level security;
revoke all on public.fund_holdings from anon, authenticated;
grant select, insert, update on public.fund_holdings to service_role;
