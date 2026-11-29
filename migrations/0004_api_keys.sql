-- Bring your own key (docs/PLAN-v2.md, P2 key vault). A user's AI provider keys, encrypted with
-- AES-256-GCM in the app (src/lib/key-vault.ts, key from env KEY_VAULT_KEY) before they reach the
-- database: this table only ever holds ciphertext, the IV, the auth tag and the last 4 characters.
-- Also: the runtime role may delete a user row, for self-serve account deletion (/account). The
-- foreign keys cascade, so that removes the user's sessions, linked accounts, credit ledger rows,
-- daily question counters and saved keys with it. And the sign-up grant's network check (below).
-- Apply with: npm run db:migrate-auth (owner connection). Safe to re-run.
begin;

create table if not exists user_api_key (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references "user" ("id") on delete cascade,
  provider text not null check (provider in ('openai', 'anthropic', 'gemini', 'openrouter', 'groq')),
  ciphertext text not null, -- base64 AES-256-GCM ciphertext of the key
  iv text not null, -- base64, 12 random bytes, new for every save
  tag text not null, -- base64, 16-byte GCM auth tag
  last4 text not null check (length(last4) <= 4),
  status text not null check (status in ('verified', 'failed')),
  verified_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 200), -- our own short message, never key material
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- One row per key save or key test, for the per-user limit (10 an hour). Rows older than a day are
-- pruned by the app as it inserts new ones.
create table if not exists user_api_key_attempt (
  user_id text not null references "user" ("id") on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists user_api_key_attempt_user_idx on user_api_key_attempt (user_id, created_at);

-- One sign-up grant per network per day. The grant row records the hashed network identifier the
-- abuse limits already use (salted SHA-256 of the IP, IPv6 per /64; never the raw IP). A sign-up from
-- a network that already received a grant in the last 24 hours gets a zero-amount grant row with
-- reason 'signup-network-claimed' instead, so the app can say why. The SQL is in src/lib/credits.ts.
alter table credit_ledger add column if not exists network_hash text;
create index if not exists credit_ledger_signup_network_idx on credit_ledger (network_hash, created_at) where kind = 'grant' and network_hash is not null;
create unique index if not exists credit_ledger_signup_skip_once on credit_ledger (user_id) where kind = 'grant' and reason = 'signup-network-claimed';

-- Least-privilege runtime role (scripts/create-runtime-role.ts), if this database has it.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert, update, delete on public.user_api_key to app_runtime;
    grant select, insert, delete on public.user_api_key_attempt to app_runtime;
    -- Self-serve account deletion. Cascades run as the referencing tables' owner, so the role needs
    -- no delete right on the ledger itself, which stays append-only for the app.
    grant delete on public."user" to app_runtime;
  end if;
end
$$;

commit;
