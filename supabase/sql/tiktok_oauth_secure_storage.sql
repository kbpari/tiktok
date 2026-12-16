-- Private OAuth state and encrypted TikTok token storage.
create table if not exists public.tiktok_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.tiktok_oauth_states enable row level security;
revoke all on public.tiktok_oauth_states from anon, authenticated;

create table if not exists public.tiktok_oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null unique references public.tiktok_accounts(id) on delete cascade,
  provider_open_id text not null unique,
  access_token_enc text not null,
  refresh_token_enc text not null,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  granted_scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tiktok_oauth_tokens enable row level security;
revoke all on public.tiktok_oauth_tokens from anon, authenticated;

create index if not exists tiktok_oauth_states_expires_at_idx
  on public.tiktok_oauth_states (expires_at);
create index if not exists tiktok_oauth_tokens_user_id_idx
  on public.tiktok_oauth_tokens (user_id);

delete from public.tiktok_oauth_states where expires_at < now();
