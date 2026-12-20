-- ============================================================================
-- Calm Drift Sanctuary — 1 January 2027 v2 Release (Additive-Only Migration)
-- Safe alongside live December 2026 tables: adds new tables, additive columns,
-- and sequential UK sole trader receipt numbering without modifying live data.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Admin-Defined Availability Windows (Closed by default unless an open window exists)
create table if not exists public.availability_windows (
  id uuid primary key default gen_random_uuid(),
  window_date date not null,
  start_time time without time zone not null,
  end_time time without time zone not null,
  all_treatments boolean not null default true,
  treatment_ids uuid[] not null default '{}'::uuid[],
  notes text,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  constraint availability_windows_time_order check (end_time > start_time)
);

create index if not exists idx_availability_windows_date
  on public.availability_windows (window_date);

-- 2. Additive Deposit, Voucher & Balance Tracking Columns on bookings
alter table public.bookings
  add column if not exists deposit_paid numeric not null default 0,
  add column if not exists balance_due numeric not null default 0,
  add column if not exists stripe_session_id text,
  add column if not exists stripe_payment_intent_id text,
  add column if not exists voucher_code text,
  add column if not exists voucher_amount_applied numeric not null default 0,
  add column if not exists balance_paid_at timestamp with time zone,
  add column if not exists balance_payment_method text,
  add column if not exists receipt_ref text;

create index if not exists idx_bookings_stripe_session_id
  on public.bookings (stripe_session_id);

create index if not exists idx_bookings_voucher_code
  on public.bookings (voucher_code);

-- 3. Gift Vouchers Table for /vouchers & Booking Redemption
create table if not exists public.gift_vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  voucher_type text not null default 'monetary' check (voucher_type in ('treatment', 'monetary')),
  treatment_id uuid references public.treatments(id) on delete set null,
  initial_value numeric not null check (initial_value > 0),
  remaining_balance numeric not null check (remaining_balance >= 0),
  purchaser_name text not null,
  purchaser_email text not null,
  recipient_name text not null,
  recipient_email text,
  personal_message text,
  stripe_session_id text,
  stripe_payment_intent_id text,
  purchased_at timestamp with time zone not null default timezone('utc'::text, now()),
  cooling_off_expires_at timestamp with time zone not null default (timezone('utc'::text, now()) + interval '14 days'),
  expires_at timestamp with time zone not null default (timezone('utc'::text, now()) + interval '1 year'),
  status text not null default 'active' check (status in ('pending', 'active', 'partially_redeemed', 'redeemed', 'expired', 'cancelled')),
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  updated_at timestamp with time zone not null default timezone('utc'::text, now())
);

create index if not exists idx_gift_vouchers_code
  on public.gift_vouchers (code);

create index if not exists idx_gift_vouchers_status
  on public.gift_vouchers (status);

-- 4. Sequential HMRC / UK Sole Trader Receipt Generator (e.g. CDS-2027-0001)
create sequence if not exists public.cds_2027_receipt_seq
  start with 1
  increment by 1
  no minvalue
  no maxvalue
  cache 1;

create or replace function public.next_cds_2027_receipt_ref()
returns text
language plpgsql
security definer
as $$
declare
  next_num bigint;
begin
  next_num := nextval('public.cds_2027_receipt_seq');
  return 'CDS-2027-' || lpad(next_num::text, 4, '0');
end;
$$;

-- Additive sole trader receipt columns on sent_receipts
alter table public.sent_receipts
  add column if not exists booking_id uuid,
  add column if not exists trader_name text not null default 'Charlotte Dawson trading as Calm Drift Sanctuary',
  add column if not exists treatment_price numeric not null default 0,
  add column if not exists deposit_paid numeric not null default 0,
  add column if not exists voucher_deduction numeric not null default 0,
  add column if not exists balance_due numeric not null default 0,
  add column if not exists payment_date timestamp with time zone not null default timezone('utc'::text, now());

-- 5. Row-Level Security Policies
alter table public.availability_windows enable row level security;
alter table public.gift_vouchers enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'availability_windows'
      and policyname = 'Service role full access on availability_windows'
  ) then
    create policy "Service role full access on availability_windows"
      on public.availability_windows
      for all
      using (true)
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'gift_vouchers'
      and policyname = 'Service role full access on gift_vouchers'
  ) then
    create policy "Service role full access on gift_vouchers"
      on public.gift_vouchers
      for all
      using (true)
      with check (true);
  end if;
end
$$;
