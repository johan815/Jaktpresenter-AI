-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql

create table if not exists goals (
  id bigint primary key generated always as identity,
  title text not null,
  description text,
  metric text,
  target_value numeric,
  current_value numeric default 0,
  deadline date,
  status text default 'active',
  created_at timestamptz default now()
);

create table if not exists content_items (
  id bigint primary key generated always as identity,
  platform text not null,
  type text not null,
  title text,
  body text,
  media_url text,
  status text default 'draft',
  published_at timestamptz,
  goal_id bigint references goals(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists ideas (
  id bigint primary key generated always as identity,
  title text not null,
  description text,
  source text,
  platform text,
  status text default 'new',
  score numeric,
  goal_id bigint references goals(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists idea_thread (
  id bigint primary key generated always as identity,
  idea_id bigint not null references ideas(id) on delete cascade,
  role text not null,
  message text not null,
  created_at timestamptz default now()
);

create table if not exists brand_feedback (
  id bigint primary key generated always as identity,
  content_item_id bigint references content_items(id) on delete set null,
  idea_id bigint references ideas(id) on delete set null,
  feedback text not null,
  approved boolean default false,
  created_at timestamptz default now()
);

create table if not exists agent_log (
  id bigint primary key generated always as identity,
  agent text not null,
  action text not null,
  input text,
  output text,
  status text default 'ok',
  duration_ms integer,
  created_at timestamptz default now()
);

create table if not exists channel_data (
  id bigint primary key generated always as identity,
  platform text not null,
  metric text not null,
  value numeric not null,
  date date not null,
  raw jsonb,
  created_at timestamptz default now()
);

create table if not exists daily_revenue (
  id bigint primary key generated always as identity,
  date date not null unique,
  revenue numeric not null default 0,
  orders integer not null default 0,
  aov numeric,
  source text,
  created_at timestamptz default now()
);

-- Enable Row Level Security (recommended, adjust policies as needed)
alter table goals enable row level security;
alter table content_items enable row level security;
alter table ideas enable row level security;
alter table idea_thread enable row level security;
alter table brand_feedback enable row level security;
alter table agent_log enable row level security;
alter table channel_data enable row level security;
alter table daily_revenue enable row level security;

-- Allow full access via service role / anon key for backend use
-- (Replace with proper auth policies when you add user auth)
create policy "allow_all" on goals for all using (true) with check (true);
create policy "allow_all" on content_items for all using (true) with check (true);
create policy "allow_all" on ideas for all using (true) with check (true);
create policy "allow_all" on idea_thread for all using (true) with check (true);
create policy "allow_all" on brand_feedback for all using (true) with check (true);
create policy "allow_all" on agent_log for all using (true) with check (true);
create policy "allow_all" on channel_data for all using (true) with check (true);
create policy "allow_all" on daily_revenue for all using (true) with check (true);
