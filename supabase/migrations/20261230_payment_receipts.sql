begin;
create table if not exists public.payment_receipts (
 order_kind text not null check(order_kind in ('snapkey','photo','extension')),
 order_id uuid not null,
 checkout_session text not null unique,
 customer_email text not null,
 amount_cents integer not null check(amount_cents>0),
 currency text not null check(currency='eur'),
 receipt_text text not null,
 created_at timestamptz not null default now(),
 sent_at timestamptz,
 primary key(order_kind,order_id)
);
alter table public.payment_receipts enable row level security;
revoke all on public.payment_receipts from public,anon,authenticated;
grant select,insert,update on public.payment_receipts to service_role;
commit;
