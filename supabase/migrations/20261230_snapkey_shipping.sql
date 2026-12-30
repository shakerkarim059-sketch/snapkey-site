begin;
alter table public.snapkey_orders add column if not exists shipping_cents integer not null default 0 check(shipping_cents>=0), add column if not exists delivery_terms text;
commit;
