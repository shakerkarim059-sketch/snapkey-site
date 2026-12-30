begin;
create table if not exists public.withdrawal_requests (
 id uuid primary key,
 customer_name text not null check(length(customer_name) between 1 and 150),
 customer_email text not null check(length(customer_email) between 3 and 254),
 contract_reference text not null check(length(contract_reference) between 1 and 500),
 declaration text not null check(length(declaration) between 1 and 1000),
 received_at timestamptz not null default now(),
 confirmation_sent_at timestamptz,
 owner_notified_at timestamptz,
 resolved_at timestamptz
);
alter table public.withdrawal_requests enable row level security;
revoke all on public.withdrawal_requests from public,anon,authenticated;
grant select,insert,update on public.withdrawal_requests to service_role;
commit;
