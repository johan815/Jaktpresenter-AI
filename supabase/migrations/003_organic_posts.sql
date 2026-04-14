-- Run this in Supabase SQL Editor
-- Table: organic_posts — one row per social media post, upserted on each sync

create table if not exists organic_posts (
  id               bigint primary key generated always as identity,

  -- Identity
  platform         text not null,           -- 'instagram', 'facebook'
  post_id          text not null,           -- native platform ID
  post_type        text,                    -- 'reel', 'image', 'carousel', 'video', 'text'

  -- Content
  caption          text,
  hook             text,                    -- first sentence / line of caption
  permalink        text,
  thumbnail_url    text,

  -- Timing
  published_at     timestamptz,

  -- Reach & impressions
  reach            integer default 0,
  impressions      integer default 0,

  -- Engagement
  likes            integer default 0,
  comments         integer default 0,
  shares           integer default 0,
  saves            integer default 0,

  -- Video-specific (reels & videos)
  video_views      integer default 0,
  avg_watch_time   numeric,                 -- seconds
  video_duration   numeric,                 -- seconds (from media object)
  retention_rate   numeric,                 -- avg_watch_time / video_duration * 100

  -- Computed
  engagement_rate  numeric,                 -- (likes+comments+shares+saves) / reach * 100

  -- Raw payload
  raw              jsonb,

  synced_at        timestamptz default now(),
  created_at       timestamptz default now(),

  unique(platform, post_id)
);

alter table organic_posts enable row level security;
create policy "allow_all" on organic_posts for all using (true) with check (true);

-- Indexes for common query patterns
create index if not exists organic_posts_platform_published on organic_posts(platform, published_at desc);
create index if not exists organic_posts_post_type on organic_posts(post_type);
create index if not exists organic_posts_engagement_rate on organic_posts(engagement_rate desc);
