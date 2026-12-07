-- 0002 scheduling: patients, practitioner hours and days off, slot allocations with a
-- database-enforced no-overlap rule, appointments (with the quoted fee, duration, format and
-- policy snapshotted), the appointment timeline, hashed access tokens, the notification outbox
-- and rate-limit counters.
--
-- Rollback (empty staging only): drop the tables created here in reverse order.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------- patients
-- One row per booking person. People who share an email address get separate rows: records are
-- never merged by name, email or phone alone. Duplicate resolution is a reviewed staff task.
create table patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(full_name) between 1 and 120),
  preferred_contact text check (preferred_contact in ('email', 'phone')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table patient_contacts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients (id),
  kind text not null check (kind in ('email', 'phone')),
  value text not null check (length(value) between 3 and 254),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (patient_id, kind, value)
);
create index patient_contacts_value_idx on patient_contacts (lower(value));

-- ---------------------------------------------------------------- practitioner hours
-- Weekly hours are local wall-clock rules plus an IANA time zone; instants are worked out per date.
create table practitioner_schedules (
  practitioner_id uuid primary key references practitioners (id),
  time_zone text not null default 'Europe/London',
  min_notice_minutes integer not null default 1440 check (min_notice_minutes between 0 and 20160),
  horizon_days integer not null default 42 check (horizon_days between 1 and 120),
  buffer_minutes integer not null default 15 check (buffer_minutes between 0 and 60),
  step_minutes integer not null default 30 check (step_minutes in (15, 30, 45, 60)),
  updated_by text references staff_users (id),
  updated_at timestamptz not null default now()
);

create table availability_rules (
  id uuid primary key default gen_random_uuid(),
  practitioner_id uuid not null references practitioners (id),
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  start_local time not null check (extract(minute from start_local)::int % 15 = 0),
  end_local time not null check (extract(minute from end_local)::int % 15 = 0),
  check (end_local > start_local)
);
create index availability_rules_practitioner_idx on availability_rules (practitioner_id, weekday);

-- Whole days with no online bookings (leave, holidays, training).
create table availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  practitioner_id uuid not null references practitioners (id),
  on_date date not null,
  label text check (length(label) <= 80),
  created_by text references staff_users (id),
  created_at timestamptz not null default now(),
  unique (practitioner_id, on_date)
);

-- ---------------------------------------------------------------- allocations
-- Every claim on a practitioner's time: appointments (with their buffer) and staff blocks.
-- Half-open ranges [start, end). The exclusion constraint makes overlapping blocking claims
-- impossible, whoever creates them and however many arrive at once.
create table slot_allocations (
  id uuid primary key default gen_random_uuid(),
  practitioner_id uuid not null references practitioners (id),
  during tstzrange not null check (not isempty(during) and lower_inc(during) and not upper_inc(during)),
  kind text not null check (kind in ('appointment', 'block')),
  state text not null check (state in ('held', 'confirmed', 'released', 'expired')),
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  exclude using gist (practitioner_id with =, during with &&) where (state in ('held', 'confirmed'))
);
create index slot_allocations_lookup_idx on slot_allocations using gist (practitioner_id, during) where state in ('held', 'confirmed');

-- ---------------------------------------------------------------- appointments
create table appointments (
  id uuid primary key default gen_random_uuid(),
  -- Shown to the patient and staff. Never used to authenticate anyone.
  reference text not null unique check (reference ~ '^CA-[A-Z2-9]{6}$'),
  -- Browser-generated key: a repeat with the same key and details returns the original booking.
  idempotency_key text unique check (length(idempotency_key) between 8 and 64),
  payload_hash text,
  source text not null default 'web' check (source in ('web', 'staff', 'import')),
  patient_id uuid not null references patients (id),
  email_contact_id uuid not null references patient_contacts (id),
  phone_contact_id uuid references patient_contacts (id),
  practitioner_id uuid not null references practitioners (id),
  service_id uuid not null references services (id),
  -- Snapshot of what was offered, so a later price or policy change never alters this booking.
  service_version_id uuid not null references service_versions (id),
  price_pence integer not null check (price_pence >= 0),
  currency char(3) not null default 'GBP',
  duration_minutes integer not null,
  modality text not null check (modality in ('video', 'telephone', 'in_person')),
  cancellation_policy_id uuid references policy_versions (id),
  time_zone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  allocation_id uuid not null unique references slot_allocations (id),
  -- awaiting_confirmation: time reserved; the clinic checks suitability and sends a payment link.
  status text not null default 'awaiting_confirmation'
    check (status in ('awaiting_confirmation', 'confirmed', 'completed', 'cancelled', 'no_show')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by in ('patient', 'clinic')),
  cancel_reason text check (length(cancel_reason) <= 300)
);
create index appointments_time_idx on appointments (starts_at);
create index appointments_status_idx on appointments (status, starts_at);

create table appointment_events (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references appointments (id),
  occurred_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('staff', 'patient', 'system')),
  actor_id text,
  event text not null check (event ~ '^[a-z][a-z0-9_.]{2,60}$'),
  from_status text,
  to_status text,
  detail jsonb not null default '{}'::jsonb
);
create index appointment_events_idx on appointment_events (appointment_id, id);

-- ---------------------------------------------------------------- access tokens
-- Only the SHA-256 of each secret is stored. One purpose and one subject per token.
create table access_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  purpose text not null check (purpose in ('manage_appointment')),
  subject_type text not null check (subject_type in ('appointment')),
  subject_id uuid not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index access_tokens_subject_idx on access_tokens (subject_type, subject_id);

-- ---------------------------------------------------------------- notification outbox
-- Written in the same transaction as the change that causes the message. logical_key makes each
-- message unique (subject + version + event + recipient role), so it can never be queued twice.
create table notification_outbox (
  id uuid primary key default gen_random_uuid(),
  logical_key text not null unique,
  template text not null check (template ~ '^[a-z_]{3,40}$'),
  recipient_role text not null check (recipient_role in ('patient', 'clinic')),
  to_address text not null,
  subject_type text not null,
  subject_id uuid not null,
  -- Template data only. Never secrets: link tokens are created at send time.
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'accepted', 'delivered', 'bounced', 'failed', 'cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  provider_message_id text,
  last_error text check (length(last_error) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notification_outbox_due_idx on notification_outbox (next_attempt_at) where status in ('queued', 'sending');
create index notification_outbox_subject_idx on notification_outbox (subject_type, subject_id);

create table delivery_attempts (
  id bigint generated always as identity primary key,
  outbox_id uuid not null references notification_outbox (id),
  attempted_at timestamptz not null default now(),
  outcome text not null check (outcome in ('accepted', 'retry', 'failed', 'cancelled')),
  http_status integer,
  error text check (length(error) <= 200)
);
create index delivery_attempts_outbox_idx on delivery_attempts (outbox_id, id);

-- ---------------------------------------------------------------- rate limits
-- Fixed-window counters keyed by a keyed hash (never a raw IP or email address).
create table rate_limit_counters (
  key text primary key,
  window_start timestamptz not null,
  count integer not null
);
