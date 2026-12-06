-- Sous-articles (ex. « Vin chaud » → vin rouge, cannelle, orange)
alter table public.items add column if not exists parent_id uuid references public.items(id) on delete cascade;
create index if not exists items_parent_idx on public.items(parent_id);
