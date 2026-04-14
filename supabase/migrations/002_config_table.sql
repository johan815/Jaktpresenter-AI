-- Key/value store for internal config (e.g. Shopify access token after OAuth)
create table if not exists config (
  key text primary key,
  value text not null,
  updated_at timestamptz default now()
);

alter table config enable row level security;
create policy "allow_all" on config for all using (true) with check (true);
