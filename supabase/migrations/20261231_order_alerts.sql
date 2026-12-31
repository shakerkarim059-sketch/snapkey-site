begin;
-- Older receipts are intentionally excluded: don't notify the owner about historic/test orders.
alter table public.payment_receipts
 add column if not exists admin_alert_required boolean not null default false,
 add column if not exists admin_alert_sent_at timestamptz,
 add column if not exists admin_done_at timestamptz,
 add column if not exists admin_last_reminder_day date;
create index if not exists payment_receipts_open_admin_idx on public.payment_receipts(created_at)
 where admin_alert_required and admin_done_at is null;
-- The existing table remains private under RLS, with service-role-only read/write.
commit;
