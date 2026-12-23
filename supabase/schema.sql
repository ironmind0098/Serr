-- ============================================================================
-- Serr (سِرّ) — Therapist Clinical File Management (Zero-Knowledge Demo)
-- PostgreSQL Schema & Strict Row Level Security (RLS) for Supabase
-- ============================================================================
-- Architecture highlights:
-- 1. Identity separation: `clients_identity` stores PII separately from
--    `sessions` and `clinical_notes`, which link ONLY via `client_code`.
-- 2. Zero-Knowledge notes: `clinical_notes` stores only AES-GCM `ciphertext`
--    and `iv` encrypted client-side in the browser via Web Crypto API.
-- 3. Single-user strict RLS: Every table enforces `auth.uid() = user_id`.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. clients_identity (Isolated Identity Vault)
-- ----------------------------------------------------------------------------
create table if not exists public.clients_identity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_code text not null,
  full_name text not null,
  phone text,
  birth_date text,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  treatment_goals text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint clients_identity_user_code_unique unique (user_id, client_code)
);

create index if not exists idx_clients_identity_user_id on public.clients_identity(user_id);
create index if not exists idx_clients_identity_status on public.clients_identity(user_id, status);

drop trigger if exists trg_clients_identity_updated_at on public.clients_identity;
create trigger trg_clients_identity_updated_at
  before update on public.clients_identity
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. sessions (Linked ONLY by client_code, never real name)
-- ----------------------------------------------------------------------------
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_code text not null,
  session_number integer not null check (session_number > 0),
  session_date timestamptz not null default timezone('utc', now()),
  session_time text not null default '10:00',
  timezone_label text not null default 'تهران (IRST)',
  session_status text not null default 'completed' check (session_status in ('scheduled', 'completed', 'cancelled')),
  session_type text not null default 'in_person' check (session_type in ('in_person', 'online', 'phone', 'intake')),
  summary_tags text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint sessions_client_fk
    foreign key (user_id, client_code)
    references public.clients_identity(user_id, client_code)
    on delete cascade
);

create index if not exists idx_sessions_user_client on public.sessions(user_id, client_code);
create index if not exists idx_sessions_user_date on public.sessions(user_id, session_date desc);

drop trigger if exists trg_sessions_updated_at on public.sessions;
create trigger trg_sessions_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. clinical_notes (Zero-Knowledge AES-GCM Ciphertext Only)
-- ----------------------------------------------------------------------------
create table if not exists public.clinical_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  client_code text not null,
  note_format text not null default 'soap' check (note_format in ('soap', 'free')),
  ciphertext text not null,
  iv text not null,
  encryption_version text not null default 'AES-GCM-256-v1',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint clinical_notes_session_unique unique (session_id),
  constraint clinical_notes_client_fk
    foreign key (user_id, client_code)
    references public.clients_identity(user_id, client_code)
    on delete cascade
);

create index if not exists idx_clinical_notes_user_client on public.clinical_notes(user_id, client_code);
create index if not exists idx_clinical_notes_session on public.clinical_notes(session_id);

drop trigger if exists trg_clinical_notes_updated_at on public.clinical_notes;
create trigger trg_clinical_notes_updated_at
  before update on public.clinical_notes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. audit_logs (Append-Only Security & Activity Trail - No PII)
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_ref text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_user_created on public.audit_logs(user_id, created_at desc);

-- ============================================================================
-- STRICT ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.clients_identity enable row level security;
alter table public.sessions enable row level security;
alter table public.clinical_notes enable row level security;
alter table public.audit_logs enable row level security;

-- Force RLS even for table owners
alter table public.clients_identity force row level security;
alter table public.sessions force row level security;
alter table public.clinical_notes force row level security;
alter table public.audit_logs force row level security;

-- clients_identity policies
drop policy if exists "clients_identity_select_own" on public.clients_identity;
create policy "clients_identity_select_own"
  on public.clients_identity for select
  using (auth.uid() = user_id);

drop policy if exists "clients_identity_insert_own" on public.clients_identity;
create policy "clients_identity_insert_own"
  on public.clients_identity for insert
  with check (auth.uid() = user_id);

drop policy if exists "clients_identity_update_own" on public.clients_identity;
create policy "clients_identity_update_own"
  on public.clients_identity for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "clients_identity_delete_own" on public.clients_identity;
create policy "clients_identity_delete_own"
  on public.clients_identity for delete
  using (auth.uid() = user_id);

-- sessions policies
drop policy if exists "sessions_select_own" on public.sessions;
create policy "sessions_select_own"
  on public.sessions for select
  using (auth.uid() = user_id);

drop policy if exists "sessions_insert_own" on public.sessions;
create policy "sessions_insert_own"
  on public.sessions for insert
  with check (auth.uid() = user_id);

drop policy if exists "sessions_update_own" on public.sessions;
create policy "sessions_update_own"
  on public.sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "sessions_delete_own" on public.sessions;
create policy "sessions_delete_own"
  on public.sessions for delete
  using (auth.uid() = user_id);

-- clinical_notes policies
drop policy if exists "clinical_notes_select_own" on public.clinical_notes;
create policy "clinical_notes_select_own"
  on public.clinical_notes for select
  using (auth.uid() = user_id);

drop policy if exists "clinical_notes_insert_own" on public.clinical_notes;
create policy "clinical_notes_insert_own"
  on public.clinical_notes for insert
  with check (auth.uid() = user_id);

drop policy if exists "clinical_notes_update_own" on public.clinical_notes;
create policy "clinical_notes_update_own"
  on public.clinical_notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "clinical_notes_delete_own" on public.clinical_notes;
create policy "clinical_notes_delete_own"
  on public.clinical_notes for delete
  using (auth.uid() = user_id);

-- audit_logs policies (append-only: select & insert only)
drop policy if exists "audit_logs_select_own" on public.audit_logs;
create policy "audit_logs_select_own"
  on public.audit_logs for select
  using (auth.uid() = user_id);

drop policy if exists "audit_logs_insert_own" on public.audit_logs;
create policy "audit_logs_insert_own"
  on public.audit_logs for insert
  with check (auth.uid() = user_id);
