-- TAVLO Multi-Tenant Core & Row-Level Security Schema (PostgreSQL / Supabase)
-- Covers TAVLO Shield (Construction COI Compliance), TAVLO Fleet (DOT & Engine-Hour PM), and TAVLO Intake (Clinic Clearance & Packages)

create extension if not exists "pgcrypto";

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  vertical text not null check (vertical in ('shield', 'fleet', 'intake')),
  plan_status text not null default 'active' check (plan_status in ('active', 'past_due')),
  billing_rail text default 'usdc',
  created_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'manager', 'field_operator')),
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

-- 1. TAVLO SHIELD: Subcontractor COI, W-9 & Pay-App Compliance
create table if not exists public.shield_subcontractors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  legal_name text not null,
  trade text not null,
  contact_email text not null,
  state_license text not null,
  project_name text not null,
  pending_pay_app_usd numeric(12,2) not null default 0,
  w9_verified boolean not null default false,
  additional_insured_verified boolean not null default false,
  gl_limit_usd numeric(14,2) not null default 0,
  gl_expiry date not null,
  wc_expiry date not null,
  coi_document_ref text,
  updated_at timestamptz not null default now()
);

-- 2. TAVLO FLEET: DOT Pre-Trip DVIR & Engine-Hour Preventative Maintenance
create table if not exists public.fleet_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  unit_code text not null,
  name text not null,
  category text not null check (category in ('truck', 'heavy_equipment', 'trailer')),
  vin_or_serial text not null,
  odometer_miles integer not null default 0,
  pm_due_miles integer not null default 5000,
  engine_hours numeric(10,1) not null default 0,
  pm_due_hours numeric(10,1) not null default 250,
  dot_annual_expiry date not null,
  operational_status text not null default 'in_service' check (operational_status in ('in_service', 'pm_due', 'out_of_service')),
  updated_at timestamptz not null default now()
);

create table if not exists public.fleet_work_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  asset_id uuid not null references public.fleet_assets(id) on delete cascade,
  source text not null check (source in ('dvir_defect', 'scheduled_pm', 'manual')),
  summary text not null,
  severity text not null check (severity in ('critical_lockout', 'routine')),
  parts_cost_usd numeric(10,2) not null default 0,
  labor_cost_usd numeric(10,2) not null default 0,
  status text not null default 'open' check (status in ('open', 'completed')),
  reported_by text not null,
  created_at timestamptz not null default now()
);

-- 3. TAVLO INTAKE: Clinical Chair-Readiness, Contraindication Screening & Package Ledger
create table if not exists public.intake_visits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  patient_name text not null,
  procedure_name text not null,
  practitioner_name text not null,
  appointment_time text not null,
  consent_signed boolean not null default false,
  consent_signature_hash text,
  deposit_paid_usd numeric(10,2) not null default 0,
  deposit_required_usd numeric(10,2) not null default 150,
  contraindication_flags text[] not null default '{}',
  consumable_lot_number text,
  updated_at timestamptz not null default now()
);

create table if not exists public.intake_packages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  patient_name text not null,
  package_title text not null,
  total_value_usd numeric(10,2) not null,
  total_sessions integer not null check (total_sessions > 0),
  redeemed_sessions integer not null default 0 check (redeemed_sessions >= 0),
  updated_at timestamptz not null default now()
);

-- Enable Strict Row Level Security on every table
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.shield_subcontractors enable row level security;
alter table public.fleet_assets enable row level security;
alter table public.fleet_work_orders enable row level security;
alter table public.intake_visits enable row level security;
alter table public.intake_packages enable row level security;

create or replace function public.user_org_ids()
returns setof uuid
language sql
security definer
stable
as $$
  select org_id from public.organization_members where user_id = auth.uid();
$$;

create or replace function public.user_owner_org_ids()
returns setof uuid
language sql
security definer
stable
as $$
  select org_id from public.organization_members where user_id = auth.uid() and role = 'owner';
$$;

-- Hardened tenant root: members can read their org, never delete it or tamper with billing plan_status.
revoke insert, update, delete on public.organizations from anon, authenticated;
grant select on public.organizations to authenticated;
grant update (name) on public.organizations to authenticated;

create policy org_select_organizations on public.organizations
  for select using (id in (select public.user_org_ids()));

create policy org_owner_update_name on public.organizations
  for update using (id in (select public.user_owner_org_ids()))
  with check (id in (select public.user_owner_org_ids()));

create policy org_isolation_members on public.organization_members
  for select using (org_id in (select public.user_org_ids()));

create policy org_isolation_shield on public.shield_subcontractors
  for all using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

create policy org_isolation_fleet_assets on public.fleet_assets
  for all using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

create policy org_isolation_fleet_wo on public.fleet_work_orders
  for all using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

create policy org_isolation_intake_visits on public.intake_visits
  for all using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));

create policy org_isolation_intake_packages on public.intake_packages
  for all using (org_id in (select public.user_org_ids()))
  with check (org_id in (select public.user_org_ids()));
