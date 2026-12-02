-- 0031: "Delete" a fully paid customer without losing records.
-- A removed customer is hidden from the Customers list, the dashboard count and the customer picker,
-- but the row stays: agreements, payments and evidence keep pointing at it and the Reports page lists
-- it under "Removed customers (fully paid)". Restore = set archived_at back to null.
-- Safe to run more than once.
alter table public.customers add column if not exists archived_at timestamptz;
alter table public.customers add column if not exists archived_by uuid;
create index if not exists customers_shop_archived_idx on public.customers (shop_id, archived_at);
