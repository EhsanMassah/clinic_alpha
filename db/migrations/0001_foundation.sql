-- 0001 foundation: staff accounts (Better Auth), roles, practitioners, services with
-- versioned prices, policy versions and the append-only audit log.
--
-- Rollback: this is the first migration. To undo on an empty staging database only, drop the
-- tables listed here in reverse order. Never run a rollback against production data.

-- ---------------------------------------------------------------- staff accounts (Better Auth)
-- Generated from server/platform/auth.ts options with Better Auth's compileMigrations, then
-- checked in. tests/platform/auth-schema.test.ts fails if Better Auth expects anything else.
create table "staff_users" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null, "twoFactorEnabled" boolean, "active" boolean default true not null);

create table "staff_sessions" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "staff_users" ("id") on delete cascade);

create table "staff_accounts" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "staff_users" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);

create table "staff_verifications" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);

create table "staff_two_factors" ("id" text not null primary key, "secret" text not null, "backupCodes" text not null, "userId" text not null references "staff_users" ("id") on delete cascade, "verified" boolean, "failedVerificationCount" integer, "lockedUntil" timestamptz);

create table "staff_rate_limits" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);

create index "staff_sessions_userId_idx" on "staff_sessions" ("userId");

create index "staff_accounts_userId_idx" on "staff_accounts" ("userId");

create index "staff_verifications_identifier_idx" on "staff_verifications" ("identifier");

create index "staff_two_factors_secret_idx" on "staff_two_factors" ("secret");

create index "staff_two_factors_userId_idx" on "staff_two_factors" ("userId");

-- ---------------------------------------------------------------- roles
-- Roles are the clinic's own. Capabilities per role are defined in server/platform/permissions.ts.
create table staff_roles (
  staff_user_id text not null references staff_users (id) on delete cascade,
  role text not null check (role in ('owner', 'clinician', 'administrator', 'finance')),
  granted_by text references staff_users (id),
  granted_at timestamptz not null default now(),
  primary key (staff_user_id, role)
);

-- ---------------------------------------------------------------- practitioners and services
create table practitioners (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(display_name) between 1 and 120),
  professional_body text,
  registration_number text,
  staff_user_id text unique references staff_users (id),
  time_zone text not null default 'Europe/London',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table policy_versions (
  id uuid primary key default gen_random_uuid(),
  policy_key text not null check (policy_key ~ '^[a-z][a-z0-9_-]{1,40}$'),
  version integer not null check (version > 0),
  title text not null,
  body text not null,
  effective_from timestamptz not null,
  created_by text references staff_users (id),
  created_at timestamptz not null default now(),
  unique (policy_key, version)
);

create table services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9-]{1,40}$'),
  name text not null,
  -- Patients may choose a time themselves only for services the clinic enables.
  self_schedulable boolean not null default false,
  -- Paid services always need a clinician's suitability review before a payment session.
  requires_review boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- A new version is added whenever price, duration, format or policy changes. Quotes and
-- appointments point at the version they were offered under, so a later change never alters
-- what a patient agreed to.
create table service_versions (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references services (id),
  version integer not null check (version > 0),
  price_pence integer not null check (price_pence >= 0),
  currency char(3) not null default 'GBP' check (currency = 'GBP'),
  duration_minutes integer not null check (duration_minutes between 5 and 240),
  modalities text[] not null check (cardinality(modalities) > 0 and modalities <@ array['video', 'telephone', 'in_person']),
  cancellation_policy_id uuid references policy_versions (id),
  effective_from timestamptz not null default now(),
  created_by text references staff_users (id),
  created_at timestamptz not null default now(),
  unique (service_id, version)
);

create table practitioner_services (
  practitioner_id uuid not null references practitioners (id),
  service_id uuid not null references services (id),
  primary key (practitioner_id, service_id)
);

-- ---------------------------------------------------------------- audit log
-- Append-only. Records who did what to which record, never message bodies or clinical content.
create table audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('staff', 'patient', 'system', 'anonymous')),
  actor_id text,
  action text not null check (action ~ '^[a-z][a-z0-9_.-]{2,80}$'),
  subject_type text,
  subject_id text,
  outcome text not null check (outcome in ('success', 'denied', 'failure')),
  reason text check (length(reason) <= 500),
  correlation_id text,
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb
);
create index audit_events_subject_idx on audit_events (subject_type, subject_id, occurred_at desc);
create index audit_events_actor_idx on audit_events (actor_id, occurred_at desc);
create index audit_events_time_idx on audit_events (occurred_at desc);

create function audit_events_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_events is append-only';
end;
$$;
create trigger audit_events_no_update before update or delete on audit_events
  for each row execute function audit_events_append_only();
create trigger audit_events_no_truncate before truncate on audit_events
  for each statement execute function audit_events_append_only();
