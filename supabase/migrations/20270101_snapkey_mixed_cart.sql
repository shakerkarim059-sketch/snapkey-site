begin;
-- Existing rows remain unchanged; NULL means the original single-product order.
alter table public.snapkey_orders add column if not exists cart_items jsonb;
alter table public.snapkey_orders add constraint snapkey_orders_cart_items_array check(case when cart_items is null then true when jsonb_typeof(cart_items)='array' then jsonb_array_length(cart_items) between 1 and 3 else false end);
commit;
